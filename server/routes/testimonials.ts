import { Router, Request, Response } from 'express';
import { db } from '../db.ts';
import { authenticateToken, requirePermission, sanitizePlainText, AuthenticatedRequest } from '../auth.ts';
import type { TestimonialItem } from '../../src/types/index.ts';

const router = Router();
const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

function clampRating(val: unknown): number {
  if (typeof val !== 'number' || !Number.isFinite(val)) return 5;
  return Math.max(1, Math.min(5, Math.round(val)));
}

function getSortedTestimonials(): TestimonialItem[] {
  const list = db.get().customizerSettings.testimonials || [];
  return [...list].sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
}

function isApprovedPublicReview(item: TestimonialItem): boolean {
  if (item.active === false) return false;
  if (item.status === 'pending' || item.status === 'rejected') return false;
  return Boolean(item.quote?.trim());
}

// PUBLIC: Get approved & visible Client Reviews for the Homepage and CMS blocks
router.get('/public', (_req: Request, res: Response): void => {
  const approved = getSortedTestimonials().filter(isApprovedPublicReview);
  const totalApproved = approved.length;
  const averageRating = totalApproved > 0
    ? Number((approved.reduce((sum, item) => sum + clampRating(item.rating ?? 5), 0) / totalApproved).toFixed(1))
    : 5;

  res.json({
    testimonials: approved,
    stats: {
      totalApproved,
      averageRating
    }
  });
});

// ADMIN / LEGACY: Get full testimonials list (including pending client reviews)
router.get('/', (_req: Request, res: Response): void => {
  res.json({ testimonials: getSortedTestimonials() });
});

// CLIENT: View own submitted reviews and moderation status
router.get('/my', authenticateToken, (req: AuthenticatedRequest, res: Response): void => {
  const user = req.user!;
  const mine = getSortedTestimonials().filter(
    item =>
      item.clientUserId === user.id ||
      (item.clientEmail && item.clientEmail.toLowerCase() === user.email.toLowerCase())
  );
  res.json({ testimonials: mine });
});

