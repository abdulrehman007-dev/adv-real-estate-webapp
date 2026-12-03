import { db } from '../db.ts';
import { sendSmtpEmail } from './mailer.ts';
import type { Property } from '../../src/types/index.ts';

function formatAmount(amount: number, currency: string): string {
  try {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: currency || 'USD',
      maximumFractionDigits: 0
    }).format(amount);
  } catch {
    return `${currency || 'USD'} ${Math.round(amount).toLocaleString()}`;
  }
}

function escapeHtml(text: string): string {
  return String(text || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export async function dispatchPriceDropAlerts(
  property: Property,
  previousPrice: number,
  newPrice: number
): Promise<void> {
  if (!Number.isFinite(previousPrice) || !Number.isFinite(newPrice)) return;
  if (newPrice <= 0 || newPrice >= previousPrice) return;
  if (property.status !== 'published') return;

  const data = db.get();
  const activeAlerts = (data.priceAlerts || []).filter(
    a => a.propertyId === property.id && a.active
  );
  if (activeAlerts.length === 0) return;

  const cs = data.companySettings;
  const currency = (property.originalCurrency || property.currency || cs.defaultCurrency || 'USD').toUpperCase();
  const formattedOld = formatAmount(previousPrice, currency);
  const formattedNew = formatAmount(newPrice, currency);
  const savingsAmount = previousPrice - newPrice;
  const formattedSavings = formatAmount(savingsAmount, currency);
  const dropPercent = Math.max(1, Math.round((savingsAmount / previousPrice) * 100));

  const baseAppUrl = (process.env.APP_URL || cs.websiteUrl || 'http://localhost:3000').replace(/\/+$/, '');
  const propertyUrl = `${baseAppUrl}/properties/${property.slug || property.id}`;
  const locationLabel = `${property.city}, ${property.country}`;
  const now = new Date().toISOString();

  for (const alert of activeAlerts) {
    // Update in-app notification & alert metadata
    db.update(d => {
      const target = (d.priceAlerts || []).find(item => item.id === alert.id);
      if (target) {
        target.currentPrice = newPrice;
        target.lastNotifiedPrice = newPrice;
        target.lastNotifiedAt = now;
        target.updatedAt = now;
      }

      d.notifications.unshift({
        id: `inapp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        userId: alert.userId,
        title: `Price Reduced (${dropPercent}% Off): ${property.title}`,
        message: `${property.title} dropped from ${formattedOld} to ${formattedNew} (Save ${formattedSavings}).`,
        category: 'property',
        link: `/properties/${property.slug || property.id}`,
        isRead: false,
        createdAt: now
      });
    });

    const subject = `Price Drop Alert (-${dropPercent}%): ${property.title} — Now ${formattedNew}`;
    const text = [
      `Dear ${alert.userName || 'Valued Client'},`,
      '',
      `A property you subscribed to has just received a price reduction:`,
      ``,
      `Property: ${property.title} (Ref: ${property.refNumber})`,
      `Location: ${locationLabel}`,
      `Previous Price: ${formattedOld}`,
      `New Asking Price: ${formattedNew} (Reduction of ${formattedSavings} / ${dropPercent}%)`,
      '',
      `View Property Dossier: ${propertyUrl}`,
      '',
      `To pause or manage your price alerts, visit your Client Dashboard -> Manage Subscriptions.`,
      '',
      `Warm regards,`,
      `${cs.companyName}`
    ].join('\n');

    const html = `
      <div style="font-family: Georgia, serif; max-width: 600px; margin: 0 auto; background: #0c0a09; color: #f5f5f4; border: 1px solid #44403c; border-radius: 16px; overflow: hidden;">
        <div style="padding: 24px 28px; border-bottom: 1px solid #292524; background: #1c1917;">
          <p style="margin: 0; font-size: 11px; letter-spacing: 2px; text-transform: uppercase; color: #fbbf24; font-family: sans-serif; font-weight: 700;">
            ${escapeHtml(cs.companyName)} · Price Drop Alert
          </p>
          <h1 style="margin: 8px 0 0; font-size: 22px; color: #ffffff;">
            ${escapeHtml(property.title)}
          </h1>
          <p style="margin: 6px 0 0; font-size: 13px; color: #a8a29e; font-family: sans-serif;">
            ${escapeHtml(locationLabel)} · Ref: ${escapeHtml(property.refNumber)}
          </p>
        </div>
        <div style="padding: 28px; font-family: sans-serif; font-size: 14px; line-height: 1.6; color: #e7e5e4;">
          <p style="margin-top: 0;">Dear ${escapeHtml(alert.userName || 'Valued Client')},</p>
          <p>The asking price for this residence on your watchlist has been reduced by <strong style="color: #34d399;">${dropPercent}% (${escapeHtml(formattedSavings)})</strong>.</p>
          <table style="width: 100%; border-collapse: collapse; margin: 20px 0; background: #1c1917; border-radius: 10px; overflow: hidden;">
            <tr>
              <td style="padding: 12px 16px; color: #a8a29e; font-size: 12px; border-bottom: 1px solid #292524;">Previous Price</td>
              <td style="padding: 12px 16px; text-align: right; text-decoration: line-through; color: #a8a29e;">${escapeHtml(formattedOld)}</td>
            </tr>
            <tr>
              <td style="padding: 14px 16px; color: #fbbf24; font-weight: 700; font-size: 13px;">Updated Asking Price</td>
              <td style="padding: 14px 16px; text-align: right; font-size: 18px; font-weight: 700; color: #fbbf24;">${escapeHtml(formattedNew)}</td>
            </tr>
          </table>
          <div style="text-align: center; margin: 28px 0 12px;">
            <a href="${escapeHtml(propertyUrl)}" style="display: inline-block; background: #d97706; color: #0c0a09; text-decoration: none; font-weight: 700; padding: 12px 24px; border-radius: 8px; font-size: 13px; text-transform: uppercase; letter-spacing: 1px;">
              View Updated Listing
            </a>
          </div>
          <p style="margin-bottom: 0; font-size: 12px; color: #78716c;">
            Manage or unsubscribe from alerts anytime inside your Client Dashboard under Manage Subscriptions.
          </p>
        </div>
      </div>
    `;

    try {
      await sendSmtpEmail({
        to: alert.email,
        subject,
        text,
        html,
        purpose: `Price Drop Alert (${property.refNumber})`
      });
    } catch (err) {
      console.error('Price drop email dispatch error:', err);
    }
  }
}
