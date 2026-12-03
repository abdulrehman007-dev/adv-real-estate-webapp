import { Router, Response } from 'express';
import { db } from '../db.ts';
import { authenticateToken, requirePermission, sanitizePlainText, AuthenticatedRequest } from '../auth.ts';
import type { ConciergeRequest, ConciergeRequestStatus, ConciergeServiceId } from '../../src/types/index.ts';

const router = Router();

const VALID_SERVICES: ConciergeServiceId[] = [
  'property_staging',
  'private_viewing',
  'legal_review',
  'architectural_appraisal',
  'relocation_concierge'
];

const VALID_STATUSES: ConciergeRequestStatus[] = [
  'requested',
  'in_review',
  'scheduled',
  'in_progress',
  'completed',
  'cancelled'
];

const SERVICE_LABELS: Record<ConciergeServiceId, string> = {
  property_staging: 'Property Staging Consultation',
  private_viewing: 'Private Viewing Arrangement',
  legal_review: 'Legal & Title Due Diligence',
  architectural_appraisal: 'Architectural Appraisal',
  relocation_concierge: 'Relocation & Cross-Border Concierge'
};

function normalizeServices(input: unknown): ConciergeServiceId[] {
  if (!Array.isArray(input)) return [];
  const unique = new Set<ConciergeServiceId>();
  for (const item of input) {
    const val = String(item).trim() as ConciergeServiceId;
    if (VALID_SERVICES.includes(val)) {
      unique.add(val);
    }
  }
  return Array.from(unique);
}

// 1. CLIENT: List authenticated user's concierge requests
router.get('/my', authenticateToken, (req: AuthenticatedRequest, res: Response): void => {
  const user = req.user!;
  const data = db.get();
  const requests = (data.conciergeRequests || [])
    .filter(r => r.userId === user.id)
    .map(r => {
      const liveProp = data.properties.find(p => p.id === r.propertyId);
      return {
        ...r,
        propertyTitle: liveProp?.title || r.propertyTitle,
        propertySlug: liveProp?.slug || r.propertySlug || r.propertyId,
        propertyRef: liveProp?.refNumber || r.propertyRef,
        city: liveProp?.city || r.city,
        country: liveProp?.country || r.country,
        imageUrl: liveProp?.images?.[0]?.url || r.imageUrl
      };
    })
    .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());

  res.json({ requests });
});

// 2. CLIENT: Get current active concierge request for a specific property
router.get('/property/:propertyId', authenticateToken, (req: AuthenticatedRequest, res: Response): void => {
  const user = req.user!;
  const { propertyId } = req.params;
  const data = db.get();
  const prop = data.properties.find(p => p.id === propertyId || p.slug === propertyId);
  const resolvedPropertyId = prop ? prop.id : propertyId;

  const existing = (data.conciergeRequests || [])
    .filter(r => r.userId === user.id && r.propertyId === resolvedPropertyId && r.status !== 'cancelled')
    .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime())[0] || null;

  res.json({ request: existing });
});