// CLIENT: Submit a new experience review for admin approval
router.post('/submit', authenticateToken, (req: AuthenticatedRequest, res: Response): void => {
  const user = req.user!;
  const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, any>;

  const quote = sanitizePlainText(body.quote || '', 1000).trim();
  const role = sanitizePlainText(body.role || '', 120).trim();
  const location = sanitizePlainText(body.location || '', 120).trim();
  const transactionType = sanitizePlainText(body.transactionType || '', 60).trim();
  const author = sanitizePlainText(body.author || user.name || 'Verified Client', 120).trim();

  if (quote.length < 15) {
    res.status(400).json({ error: 'Please share at least 15 characters describing your experience.' });
    return;
  }

  const data = db.get();
  const linkedProperty = body.propertyId
    ? data.properties.find(p => p.id === body.propertyId)
    : undefined;

  const now = new Date().toISOString();
  let created: TestimonialItem | undefined;

  db.update(d => {
    const existing = Array.isArray(d.customizerSettings.testimonials)
      ? d.customizerSettings.testimonials
      : [];
    const nextOrder = existing.reduce((max, t) => Math.max(max, t.order || 0), 0) + 1;
    created = {
      id: `test-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      quote,
      author,
      role: role || (transactionType ? `${transactionType} Client` : 'Private Client'),
      location: location || 'International Portfolio',
      rating: clampRating(Number(body.rating ?? 5)),
      active: false, // Pending admin approval before appearing on public Homepage
      status: 'pending',
      clientUserId: user.id,
      clientEmail: user.email,
      propertyId: linkedProperty?.id,
      propertyTitle: linkedProperty?.title || (body.propertyTitle ? sanitizePlainText(body.propertyTitle, 200) : undefined),
      transactionType: transactionType || undefined,
      submittedAt: now,
      order: nextOrder
    };
    d.customizerSettings.testimonials = [...existing, created];
    d.customizerSettings.updatedAt = now;

    d.notifications.unshift({
      id: `inapp-${Date.now()}-rev`,
      title: 'New Client Review Pending Approval',
      message: `${author} submitted a ${created.rating}-star client review for editorial approval.`,
      category: 'system',
      link: '/admin',
      isRead: false,
      createdAt: now
    });
  });

  db.logAudit(user.name, 'SUBMIT_CLIENT_REVIEW', 'customizer', `Submitted client review for admin approval`, user.id);

  res.status(201).json({
    success: true,
    message: 'Thank you for sharing your experience. Your review has been submitted for admin approval.',
    testimonial: created
  });
});

// CLIENT: Withdraw / delete own submitted review
router.delete('/my/:id', authenticateToken, (req: AuthenticatedRequest, res: Response): void => {
  const user = req.user!;
  const { id } = req.params;
  if (!id || FORBIDDEN_KEYS.has(id)) {
    res.status(400).json({ error: 'Invalid review ID.' });
    return;
  }

  let found: TestimonialItem | undefined;
  let forbidden = false;

  db.update(d => {
    const list = Array.isArray(d.customizerSettings.testimonials) ? d.customizerSettings.testimonials : [];
    found = list.find(t => t.id === id);
    if (!found) return;
    if (found.clientUserId !== user.id) {
      forbidden = true;
      return;
    }
    d.customizerSettings.testimonials = list
      .filter(t => t.id !== id)
      .sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
      .map((t, idx) => ({ ...t, order: idx + 1 }));
    d.customizerSettings.updatedAt = new Date().toISOString();
  });

  if (!found) {
    res.status(404).json({ error: 'Review not found.' });
    return;
  }
  if (forbidden) {
    res.status(403).json({ error: 'You can only remove your own reviews.' });
    return;
  }

  db.logAudit(user.name, 'WITHDRAW_CLIENT_REVIEW', 'customizer', `Withdrew client review ${id}`, user.id);
  res.json({ success: true, message: 'Review removed.' });
});

// ADMIN: Approve or Reject a client-submitted review
router.patch('/:id/moderate', authenticateToken, requirePermission('customizer', 'update'), (req: AuthenticatedRequest, res: Response): void => {
  const user = req.user!;
  const { id } = req.params;
  const { decision, rejectionReason } = req.body || {};

  if (!id || FORBIDDEN_KEYS.has(id)) {
    res.status(400).json({ error: 'Invalid testimonial ID.' });
    return;
  }
  if (decision !== 'approved' && decision !== 'rejected') {
    res.status(400).json({ error: 'Decision must be "approved" or "rejected".' });
    return;
  }

  const now = new Date().toISOString();
  let updated: TestimonialItem | undefined;

  db.update(d => {
    const list = Array.isArray(d.customizerSettings.testimonials) ? d.customizerSettings.testimonials : [];
    const idx = list.findIndex(t => t.id === id);
    if (idx === -1) return;

    const existing = list[idx];
    updated = {
      ...existing,
      status: decision,
      active: decision === 'approved',
      reviewedAt: now,
      reviewedBy: user.name,
      rejectionReason: decision === 'rejected' && rejectionReason
        ? sanitizePlainText(rejectionReason, 300)
        : undefined
    };
    list[idx] = updated;
    d.customizerSettings.testimonials = list;
    d.customizerSettings.updatedAt = now;

    if (existing.clientUserId) {
      d.notifications.unshift({
        id: `inapp-${Date.now()}-mod`,
        userId: existing.clientUserId,
        title: decision === 'approved' ? 'Your Client Review Is Now Live' : 'Client Review Moderation Update',
        message:
          decision === 'approved'
            ? 'Thank you — your review has been approved and published on our homepage Client Reviews showcase.'
            : `Your submitted review was not published${updated.rejectionReason ? `: ${updated.rejectionReason}` : '.'}`,
        category: 'account',
        link: '/client?tab=reviews',
        isRead: false,
        createdAt: now
      });
    }
  });

  if (!updated) {
    res.status(404).json({ error: 'Review not found.' });
    return;
  }

  db.logAudit(
    user.name,
    decision === 'approved' ? 'APPROVE_CLIENT_REVIEW' : 'REJECT_CLIENT_REVIEW',
    'customizer',
    `${decision === 'approved' ? 'Approved' : 'Rejected'} review by ${updated.author}`,
    user.id
  );

  res.json({
    success: true,
    testimonial: updated,
    testimonials: getSortedTestimonials()
  });
});

// ADMIN: Add a new testimonial immediately (instant save)
router.post('/', authenticateToken, requirePermission('customizer', 'update'), (req: AuthenticatedRequest, res: Response): void => {
  const user = req.user!;
  const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, any>;

  const quote = sanitizePlainText(body.quote || '', 1000).trim();
  const author = sanitizePlainText(body.author || '', 120).trim();
  const role = sanitizePlainText(body.role || '', 120).trim();
  const location = sanitizePlainText(body.location || '', 120).trim();

  if (!quote || !author) {
    res.status(400).json({ error: 'Both quote and author name are required.' });
    return;
  }

  let created: TestimonialItem | undefined;
  db.update(d => {
    const existing = Array.isArray(d.customizerSettings.testimonials)
      ? d.customizerSettings.testimonials
      : [];
    const nextOrder = existing.reduce((max, t) => Math.max(max, t.order || 0), 0) + 1;
    const isActive = body.active !== false;
    created = {
      id: `test-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      quote,
      author,
      role,
      location,
      rating: clampRating(Number(body.rating ?? 5)),
      active: isActive,
      status: isActive ? 'approved' : undefined,
      order: nextOrder
    };
    d.customizerSettings.testimonials = [...existing, created];
    d.customizerSettings.updatedAt = new Date().toISOString();
  });

  db.logAudit(user.name, 'CREATE_TESTIMONIAL', 'customizer', `Added testimonial from ${author}`, user.id);

  res.status(201).json({
    success: true,
    testimonial: created,
    testimonials: getSortedTestimonials()
  });
});

