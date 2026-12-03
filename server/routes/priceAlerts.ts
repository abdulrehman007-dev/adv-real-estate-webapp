import { Router, Response } from 'express';
import { db } from '../db.ts';
import { authenticateToken, AuthenticatedRequest } from '../auth.ts';
import { isSmtpConfigured } from '../lib/mailer.ts';
import type { PropertyPriceAlert } from '../../src/types/index.ts';

const router = Router();

function enrichAlert(alert: PropertyPriceAlert) {
  const prop = db.get().properties.find(p => p.id === alert.propertyId);
  const currentPrice = prop ? (prop.originalPrice ?? prop.price) : alert.currentPrice;
  const currency = prop ? (prop.originalCurrency || prop.currency || alert.currency) : alert.currency;
  const imageUrl = prop?.images?.find(i => i.isMain)?.url || prop?.images?.[0]?.url || alert.imageUrl;

  return {
    ...alert,
    propertyTitle: prop?.title || alert.propertyTitle,
    propertySlug: prop?.slug || alert.propertySlug,
    propertyRef: prop?.refNumber || alert.propertyRef,
    city: prop?.city || alert.city,
    country: prop?.country || alert.country,
    imageUrl,
    currentPrice,
    currency
  };
}

// 1. List authenticated user's price alert subscriptions
router.get('/', authenticateToken, (req: AuthenticatedRequest, res: Response): void => {
  const user = req.user!;
  const alerts = (db.get().priceAlerts || [])
    .filter(a => a.userId === user.id)
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
    .map(enrichAlert);

  res.json({
    alerts,
    smtpConfigured: isSmtpConfigured()
  });
});

// 2. Check subscription status for a specific property
router.get('/property/:propertyId', authenticateToken, (req: AuthenticatedRequest, res: Response): void => {
  const user = req.user!;
  const { propertyId } = req.params;
  const alert = (db.get().priceAlerts || []).find(
    a => a.userId === user.id && a.propertyId === propertyId
  );

  res.json({
    subscribed: !!alert && alert.active,
    alert: alert ? enrichAlert(alert) : null,
    smtpConfigured: isSmtpConfigured()
  });
});

// 3. Subscribe to price drops for a property
router.post('/', authenticateToken, (req: AuthenticatedRequest, res: Response): void => {
  const user = req.user!;
  const { propertyId } = req.body || {};

  if (!propertyId || typeof propertyId !== 'string') {
    res.status(400).json({ error: 'A valid propertyId is required.' });
    return;
  }

  const data = db.get();
  const property = data.properties.find(p => p.id === propertyId || p.slug === propertyId);
  if (!property) {
    res.status(404).json({ error: 'Property not found.' });
    return;
  }

  const baselinePrice = property.originalPrice ?? property.price;
  const currency = (property.originalCurrency || property.currency || 'USD').toUpperCase();
  const now = new Date().toISOString();

  let savedAlert: PropertyPriceAlert | undefined;

  db.update(d => {
    if (!Array.isArray(d.priceAlerts)) d.priceAlerts = [];
    const existing = d.priceAlerts.find(a => a.userId === user.id && a.propertyId === property.id);
    if (existing) {
      existing.active = true;
      existing.email = user.email;
      existing.userName = user.name;
      existing.baselinePrice = baselinePrice;
      existing.currentPrice = baselinePrice;
      existing.currency = currency;
      existing.propertyTitle = property.title;
      existing.propertySlug = property.slug;
      existing.propertyRef = property.refNumber;
      existing.city = property.city;
      existing.country = property.country;
      existing.updatedAt = now;
      savedAlert = existing;
    } else {
      const newAlert: PropertyPriceAlert = {
        id: `alert-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        userId: user.id,
        userName: user.name,
        email: user.email,
        propertyId: property.id,
        propertyTitle: property.title,
        propertySlug: property.slug,
        propertyRef: property.refNumber,
        city: property.city,
        country: property.country,
        imageUrl: property.images?.find(i => i.isMain)?.url || property.images?.[0]?.url,
        baselinePrice,
        currentPrice: baselinePrice,
        currency,
        active: true,
        createdAt: now,
        updatedAt: now
      };
      d.priceAlerts.unshift(newAlert);
      savedAlert = newAlert;
    }
  });

  db.logAudit(user.name, 'PRICE_ALERT_SUBSCRIBED', 'notifications', `Subscribed to price alerts for ${property.refNumber}`, user.id);

  res.status(201).json({
    success: true,
    message: `Price drop alerts enabled for ${property.title}. Notifications will be sent to ${user.email}.`,
    alert: enrichAlert(savedAlert!),
    smtpConfigured: isSmtpConfigured()
  });
});

// 4. Pause / Resume / Update a subscription (owner only)
router.patch('/:id', authenticateToken, (req: AuthenticatedRequest, res: Response): void => {
  const user = req.user!;
  const { id } = req.params;
  const { active } = req.body || {};

  let updated: PropertyPriceAlert | undefined;
  let forbidden = false;

  db.update(d => {
    if (!Array.isArray(d.priceAlerts)) d.priceAlerts = [];
    const alert = d.priceAlerts.find(a => a.id === id);
    if (!alert) return;
    if (alert.userId !== user.id) {
      forbidden = true;
      return;
    }
    if (typeof active === 'boolean') {
      alert.active = active;
    }
    alert.updatedAt = new Date().toISOString();
    updated = alert;
  });

  if (forbidden) {
    res.status(403).json({ error: 'Access denied: You may only modify your own subscriptions.' });
    return;
  }
  if (!updated) {
    res.status(404).json({ error: 'Price alert subscription not found.' });
    return;
  }

  res.json({
    success: true,
    message: updated.active ? 'Price alert resumed.' : 'Price alert paused.',
    alert: enrichAlert(updated)
  });
});

// 5. Unsubscribe / delete a subscription (owner only)
router.delete('/:id', authenticateToken, (req: AuthenticatedRequest, res: Response): void => {
  const user = req.user!;
  const { id } = req.params;

  let found = false;
  let forbidden = false;

  db.update(d => {
    if (!Array.isArray(d.priceAlerts)) d.priceAlerts = [];
    const idx = d.priceAlerts.findIndex(a => a.id === id);
    if (idx === -1) return;
    found = true;
    if (d.priceAlerts[idx].userId !== user.id) {
      forbidden = true;
      return;
    }
    d.priceAlerts.splice(idx, 1);
  });

  if (forbidden) {
    res.status(403).json({ error: 'Access denied: You may only remove your own subscriptions.' });
    return;
  }
  if (!found) {
    res.status(404).json({ error: 'Price alert subscription not found.' });
    return;
  }

  db.logAudit(user.name, 'PRICE_ALERT_UNSUBSCRIBED', 'notifications', `Removed price alert subscription ${id}`, user.id);

  res.json({
    success: true,
    message: 'Unsubscribed from property price alert.'
  });
});

export default router;