// 3. CLIENT: Submit or update white-glove concierge request for a property
router.post('/', authenticateToken, (req: AuthenticatedRequest, res: Response): void => {
  const user = req.user!;
  const { propertyId, services, preferredDate, notes } = req.body || {};

  if (!propertyId) {
    res.status(400).json({ error: 'Property ID is required.' });
    return;
  }

  const sanitizedServices = normalizeServices(services);
  if (sanitizedServices.length === 0) {
    res.status(400).json({ error: 'Please select at least one concierge service.' });
    return;
  }

  const data = db.get();
  const prop = data.properties.find(p => p.id === propertyId || p.slug === propertyId);
  if (!prop) {
    res.status(404).json({ error: 'Property not found.' });
    return;
  }

  const cleanDate = preferredDate ? sanitizePlainText(String(preferredDate), 40) : undefined;
  const cleanNotes = notes ? sanitizePlainText(String(notes), 1200) : undefined;
  const assignedAgent = prop.assignedEmployeeName
    || (prop.contactAgentId ? data.users.find(u => u.id === prop.contactAgentId)?.name : undefined);

  const now = new Date().toISOString();
  let savedRecord!: ConciergeRequest;
  let isUpdate = false;

  db.update(d => {
    if (!d.conciergeRequests) d.conciergeRequests = [];
    const activeExisting = d.conciergeRequests.find(
      r => r.userId === user.id && r.propertyId === prop.id && r.status !== 'cancelled' && r.status !== 'completed'
    );

    if (activeExisting) {
      activeExisting.services = sanitizedServices;
      activeExisting.preferredDate = cleanDate;
      activeExisting.notes = cleanNotes;
      activeExisting.updatedAt = now;
      savedRecord = activeExisting;
      isUpdate = true;
    } else {
      const created: ConciergeRequest = {
        id: `conc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        userId: user.id,
        userName: user.name,
        userEmail: user.email,
        propertyId: prop.id,
        propertyTitle: prop.title,
        propertySlug: prop.slug,
        propertyRef: prop.refNumber,
        city: prop.city,
        country: prop.country,
        imageUrl: prop.images?.[0]?.url,
        services: sanitizedServices,
        preferredDate: cleanDate,
        notes: cleanNotes,
        status: 'requested',
        assignedAgentName: assignedAgent,
        createdAt: now,
        updatedAt: now
      };
      d.conciergeRequests.unshift(created);
      savedRecord = created;
    }

    const serviceNames = sanitizedServices.map(s => SERVICE_LABELS[s] || s).join(', ');
    d.notifications.unshift({
      id: `inapp-${Date.now()}`,
      targetRole: 'Admin',
      title: isUpdate ? 'Concierge Request Updated' : 'New White-Glove Concierge Request',
      message: `${user.name} requested [${serviceNames}] for ${prop.title} (${prop.refNumber}).`,
      category: 'appointment',
      link: '/admin',
      isRead: false,
      createdAt: now
    });
  });

  db.logAudit(
    user.name,
    isUpdate ? 'UPDATE_CONCIERGE_REQUEST' : 'CREATE_CONCIERGE_REQUEST',
    'crm',
    `${isUpdate ? 'Updated' : 'Submitted'} concierge services (${sanitizedServices.join(', ')}) for ${prop.refNumber}`,
    user.id
  );

  res.status(isUpdate ? 200 : 201).json({
    success: true,
    message: isUpdate
      ? 'Your concierge service selection has been updated.'
      : 'Your white-glove concierge request has been dispatched to our advisory desk.',
    request: savedRecord
  });
});

// 4. CLIENT: Cancel own concierge request
router.patch('/:id/cancel', authenticateToken, (req: AuthenticatedRequest, res: Response): void => {
  const user = req.user!;
  const { id } = req.params;
  let resultStatus: 'not_found' | 'forbidden' | 'ok' = 'not_found';
  let updated: ConciergeRequest | undefined;

  db.update(d => {
    const rec = (d.conciergeRequests || []).find(r => r.id === id);
    if (!rec) return;
    if (rec.userId !== user.id) {
      resultStatus = 'forbidden';
      return;
    }
    rec.status = 'cancelled';
    rec.updatedAt = new Date().toISOString();
    updated = rec;
    resultStatus = 'ok';
  });

  if (resultStatus === 'not_found') {
    res.status(404).json({ error: 'Concierge request not found.' });
    return;
  }
  if (resultStatus === 'forbidden') {
    res.status(403).json({ error: 'Permission denied: you do not own this concierge request.' });
    return;
  }

  db.logAudit(user.name, 'CANCEL_CONCIERGE_REQUEST', 'crm', `Cancelled concierge request ${id}`, user.id);
  res.json({ success: true, message: 'Concierge request cancelled.', request: updated });
});

// 5. ADMIN / STAFF: List all concierge requests
router.get('/admin', authenticateToken, requirePermission('crm', 'read'), (_req: AuthenticatedRequest, res: Response): void => {
  const data = db.get();
  const requests = [...(data.conciergeRequests || [])]
    .map(r => {
      const liveProp = data.properties.find(p => p.id === r.propertyId);
      return {
        ...r,
        propertyTitle: liveProp?.title || r.propertyTitle,
        propertySlug: liveProp?.slug || r.propertySlug || r.propertyId,
        propertyRef: liveProp?.refNumber || r.propertyRef,
        city: liveProp?.city || r.city,
        country: liveProp?.country || r.country,
        imageUrl: liveProp?.images?.[0]?.url || r.imageUrl
      };
    })
    .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());

  res.json({ requests });
});

// 6. ADMIN / STAFF: Update concierge request status & staff notes
router.patch('/admin/:id', authenticateToken, requirePermission('crm', 'update'), (req: AuthenticatedRequest, res: Response): void => {
  const user = req.user!;
  const { id } = req.params;
  const { status, staffNotes, assignedAgentName } = req.body || {};

  if (status && !VALID_STATUSES.includes(status)) {
    res.status(400).json({ error: `Invalid status. Must be one of: ${VALID_STATUSES.join(', ')}` });
    return;
  }

  let updated: ConciergeRequest | undefined;
  const now = new Date().toISOString();

  db.update(d => {
    const rec = (d.conciergeRequests || []).find(r => r.id === id);
    if (!rec) return;

    if (status) rec.status = status;
    if (staffNotes !== undefined) rec.staffNotes = sanitizePlainText(String(staffNotes), 1000);
    if (assignedAgentName !== undefined) rec.assignedAgentName = sanitizePlainText(String(assignedAgentName), 120);
    rec.updatedAt = now;
    updated = rec;

    d.notifications.unshift({
      id: `inapp-${Date.now()}`,
      userId: rec.userId,
      title: 'Concierge Request Status Updated',
      message: `Your white-glove concierge request for ${rec.propertyTitle} is now ${rec.status.replace(/_/g, ' ')}.`,
      category: 'appointment',
      link: '/client?tab=concierge',
      isRead: false,
      createdAt: now
    });
  });

  if (!updated) {
    res.status(404).json({ error: 'Concierge request not found.' });
    return;
  }

  db.logAudit(
    user.name,
    'UPDATE_CONCIERGE_STATUS',
    'crm',
    `Updated concierge request ${updated.id} status to ${updated.status}`,
    user.id
  );

  res.json({
    success: true,
    message: `Concierge request status updated to '${updated.status.replace(/_/g, ' ')}'.`,
    request: updated
  });
});

export default router;