// ADMIN: Reorder testimonials immediately
router.put('/reorder', authenticateToken, requirePermission('customizer', 'update'), (req: AuthenticatedRequest, res: Response): void => {
  const user = req.user!;
  const orderedIds = Array.isArray(req.body?.orderedIds) ? req.body.orderedIds : [];
  if (orderedIds.length === 0) {
    res.status(400).json({ error: 'orderedIds array is required.' });
    return;
  }

  const cleanIds = orderedIds
    .filter((id: unknown): id is string => typeof id === 'string' && !FORBIDDEN_KEYS.has(id));

  db.update(d => {
    const list = Array.isArray(d.customizerSettings.testimonials) ? d.customizerSettings.testimonials : [];
    const byId = new Map(list.map(item => [item.id, item]));
    const reordered: TestimonialItem[] = [];

    for (const id of cleanIds) {
      const found = byId.get(id);
      if (found) {
        reordered.push({ ...found, order: reordered.length + 1 });
        byId.delete(id);
      }
    }
    for (const leftover of byId.values()) {
      reordered.push({ ...leftover, order: reordered.length + 1 });
    }

    d.customizerSettings.testimonials = reordered;
    d.customizerSettings.updatedAt = new Date().toISOString();
  });

  db.logAudit(user.name, 'REORDER_TESTIMONIALS', 'customizer', 'Updated testimonial display order', user.id);

  res.json({
    success: true,
    testimonials: getSortedTestimonials()
  });
});

// ADMIN: Bulk publish, unpublish, or toggle status for selected testimonials
router.put('/bulk-status', authenticateToken, requirePermission('customizer', 'update'), (req: AuthenticatedRequest, res: Response): void => {
  const user = req.user!;
  const rawIds = Array.isArray(req.body?.ids) ? req.body.ids : [];
  const cleanIds = Array.from(
    new Set(
      rawIds
        .filter((id: unknown): id is string => typeof id === 'string' && id.trim().length > 0 && !FORBIDDEN_KEYS.has(id))
        .slice(0, 200)
    )
  );

  if (cleanIds.length === 0) {
    res.status(400).json({ error: 'At least one valid testimonial ID is required.' });
    return;
  }

  const targetActive = typeof req.body?.active === 'boolean' ? req.body.active : undefined;
  const idSet = new Set(cleanIds);
  let updatedCount = 0;

  db.update(d => {
    const list = Array.isArray(d.customizerSettings.testimonials) ? d.customizerSettings.testimonials : [];
    d.customizerSettings.testimonials = list.map(item => {
      if (!idSet.has(item.id)) return item;
      updatedCount += 1;
      const nextActive = targetActive !== undefined ? targetActive : !(item.active !== false);
      return {
        ...item,
        active: nextActive,
        status: nextActive ? 'approved' : (item.status === 'pending' ? 'pending' : item.status)
      };
    });
    if (updatedCount > 0) {
      d.customizerSettings.updatedAt = new Date().toISOString();
    }
  });

  if (updatedCount === 0) {
    res.status(404).json({ error: 'No matching testimonials found.' });
    return;
  }

  const actionLabel =
    targetActive === true
      ? 'Published'
      : targetActive === false
        ? 'Unpublished'
        : 'Toggled publish status for';
  db.logAudit(user.name, 'BULK_UPDATE_TESTIMONIALS_STATUS', 'customizer', `${actionLabel} ${updatedCount} testimonial(s)`, user.id);

  res.json({
    success: true,
    updatedCount,
    testimonials: getSortedTestimonials()
  });
});

// ADMIN: Bulk delete selected testimonials
router.post('/bulk-delete', authenticateToken, requirePermission('customizer', 'update'), (req: AuthenticatedRequest, res: Response): void => {
  const user = req.user!;
  const rawIds = Array.isArray(req.body?.ids) ? req.body.ids : [];
  const cleanIds = Array.from(
    new Set(
      rawIds
        .filter((id: unknown): id is string => typeof id === 'string' && id.trim().length > 0 && !FORBIDDEN_KEYS.has(id))
        .slice(0, 200)
    )
  );

  if (cleanIds.length === 0) {
    res.status(400).json({ error: 'At least one valid testimonial ID is required.' });
    return;
  }

  const idSet = new Set(cleanIds);
  let deletedCount = 0;

  db.update(d => {
    const list = Array.isArray(d.customizerSettings.testimonials) ? d.customizerSettings.testimonials : [];
    const remaining = list
      .filter(item => {
        if (idSet.has(item.id)) {
          deletedCount += 1;
          return false;
        }
        return true;
      })
      .sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
      .map((item, idx) => ({ ...item, order: idx + 1 }));

    if (deletedCount > 0) {
      d.customizerSettings.testimonials = remaining;
      d.customizerSettings.updatedAt = new Date().toISOString();
    }
  });

  if (deletedCount === 0) {
    res.status(404).json({ error: 'No matching testimonials found.' });
    return;
  }

  db.logAudit(user.name, 'BULK_DELETE_TESTIMONIALS', 'customizer', `Removed ${deletedCount} selected testimonial(s)`, user.id);

  res.json({
    success: true,
    deletedCount,
    testimonials: getSortedTestimonials()
  });
});

// ADMIN: Edit an existing testimonial immediately
router.put('/:id', authenticateToken, requirePermission('customizer', 'update'), (req: AuthenticatedRequest, res: Response): void => {
  const user = req.user!;
  const { id } = req.params;
  if (!id || FORBIDDEN_KEYS.has(id)) {
    res.status(400).json({ error: 'Invalid testimonial ID.' });
    return;
  }

  const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, any>;
  let updated: TestimonialItem | undefined;

  db.update(d => {
    const list = Array.isArray(d.customizerSettings.testimonials) ? d.customizerSettings.testimonials : [];
    const idx = list.findIndex(t => t.id === id);
    if (idx === -1) return;

    const existing = list[idx];
    const nextQuote = body.quote !== undefined ? sanitizePlainText(body.quote, 1000).trim() : existing.quote;
    const nextAuthor = body.author !== undefined ? sanitizePlainText(body.author, 120).trim() : existing.author;

    if (!nextQuote || !nextAuthor) return;

    const nextActive = typeof body.active === 'boolean' ? body.active : existing.active;
    updated = {
      ...existing,
      quote: nextQuote,
      author: nextAuthor,
      role: body.role !== undefined ? sanitizePlainText(body.role, 120).trim() : (existing.role || ''),
      location: body.location !== undefined ? sanitizePlainText(body.location, 120).trim() : existing.location,
      rating: body.rating !== undefined ? clampRating(Number(body.rating)) : (existing.rating ?? 5),
      active: nextActive,
      status: nextActive ? 'approved' : existing.status,
      order: typeof body.order === 'number' && Number.isFinite(body.order) ? body.order : existing.order
    };
    list[idx] = updated;
    d.customizerSettings.testimonials = list;
    d.customizerSettings.updatedAt = new Date().toISOString();
  });

  if (!updated) {
    res.status(404).json({ error: 'Testimonial not found or quote/author cannot be empty.' });
    return;
  }

  db.logAudit(user.name, 'UPDATE_TESTIMONIAL', 'customizer', `Updated testimonial from ${updated.author}`, user.id);

  res.json({
    success: true,
    testimonial: updated,
    testimonials: getSortedTestimonials()
  });
});

// ADMIN: Remove a testimonial immediately
router.delete('/:id', authenticateToken, requirePermission('customizer', 'update'), (req: AuthenticatedRequest, res: Response): void => {
  const user = req.user!;
  const { id } = req.params;
  if (!id || FORBIDDEN_KEYS.has(id)) {
    res.status(400).json({ error: 'Invalid testimonial ID.' });
    return;
  }

  let removedItem: TestimonialItem | undefined;
  db.update(d => {
    const list = Array.isArray(d.customizerSettings.testimonials) ? d.customizerSettings.testimonials : [];
    removedItem = list.find(t => t.id === id);
    if (!removedItem) return;

    const remaining = list
      .filter(t => t.id !== id)
      .sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
      .map((t, idx) => ({ ...t, order: idx + 1 }));

    d.customizerSettings.testimonials = remaining;
    d.customizerSettings.updatedAt = new Date().toISOString();
  });

  if (!removedItem) {
    res.status(404).json({ error: 'Testimonial not found.' });
    return;
  }

  db.logAudit(user.name, 'DELETE_TESTIMONIAL', 'customizer', `Removed testimonial from ${removedItem.author}`, user.id);

  res.json({
    success: true,
    testimonials: getSortedTestimonials()
  });
});

export default router;
