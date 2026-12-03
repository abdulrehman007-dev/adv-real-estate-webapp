import { Router, Request, Response } from 'express';
import { db } from '../db.ts';
import {
  authenticateToken,
  optionalAuth,
  requirePermission,
  getUserDataScope,
  sanitizePlainText,
  AuthenticatedRequest
} from '../auth.ts';
import type {
  InquiryLead,
  LeadStatus,
  LeadPriority,
  LeadInteraction,
  LeadTask,
  ViewingAppointment,
  AppointmentStatus,
  FinanceDeal
} from '../../src/types/index.ts';

const router = Router();

const VALID_LEAD_STATUSES = new Set<LeadStatus>([
  'new',
  'contacted',
  'follow_up_required',
  'viewing_scheduled',
  'negotiation',
  'won',
  'lost'
]);

const VALID_LEAD_PRIORITIES = new Set<LeadPriority>(['low', 'medium', 'high', 'vip']);

const VALID_APPT_STATUSES = new Set<AppointmentStatus>([
  'requested',
  'confirmed',
  'rescheduled',
  'completed',
  'cancelled',
  'no_show'
]);

const VALID_MEETING_TYPES = new Set(['in_person', 'video_tour', 'private_charter']);
const VALID_INTERACTION_TYPES = new Set([
  'call',
  'phone',
  'meeting',
  'email',
  'whatsapp',
  'video_call',
  'note',
  'inquiry',
  'status_change',
  'assignment',
  'task',
  'viewing'
]);

function appendLeadActivity(
  lead: InquiryLead,
  entry: {
    type: LeadInteraction['type'];
    summary: string;
    conductedByUserId: string;
    conductedByName: string;
    outcome?: string;
    automated?: boolean;
    metadata?: Record<string, string | number | boolean>;
    timestamp?: string;
  }
) {
  if (!Array.isArray(lead.interactions)) {
    lead.interactions = [];
  }
  lead.interactions.unshift({
    id: `int-${Date.now()}-${Math.floor(Math.random() * 10000)}`,
    type: entry.type,
    summary: sanitizePlainText(entry.summary, 2000),
    conductedByUserId: entry.conductedByUserId || 'system',
    conductedByName: sanitizePlainText(entry.conductedByName || 'System', 120),
    timestamp: entry.timestamp || new Date().toISOString(),
    ...(entry.outcome ? { outcome: sanitizePlainText(entry.outcome, 500) } : {}),
    ...(entry.automated ? { automated: true } : {}),
    ...(entry.metadata ? { metadata: entry.metadata } : {})
  });
}

function sanitizeSafeHttpUrl(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString().slice(0, 500);
    }
  } catch {
    return '';
  }
  return '';
}

function computeLeadScore(lead: Partial<InquiryLead>): number {
  let score = 30;
  if (lead.priority === 'vip') score += 35;
  else if (lead.priority === 'high') score += 22;
  else if (lead.priority === 'medium') score += 10;

  if (lead.status === 'won') score += 30;
  else if (lead.status === 'negotiation') score += 24;
  else if (lead.status === 'viewing_scheduled') score += 18;
  else if (lead.status === 'follow_up_required') score += 12;
  else if (lead.status === 'contacted') score += 8;
  else if (lead.status === 'lost') score -= 25;

  const interactionsCount = Array.isArray(lead.interactions) ? lead.interactions.length : 0;
  score += Math.min(15, interactionsCount * 4);

  if (lead.propertyId) score += 6;
  if (typeof lead.estimatedBudget === 'number' && lead.estimatedBudget > 0) score += 6;
  if (lead.phone && lead.phone.trim()) score += 4;

  return Math.max(5, Math.min(100, Math.round(score)));
}

function sanitizeTags(input: unknown): string[] {
  if (!Array.isArray(input)) return [];
  return Array.from(
    new Set(
      input
        .filter((t): t is string => typeof t === 'string')
        .map(t => sanitizePlainText(t, 32).trim())
        .filter(Boolean)
    )
  ).slice(0, 10);
}

function buildAppointmentConflictMap(appointments: ViewingAppointment[]): Record<string, string[]> {
  const conflicts: Record<string, string[]> = {};
  const active = appointments.filter(
    a => a.status !== 'cancelled' && a.status !== 'no_show' && a.status !== 'completed'
  );
  for (let i = 0; i < active.length; i++) {
    for (let j = i + 1; j < active.length; j++) {
      const a = active[i];
      const b = active[j];
      if (a.scheduledDate !== b.scheduledDate || a.scheduledTime !== b.scheduledTime) continue;
      const sameAgent = Boolean(a.agentUserId && b.agentUserId && a.agentUserId === b.agentUserId);
      const sameProp = Boolean(a.propertyId && b.propertyId && a.propertyId === b.propertyId);
      if (sameAgent || sameProp) {
        conflicts[a.id] = [...(conflicts[a.id] || []), b.id];
        conflicts[b.id] = [...(conflicts[b.id] || []), a.id];
      }
    }
  }
  return conflicts;
}

// 1. PUBLIC: Submit an inquiry, viewing request, or contact form
router.post('/inquire', optionalAuth, (req: AuthenticatedRequest, res: Response): void => {
  const {
    name,
    email,
    phone,
    preferredContact,
    propertyId,
    propertyTitle,
    type,
    message,
    consentGiven
  } = req.body;

  if (!name || !email || !message) {
    res.status(400).json({ error: 'Name, email, and message are required.' });
    return;
  }

  const newId = `lead-${Date.now()}`;
  const data = db.get();
  const settings = data.companySettings;
  const linkedProperty = propertyId ? data.properties.find(p => p.id === propertyId) : undefined;
  const assignedAgent = linkedProperty?.contactAgentId
    ? data.users.find(u => u.id === linkedProperty.contactAgentId)
    : undefined;

  const lead: InquiryLead = {
    id: newId,
    name: sanitizePlainText(name, 120),
    email: String(email).trim().toLowerCase(),
    phone: phone ? sanitizePlainText(phone, 40) : '',
    preferredContact: preferredContact || 'email',
    propertyId: propertyId || undefined,
    propertyTitle: propertyTitle ? sanitizePlainText(propertyTitle, 200) : linkedProperty?.title,
    clientUserId: req.user?.id,
    type: type || (propertyId ? 'property_inquiry' : 'general_contact'),
    status: 'new',
    priority: 'medium',
    estimatedBudget: linkedProperty ? (linkedProperty.originalPrice ?? linkedProperty.price) : undefined,
    estimatedCurrency: linkedProperty ? (linkedProperty.originalCurrency || linkedProperty.currency || 'USD') : undefined,
    tags: [],
    tasks: [],
    source: propertyId ? 'Property Page' : 'Contact Form',
    assignedToUserId: assignedAgent?.id,
    assignedToName: assignedAgent?.name,
    notes: '',
    interactions: [
      {
        id: `int-${Date.now()}-inq`,
        type: 'inquiry',
        summary: `Submitted ${String(type || (propertyId ? 'property_inquiry' : 'general_contact')).replace(/_/g, ' ')} via ${propertyId ? 'Property Page' : 'Contact Form'}: "${sanitizePlainText(message, 280)}"`,
        conductedByUserId: req.user?.id || 'visitor',
        conductedByName: sanitizePlainText(name, 120),
        timestamp: new Date().toISOString(),
        outcome: `Preferred channel: ${preferredContact || 'email'}`,
        automated: true,
        metadata: {
          channel: String(preferredContact || 'email'),
          propertyId: String(propertyId || '')
        }
      }
    ],
    consentGiven: !!consentGiven,
    message: sanitizePlainText(message, 4000),
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  };
  lead.leadScore = computeLeadScore(lead);

  const emailConfigured = settings.emailSmtpConfigured;
  const whatsappConfigured = settings.whatsappApiConfigured;

  const notifEmail = {
    id: `notif-${Date.now()}-em`,
    recipient: lead.email,
    channel: 'email' as const,
    purpose: 'Inquiry Confirmation Dossier',
    status: emailConfigured ? ('sent' as const) : ('not_configured' as const),
    message: `Thank you for your inquiry regarding ${lead.propertyTitle || settings.companyName}.`,
    timestamp: new Date().toISOString(),
    errorMessage: emailConfigured ? undefined : 'Email SMTP not configured in Company Settings.'
  };

  db.update(d => {
    d.inquiries.unshift(lead);
    d.notificationLogs.unshift(notifEmail);
    d.notifications.unshift({
      id: `inapp-${Date.now()}`,
      userId: assignedAgent?.id,
      title: 'New Property Inquiry Received',
      message: `${lead.name} inquired about ${lead.propertyTitle || 'Advisory Services'}.`,
      category: 'lead',
      link: '/admin',
      isRead: false,
      createdAt: new Date().toISOString()
    });
  });

  db.logAudit(lead.name, 'INQUIRY_SUBMITTED', 'crm', `New inquiry for ${lead.propertyTitle || 'General Services'}`);

  res.status(201).json({
    success: true,
    message: 'Your inquiry has been received. A senior private advisor will be in contact shortly.',
    leadId: lead.id,
    notificationStatus: {
      email: notifEmail.status,
      whatsapp: whatsappConfigured ? 'sent' : 'not_configured'
    }
  });
});

// 2. CLIENT: View my own inquiry history
router.get('/my-inquiries', authenticateToken, (req: AuthenticatedRequest, res: Response): void => {
  const user = req.user!;
  const data = db.get();
  const mine = data.inquiries.filter(
    l => l.clientUserId === user.id || l.email.toLowerCase() === user.email.toLowerCase()
  );
  res.json({ inquiries: mine });
});

// 2b. ADMIN / AGENT: Export leads to CSV
router.get('/export/csv', authenticateToken, requirePermission('crm', 'export'), (_req: AuthenticatedRequest, res: Response): void => {
  const leads = db.get().inquiries;

  const header = 'ID,Name,Email,Phone,Preferred Contact,Property,Type,Priority,Score,Estimated Budget,Currency,Status,Source,Assigned Agent,Follow-Up Date,Created At\n';
  const rows = leads.map(l => {
    return [
      `"${l.id}"`,
      `"${l.name.replace(/"/g, '""')}"`,
      `"${l.email}"`,
      `"${l.phone}"`,
      `"${l.preferredContact}"`,
      `"${(l.propertyTitle || 'N/A').replace(/"/g, '""')}"`,
      `"${l.type}"`,
      `"${l.priority || 'medium'}"`,
      `"${l.leadScore ?? computeLeadScore(l)}"`,
      `"${l.estimatedBudget ?? ''}"`,
      `"${l.estimatedCurrency || 'USD'}"`,
      `"${l.status}"`,
      `"${(l.source || '').replace(/"/g, '""')}"`,
      `"${(l.assignedToName || 'Unassigned').replace(/"/g, '""')}"`,
      `"${l.nextFollowUpDate || 'None'}"`,
      `"${l.createdAt}"`
    ].join(',');
  }).join('\n');

  res.setHeader('Content-Type', 'text/csv');
  res.setHeader('Content-Disposition', `attachment; filename="crm-leads-${Date.now()}.csv"`);
  res.send(header + rows);
});

// 3. ADMIN / AGENT: List leads (enforces dataScope + rich CRM analytics)
router.get('/', authenticateToken, requirePermission('crm', 'read'), (req: AuthenticatedRequest, res: Response): void => {
  const { status, type, priority, source, overdueOnly, search } = req.query;
  const user = req.user!;
  const scope = getUserDataScope(user);
  const data = db.get();
  let list = [...data.inquiries].map(l => ({
    ...l,
    leadScore: l.leadScore ?? computeLeadScore(l),
    tasks: Array.isArray(l.tasks) ? l.tasks : [],
    tags: Array.isArray(l.tags) ? l.tags : []
  }));

  if (scope === 'assigned') {
    list = list.filter(l => l.assignedToUserId === user.id || !l.assignedToUserId);
  } else if (scope === 'own') {
    list = list.filter(l => l.assignedToUserId === user.id || l.clientUserId === user.id);
  }

  const scopedBase = [...list];
  const todayIso = new Date().toISOString().slice(0, 10);

  if (status && status !== 'all') list = list.filter(l => l.status === status);
  if (type && type !== 'all') list = list.filter(l => l.type === type);
  if (priority && priority !== 'all') list = list.filter(l => (l.priority || 'medium') === priority);
  if (source && source !== 'all') list = list.filter(l => (l.source || '').toLowerCase() === String(source).toLowerCase());
  if (overdueOnly === 'true') {
    list = list.filter(
      l => Boolean(l.nextFollowUpDate && l.nextFollowUpDate < todayIso && l.status !== 'won' && l.status !== 'lost')
    );
  }

  if (search) {
    const q = String(search).toLowerCase();
    list = list.filter(
      l =>
        l.name.toLowerCase().includes(q) ||
        l.email.toLowerCase().includes(q) ||
        l.phone.toLowerCase().includes(q) ||
        (l.propertyTitle && l.propertyTitle.toLowerCase().includes(q)) ||
        (l.source && l.source.toLowerCase().includes(q)) ||
        (l.tags || []).some(t => t.toLowerCase().includes(q))
    );
  }

  const pipelineCounts = {
    new: scopedBase.filter(l => l.status === 'new').length,
    contacted: scopedBase.filter(l => l.status === 'contacted').length,
    follow_up_required: scopedBase.filter(l => l.status === 'follow_up_required').length,
    viewing_scheduled: scopedBase.filter(l => l.status === 'viewing_scheduled').length,
    negotiation: scopedBase.filter(l => l.status === 'negotiation').length,
    won: scopedBase.filter(l => l.status === 'won').length,
    lost: scopedBase.filter(l => l.status === 'lost').length,
    total: scopedBase.length
  };

  const activeLeads = scopedBase.filter(l => l.status !== 'won' && l.status !== 'lost');
  const overdueFollowUps = activeLeads.filter(l => Boolean(l.nextFollowUpDate && l.nextFollowUpDate < todayIso)).length;
  const vipHighCount = activeLeads.filter(l => l.priority === 'vip' || l.priority === 'high').length;
  const unassignedCount = activeLeads.filter(l => !l.assignedToUserId).length;
  const avgLeadScore = scopedBase.length
    ? Math.round(scopedBase.reduce((sum, l) => sum + (l.leadScore ?? 50), 0) / scopedBase.length)
    : 0;
  const conversionRate = scopedBase.length
    ? Math.round((pipelineCounts.won / scopedBase.length) * 100)
    : 0;

  const sourceCounts: Record<string, number> = {};
  scopedBase.forEach(l => {
    const src = l.source || 'Direct';
    sourceCounts[src] = (sourceCounts[src] || 0) + 1;
  });

  const upcomingAppointmentsCount = data.appointments.filter(
    a => (a.status === 'requested' || a.status === 'confirmed' || a.status === 'rescheduled') && a.scheduledDate >= todayIso
  ).length;

  res.json({
    leads: list,
    pipelineCounts,
    analytics: {
      total: scopedBase.length,
      activeCount: activeLeads.length,
      wonCount: pipelineCounts.won,
      lostCount: pipelineCounts.lost,
      conversionRate,
      overdueFollowUps,
      vipHighCount,
      unassignedCount,
      avgLeadScore,
      upcomingAppointmentsCount,
      sourceBreakdown: Object.entries(sourceCounts).map(([name, count]) => ({ name, count }))
    },
    recentNotifications: data.notificationLogs.slice(0, 15)
  });
});

// 3b. ADMIN / AGENT: Unified chronological CRM Activity Log across scoped leads
router.get('/activity-log', authenticateToken, requirePermission('crm', 'read'), (req: AuthenticatedRequest, res: Response): void => {
  const { leadId, type, search, limit } = req.query;
  const user = req.user!;
  const scope = getUserDataScope(user);
  const data = db.get();
  let scopedLeads = [...data.inquiries];

  if (scope === 'assigned') {
    scopedLeads = scopedLeads.filter(l => l.assignedToUserId === user.id || !l.assignedToUserId);
  } else if (scope === 'own') {
    scopedLeads = scopedLeads.filter(l => l.assignedToUserId === user.id || l.clientUserId === user.id);
  }

  if (leadId && leadId !== 'all') {
    scopedLeads = scopedLeads.filter(l => l.id === String(leadId));
  }

  const entries: Array<
    LeadInteraction & {
      leadId: string;
      leadName: string;
      leadEmail: string;
      leadStatus: LeadStatus;
      leadPriority?: LeadPriority;
      propertyId?: string;
      propertyTitle?: string;
      assignedToName?: string;
    }
  > = [];

  for (const lead of scopedLeads) {
    const list = Array.isArray(lead.interactions) ? lead.interactions : [];
    for (const item of list) {
      entries.push({
        ...item,
        leadId: lead.id,
        leadName: lead.name,
        leadEmail: lead.email,
        leadStatus: lead.status,
        leadPriority: lead.priority,
        propertyId: lead.propertyId,
        propertyTitle: lead.propertyTitle,
        assignedToName: lead.assignedToName
      });
    }
    // Synthesize initial inquiry anchor if lead has zero interactions recorded
    if (list.length === 0) {
      entries.push({
        id: `int-origin-${lead.id}`,
        type: 'inquiry',
        summary: lead.message || `Lead originated from ${lead.source || 'Direct Advisory Entry'}.`,
        conductedByUserId: lead.clientUserId || 'visitor',
        conductedByName: lead.name,
        timestamp: lead.createdAt,
        outcome: `Status: ${lead.status.replace(/_/g, ' ')}`,
        automated: true,
        leadId: lead.id,
        leadName: lead.name,
        leadEmail: lead.email,
        leadStatus: lead.status,
        leadPriority: lead.priority,
        propertyId: lead.propertyId,
        propertyTitle: lead.propertyTitle,
        assignedToName: lead.assignedToName
      });
    }
  }

  let filtered = entries.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());

  if (type && type !== 'all') {
    const t = String(type);
    if (t === 'calls') {
      filtered = filtered.filter(e => e.type === 'call' || e.type === 'phone' || e.type === 'video_call');
    } else if (t === 'meetings') {
      filtered = filtered.filter(e => e.type === 'meeting' || e.type === 'viewing');
    } else if (t === 'messaging') {
      filtered = filtered.filter(e => e.type === 'email' || e.type === 'whatsapp' || e.type === 'inquiry');
    } else if (t === 'pipeline') {
      filtered = filtered.filter(e => e.type === 'status_change' || e.type === 'assignment' || e.type === 'task');
    } else {
      filtered = filtered.filter(e => e.type === t);
    }
  }

  if (search && typeof search === 'string' && search.trim()) {
    const q = search.trim().toLowerCase();
    filtered = filtered.filter(
      e =>
        e.summary.toLowerCase().includes(q) ||
        e.leadName.toLowerCase().includes(q) ||
        e.conductedByName.toLowerCase().includes(q) ||
        (e.outcome && e.outcome.toLowerCase().includes(q)) ||
        (e.propertyTitle && e.propertyTitle.toLowerCase().includes(q))
    );
  }

  const maxItems = Math.min(300, Math.max(10, Number(limit) || 120));
  res.json({
    activities: filtered.slice(0, maxItems),
    total: filtered.length,
    counts: {
      all: entries.length,
      automated: entries.filter(e => e.automated).length,
      manual: entries.filter(e => !e.automated).length,
      calls: entries.filter(e => e.type === 'call' || e.type === 'phone' || e.type === 'video_call').length,
      meetings: entries.filter(e => e.type === 'meeting' || e.type === 'viewing').length,
      messaging: entries.filter(e => e.type === 'email' || e.type === 'whatsapp' || e.type === 'inquiry').length,
      pipeline: entries.filter(e => e.type === 'status_change' || e.type === 'assignment' || e.type === 'task').length
    }
  });
});

// 4. ADMIN / AGENT: Manually create lead
router.post('/create', authenticateToken, requirePermission('crm', 'create'), (req: AuthenticatedRequest, res: Response): void => {
  const user = req.user!;
  const body = req.body;

  if (!body.name || !body.email) {
    res.status(400).json({ error: 'Lead name and email are required.' });
    return;
  }

  const data = db.get();
  const prop = body.propertyId ? data.properties.find(p => p.id === body.propertyId) : undefined;
  const assignedUser = body.assignedToUserId ? data.users.find(u => u.id === body.assignedToUserId) : user;

  const safeStatus: LeadStatus = VALID_LEAD_STATUSES.has(body.status) ? body.status : 'new';
  const safePriority: LeadPriority = VALID_LEAD_PRIORITIES.has(body.priority) ? body.priority : 'medium';
  const rawBudget = Number(body.estimatedBudget);

  const newLead: InquiryLead = {
    id: `lead-${Date.now()}`,
    name: sanitizePlainText(body.name, 120),
    email: String(body.email).trim().toLowerCase(),
    phone: sanitizePlainText(body.phone || '', 40),
    preferredContact: body.preferredContact || 'email',
    propertyId: prop?.id || body.propertyId || undefined,
    propertyTitle: prop?.title || sanitizePlainText(body.propertyTitle || '', 200) || undefined,
    type: body.type || 'property_inquiry',
    status: safeStatus,
    priority: safePriority,
    estimatedBudget: Number.isFinite(rawBudget) && rawBudget > 0 ? rawBudget : (prop ? (prop.originalPrice ?? prop.price) : undefined),
    estimatedCurrency: body.estimatedCurrency
      ? sanitizePlainText(String(body.estimatedCurrency).toUpperCase(), 8)
      : (prop?.originalCurrency || prop?.currency || 'USD'),
    tags: sanitizeTags(body.tags),
    tasks: [],
    source: sanitizePlainText(body.source || 'Direct Advisory Entry', 80),
    assignedToUserId: assignedUser?.id,
    assignedToName: assignedUser?.name,
    notes: sanitizePlainText(body.notes || '', 2000),
    interactions: [
      {
        id: `int-${Date.now()}-crt`,
        type: 'inquiry',
        summary: `Lead added to CRM (${sanitizePlainText(body.source || 'Direct Advisory Entry', 80)})${prop ? ` for ${prop.title}` : ''}.`,
        conductedByUserId: user.id,
        conductedByName: user.name,
        timestamp: new Date().toISOString(),
        outcome: `Initial stage: ${safeStatus.replace(/_/g, ' ')}`,
        automated: true
      }
    ],
    nextFollowUpDate: body.nextFollowUpDate || undefined,
    consentGiven: true,
    message: sanitizePlainText(body.message || '', 3000),
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  };

  const manualScore = Number(body.leadScore);
  newLead.leadScore = Number.isFinite(manualScore) && manualScore >= 1 && manualScore <= 100
    ? Math.round(manualScore)
    : computeLeadScore(newLead);

  db.update(d => {
    d.inquiries.unshift(newLead);
  });

  db.logAudit(user.name, 'CREATE_CRM_LEAD', 'crm', `Created lead ${newLead.name}`, user.id);

  res.status(201).json({ success: true, message: 'Lead created.', lead: newLead });
});

// 4b. ADMIN / AGENT: Bulk update leads
router.post('/bulk-update', authenticateToken, requirePermission('crm', 'update'), (req: AuthenticatedRequest, res: Response): void => {
  const user = req.user!;
  const { ids, status, priority, assignedToUserId } = req.body || {};
  const cleanIds = Array.isArray(ids)
    ? ids.filter((id: unknown): id is string => typeof id === 'string' && id.trim().length > 0).slice(0, 200)
    : [];

  if (cleanIds.length === 0) {
    res.status(400).json({ error: 'Select at least one lead to update.' });
    return;
  }

  const idSet = new Set(cleanIds);
  let updatedCount = 0;

  db.update(d => {
    const staff = assignedToUserId ? d.users.find(u => u.id === assignedToUserId) : undefined;
    d.inquiries.forEach(lead => {
      if (!idSet.has(lead.id)) return;
      const changes: string[] = [];
      if (status && VALID_LEAD_STATUSES.has(status) && status !== lead.status) {
        changes.push(`stage ${lead.status.replace(/_/g, ' ')} -> ${String(status).replace(/_/g, ' ')}`);
        lead.status = status;
      }
      if (priority && VALID_LEAD_PRIORITIES.has(priority) && priority !== lead.priority) {
        changes.push(`priority -> ${priority}`);
        lead.priority = priority;
      }
      if (assignedToUserId !== undefined) {
        const nextName = staff ? staff.name : 'Unassigned';
        if (lead.assignedToUserId !== (assignedToUserId || undefined)) {
          changes.push(`assigned -> ${nextName}`);
        }
        lead.assignedToUserId = assignedToUserId || undefined;
        lead.assignedToName = nextName;
      }
      if (changes.length > 0) {
        appendLeadActivity(lead, {
          type: 'status_change',
          summary: `Bulk CRM update: ${changes.join('; ')}.`,
          conductedByUserId: user.id,
          conductedByName: user.name,
          automated: true
        });
      }
      lead.leadScore = computeLeadScore(lead);
      lead.updatedAt = new Date().toISOString();
      updatedCount += 1;
    });
  });

  db.logAudit(user.name, 'BULK_UPDATE_LEADS', 'crm', `Updated ${updatedCount} lead(s)`, user.id);
  res.json({ success: true, updatedCount });
});

// --- VIEWING APPOINTMENTS (registered before generic /:id routes) ---
router.get('/appointments/list', authenticateToken, (req: AuthenticatedRequest, res: Response): void => {
  const user = req.user!;
  const { status, search, dateFrom, dateTo } = req.query;
  const data = db.get();
  let items = [...data.appointments];

  if (user.role === 'Client / Property Owner') {
    items = items.filter(a => a.clientUserId === user.id || a.clientEmail.toLowerCase() === user.email.toLowerCase());
  } else if (user.role === 'Sales Agent') {
    const scope = getUserDataScope(user);
    if (scope === 'assigned') {
      items = items.filter(a => a.agentUserId === user.id || !a.agentUserId);
    }
  }

  const conflicts = buildAppointmentConflictMap(items);

  if (status && status !== 'all') {
    items = items.filter(a => a.status === status);
  }
  if (dateFrom && typeof dateFrom === 'string') {
    items = items.filter(a => a.scheduledDate >= dateFrom);
  }
  if (dateTo && typeof dateTo === 'string') {
    items = items.filter(a => a.scheduledDate <= dateTo);
  }
  if (search && typeof search === 'string' && search.trim()) {
    const q = search.trim().toLowerCase();
    items = items.filter(
      a =>
        a.propertyTitle.toLowerCase().includes(q) ||
        a.clientName.toLowerCase().includes(q) ||
        a.clientEmail.toLowerCase().includes(q) ||
        (a.agentName || '').toLowerCase().includes(q)
    );
  }

  items.sort((a, b) => {
    const da = `${a.scheduledDate}T${a.scheduledTime || '00:00'}`;
    const dbStr = `${b.scheduledDate}T${b.scheduledTime || '00:00'}`;
    return dbStr.localeCompare(da);
  });

  res.json({ appointments: items, conflicts });
});

router.get('/appointments/export/csv', authenticateToken, requirePermission('crm', 'export'), (_req: AuthenticatedRequest, res: Response): void => {
  const appointments = db.get().appointments;
  const header = 'ID,Property,Client,Email,Phone,Advisor,Date,Time,Duration (min),Format,Status,Notes\n';
  const rows = appointments.map(a =>
    [
      `"${a.id}"`,
      `"${(a.propertyTitle || '').replace(/"/g, '""')}"`,
      `"${(a.clientName || '').replace(/"/g, '""')}"`,
      `"${a.clientEmail || ''}"`,
      `"${a.clientPhone || ''}"`,
      `"${(a.agentName || 'Unassigned').replace(/"/g, '""')}"`,
      `"${a.scheduledDate}"`,
      `"${a.scheduledTime}"`,
      `"${a.durationMinutes || 45}"`,
      `"${a.meetingType}"`,
      `"${a.status}"`,
      `"${(a.notes || '').replace(/"/g, '""')}"`
    ].join(',')
  ).join('\n');

  res.setHeader('Content-Type', 'text/csv');
  res.setHeader('Content-Disposition', `attachment; filename="viewing-appointments-${Date.now()}.csv"`);
  res.send(header + rows);
});

router.post('/appointments', optionalAuth, (req: AuthenticatedRequest, res: Response): void => {
  const body = req.body || {};
  if (!body.propertyId || !body.scheduledDate || !body.scheduledTime || !(body.clientName || req.user?.name)) {
    res.status(400).json({ error: 'Property, date, time, and client name are required.' });
    return;
  }

  const data = db.get();
  const prop = data.properties.find(p => p.id === body.propertyId);
  const requestedAgentId = body.agentUserId || prop?.contactAgentId;
  const agent = requestedAgentId ? data.users.find(u => u.id === requestedAgentId) : undefined;
  const now = new Date().toISOString();

  const rawDuration = Number(body.durationMinutes);
  const durationMinutes = Number.isFinite(rawDuration) ? Math.max(15, Math.min(480, Math.round(rawDuration))) : 45;
  const meetingType = VALID_MEETING_TYPES.has(body.meetingType) ? body.meetingType : 'in_person';
  const safeLink = sanitizeSafeHttpUrl(body.meetingLink);

  const appt: ViewingAppointment = {
    id: `appt-${Date.now()}`,
    propertyId: body.propertyId,
    propertyTitle: prop?.title || sanitizePlainText(body.propertyTitle || 'Property Viewing', 200),
    clientUserId: body.clientUserId || req.user?.id,
    clientName: sanitizePlainText(body.clientName || req.user?.name || '', 120),
    clientEmail: String(body.clientEmail || req.user?.email || '').trim().toLowerCase(),
    clientPhone: sanitizePlainText(body.clientPhone || req.user?.phone || '', 40),
    agentUserId: agent?.id || body.agentUserId || undefined,
    agentName: agent?.name || undefined,
    scheduledDate: sanitizePlainText(String(body.scheduledDate), 20),
    scheduledTime: sanitizePlainText(String(body.scheduledTime), 20),
    durationMinutes,
    meetingType: meetingType as ViewingAppointment['meetingType'],
    ...(safeLink ? { meetingLink: safeLink } : {}),
    status: body.status && VALID_APPT_STATUSES.has(body.status) && req.user && req.user.role !== 'Client / Property Owner'
      ? body.status
      : 'requested',
    notes: sanitizePlainText(body.notes || '', 1000),
    ...(body.staffNotes && req.user && req.user.role !== 'Client / Property Owner'
      ? { staffNotes: sanitizePlainText(body.staffNotes, 1000) }
      : {}),
    createdAt: now,
    updatedAt: now
  };

  const conflictingAppointments = data.appointments.filter(
    a =>
      a.status !== 'cancelled' &&
      a.status !== 'no_show' &&
      a.status !== 'completed' &&
      a.scheduledDate === appt.scheduledDate &&
      a.scheduledTime === appt.scheduledTime &&
      ((appt.agentUserId && a.agentUserId === appt.agentUserId) || a.propertyId === appt.propertyId)
  );

  db.update(d => {
    d.appointments.unshift(appt);
    const matchingLead = body.leadId
      ? d.inquiries.find(l => l.id === body.leadId)
      : d.inquiries.find(
          l =>
            (appt.clientEmail && l.email.toLowerCase() === appt.clientEmail.toLowerCase()) ||
            (appt.clientUserId && l.clientUserId === appt.clientUserId)
        );
    if (matchingLead) {
      if (req.user && req.user.role !== 'Client / Property Owner') {
        matchingLead.status = 'viewing_scheduled';
        matchingLead.nextFollowUpDate = appt.scheduledDate;
      }
      appendLeadActivity(matchingLead, {
        type: appt.meetingType === 'video_tour' ? 'video_call' : 'viewing',
        summary: `${appt.status === 'confirmed' ? 'Confirmed' : 'Requested'} ${appt.meetingType.replace(/_/g, ' ')} for ${appt.propertyTitle} on ${appt.scheduledDate} at ${appt.scheduledTime}.`,
        conductedByUserId: req.user?.id || 'client',
        conductedByName: req.user?.name || appt.clientName,
        outcome: `Appointment ${appt.status}`,
        automated: true,
        timestamp: now
      });
      matchingLead.leadScore = computeLeadScore(matchingLead);
      matchingLead.updatedAt = now;
    }
    d.notifications.unshift({
      id: `inapp-${Date.now()}`,
      userId: appt.agentUserId,
      title: 'New Viewing Appointment Requested',
      message: `${appt.clientName} requested a viewing for ${appt.propertyTitle} on ${appt.scheduledDate} at ${appt.scheduledTime}.`,
      category: 'appointment',
      link: '/admin',
      isRead: false,
      createdAt: now
    });
  });

  res.status(201).json({
    success: true,
    message: 'Viewing appointment scheduled.',
    appointment: appt,
    conflictWarning: conflictingAppointments.length > 0
      ? `Schedule notice: ${conflictingAppointments.length} existing viewing(s) overlap at ${appt.scheduledDate} ${appt.scheduledTime}.`
      : undefined
  });
});

// Full appointment update & rescheduling (staff: full fields; client: cancel own or rate completed viewing)
router.patch('/appointments/:id', authenticateToken, (req: AuthenticatedRequest, res: Response): void => {
  const user = req.user!;
  const body = req.body || {};
  const isClientRole = user.role === 'Client / Property Owner';

  const existing = db.get().appointments.find(a => a.id === req.params.id);
  if (!existing) {
    res.status(404).json({ error: 'Appointment not found.' });
    return;
  }

  if (isClientRole) {
    const isOwner =
      existing.clientUserId === user.id ||
      existing.clientEmail.toLowerCase() === user.email.toLowerCase();
    if (!isOwner) {
      res.status(403).json({ error: 'You may only update your own viewing appointments.' });
      return;
    }

    let updated: ViewingAppointment | undefined;
    db.update(d => {
      const appt = d.appointments.find(a => a.id === req.params.id);
      if (!appt) return;
      if (body.status === 'cancelled' && appt.status !== 'completed') {
        appt.status = 'cancelled';
      }
      if (appt.status === 'completed' && (body.clientFeedback !== undefined || body.clientRating !== undefined)) {
        if (body.clientFeedback !== undefined) {
          appt.clientFeedback = sanitizePlainText(body.clientFeedback, 1000);
        }
        if (body.clientRating !== undefined) {
          const r = Number(body.clientRating);
          if (Number.isFinite(r)) appt.clientRating = Math.max(1, Math.min(5, Math.round(r)));
        }
      }
      appt.updatedAt = new Date().toISOString();
      updated = appt;
    });

    res.json({ success: true, appointment: updated });
    return;
  }

  // Staff RBAC check
  const hasCrmUpdate =
    user.role === 'Super Admin' ||
    user.role === 'Admin' ||
    user.role === 'Sales Agent' ||
    user.role === 'Manager';
  if (!hasCrmUpdate) {
    res.status(403).json({ error: 'Insufficient permissions to modify appointments.' });
    return;
  }

  let updated: ViewingAppointment | undefined;
  let dateOrTimeChanged = false;
  const previousSlot = `${existing.scheduledDate} ${existing.scheduledTime}`;

  db.update(d => {
    const appt = d.appointments.find(a => a.id === req.params.id);
    if (!appt) return;

    if (body.scheduledDate && body.scheduledDate !== appt.scheduledDate) {
      appt.scheduledDate = sanitizePlainText(String(body.scheduledDate), 20);
      dateOrTimeChanged = true;
    }
    if (body.scheduledTime && body.scheduledTime !== appt.scheduledTime) {
      appt.scheduledTime = sanitizePlainText(String(body.scheduledTime), 20);
      dateOrTimeChanged = true;
    }
    if (dateOrTimeChanged) {
      appt.rescheduledFrom = previousSlot;
      if (!body.status) {
        appt.status = 'rescheduled';
      }
    }
    if (body.status && VALID_APPT_STATUSES.has(body.status)) {
      appt.status = body.status;
    }
    if (body.meetingType && VALID_MEETING_TYPES.has(body.meetingType)) {
      appt.meetingType = body.meetingType;
    }
    if (body.meetingLink !== undefined) {
      appt.meetingLink = sanitizeSafeHttpUrl(body.meetingLink) || undefined;
    }
    if (body.durationMinutes !== undefined) {
      const dur = Number(body.durationMinutes);
      if (Number.isFinite(dur)) appt.durationMinutes = Math.max(15, Math.min(480, Math.round(dur)));
    }
    if (body.agentUserId !== undefined) {
      const staff = d.users.find(u => u.id === body.agentUserId);
      appt.agentUserId = staff?.id || undefined;
      appt.agentName = staff?.name || 'Unassigned';
    }
    if (body.notes !== undefined) {
      appt.notes = sanitizePlainText(body.notes, 1000);
    }
    if (body.staffNotes !== undefined) {
      appt.staffNotes = sanitizePlainText(body.staffNotes, 1000);
    }
    appt.updatedAt = new Date().toISOString();
    updated = appt;

    if (appt.clientUserId) {
      d.notifications.unshift({
        id: `inapp-${Date.now()}`,
        userId: appt.clientUserId,
        title: dateOrTimeChanged ? 'Viewing Appointment Rescheduled' : `Viewing Appointment ${appt.status}`,
        message: `Your viewing for ${appt.propertyTitle} is scheduled for ${appt.scheduledDate} at ${appt.scheduledTime} (${appt.status}).`,
        category: 'appointment',
        link: '/client?tab=appointments',
        isRead: false,
        createdAt: new Date().toISOString()
      });
    }

    const linkedLead = d.inquiries.find(
      l =>
        (appt.clientEmail && l.email.toLowerCase() === appt.clientEmail.toLowerCase()) ||
        (appt.clientUserId && l.clientUserId === appt.clientUserId)
    );
    if (linkedLead) {
      appendLeadActivity(linkedLead, {
        type: 'viewing',
        summary: dateOrTimeChanged
          ? `Rescheduled viewing for ${appt.propertyTitle} from ${previousSlot} to ${appt.scheduledDate} ${appt.scheduledTime}.`
          : `Updated viewing for ${appt.propertyTitle} (${appt.scheduledDate} ${appt.scheduledTime}) -> ${appt.status}.`,
        conductedByUserId: user.id,
        conductedByName: user.name,
        outcome: appt.status,
        automated: true
      });
      linkedLead.updatedAt = new Date().toISOString();
    }
  });

  db.logAudit(
    user.name,
    'UPDATE_VIEWING_APPOINTMENT',
    'crm',
    `Updated appointment ${req.params.id} (${updated?.status})`,
    user.id
  );

  res.json({ success: true, appointment: updated });
});

router.patch('/appointments/:id/status', authenticateToken, (req: AuthenticatedRequest, res: Response): void => {
  const user = req.user!;
  const { status } = req.body;
  if (!VALID_APPT_STATUSES.has(status)) {
    res.status(400).json({ error: 'Invalid appointment status.' });
    return;
  }

  const existing = db.get().appointments.find(a => a.id === req.params.id);
  if (!existing) {
    res.status(404).json({ error: 'Appointment not found' });
    return;
  }

  if (user.role === 'Client / Property Owner') {
    const isOwner =
      existing.clientUserId === user.id ||
      existing.clientEmail.toLowerCase() === user.email.toLowerCase();
    if (!isOwner || status !== 'cancelled') {
      res.status(403).json({ error: 'Clients may only cancel their own viewing appointments.' });
      return;
    }
  }

  let updated: ViewingAppointment | undefined;

  db.update(d => {
    const appt = d.appointments.find(a => a.id === req.params.id);
    if (!appt) return;
    appt.status = status;
    appt.updatedAt = new Date().toISOString();
    updated = appt;
    if (appt.clientUserId) {
      d.notifications.unshift({
        id: `inapp-${Date.now()}`,
        userId: appt.clientUserId,
        title: `Viewing Appointment ${status}`,
        message: `Your viewing for ${appt.propertyTitle} (${appt.scheduledDate} ${appt.scheduledTime}) is now ${status}.`,
        category: 'appointment',
        link: '/client?tab=appointments',
        isRead: false,
        createdAt: new Date().toISOString()
      });
    }
    const linkedLead = d.inquiries.find(
      l =>
        (appt.clientEmail && l.email.toLowerCase() === appt.clientEmail.toLowerCase()) ||
        (appt.clientUserId && l.clientUserId === appt.clientUserId)
    );
    if (linkedLead) {
      appendLeadActivity(linkedLead, {
        type: 'viewing',
        summary: `Viewing appointment for ${appt.propertyTitle} (${appt.scheduledDate} ${appt.scheduledTime}) marked as ${status.replace(/_/g, ' ')}.`,
        conductedByUserId: user.id,
        conductedByName: user.name,
        outcome: status,
        automated: true
      });
      linkedLead.updatedAt = new Date().toISOString();
    }
  });

  db.logAudit(user.name, 'UPDATE_APPOINTMENT_STATUS', 'crm', `Marked appointment ${req.params.id} as ${status}`, user.id);

  res.json({ success: true, appointment: updated });
});

router.post('/appointments/:id/remind', authenticateToken, requirePermission('crm', 'update'), (req: AuthenticatedRequest, res: Response): void => {
  const user = req.user!;
  let updated: ViewingAppointment | undefined;
  const now = new Date().toISOString();

  db.update(d => {
    const appt = d.appointments.find(a => a.id === req.params.id);
    if (!appt) return;
    appt.reminderSentAt = now;
    appt.updatedAt = now;
    updated = appt;

    const smtpReady = d.companySettings.emailSmtpConfigured;
    d.notificationLogs.unshift({
      id: `notif-${Date.now()}-rem`,
      recipient: appt.clientEmail || appt.clientName,
      channel: 'email',
      purpose: 'Private Viewing Reminder',
      status: smtpReady ? 'sent' : 'not_configured',
      message: `Reminder: Private viewing of ${appt.propertyTitle} on ${appt.scheduledDate} at ${appt.scheduledTime}.`,
      timestamp: now,
      errorMessage: smtpReady ? undefined : 'Email SMTP not configured; in-app reminder logged.'
    });

    if (appt.clientUserId) {
      d.notifications.unshift({
        id: `inapp-${Date.now()}-rem`,
        userId: appt.clientUserId,
        title: 'Upcoming Property Viewing Reminder',
        message: `Reminder for ${appt.propertyTitle} on ${appt.scheduledDate} at ${appt.scheduledTime}.`,
        category: 'appointment',
        link: '/client?tab=appointments',
        isRead: false,
        createdAt: now
      });
    }
  });

  if (!updated) {
    res.status(404).json({ error: 'Appointment not found.' });
    return;
  }

  db.logAudit(user.name, 'SEND_APPOINTMENT_REMINDER', 'crm', `Sent reminder for ${updated.propertyTitle}`, user.id);
  res.json({ success: true, appointment: updated, message: 'Viewing reminder dispatched.' });
});

// 5. ADMIN / AGENT: Update lead status, priority, budget, tags, score, or assignment
router.patch('/:id/status', authenticateToken, requirePermission('crm', 'update'), (req: AuthenticatedRequest, res: Response): void => {
  const { id } = req.params;
  const {
    status,
    assignedToUserId,
    notes,
    nextFollowUpDate,
    priority,
    estimatedBudget,
    estimatedCurrency,
    tags,
    leadScore,
    lostReason,
    source
  } = req.body;
  const user = req.user!;

  let updatedLead: InquiryLead | undefined;

  db.update(d => {
    const lead = d.inquiries.find(l => l.id === id);
    if (!lead) return;

    const prevStatus = lead.status;
    const prevPriority = lead.priority;
    const prevAssignee = lead.assignedToName;
    const prevAssigneeId = lead.assignedToUserId;
    const prevFollowUp = lead.nextFollowUpDate;
    const prevNotes = lead.notes;
    const prevBudget = lead.estimatedBudget;

    if (status && VALID_LEAD_STATUSES.has(status)) lead.status = status as LeadStatus;
    if (priority && VALID_LEAD_PRIORITIES.has(priority)) lead.priority = priority;
    if (notes !== undefined) lead.notes = sanitizePlainText(notes, 4000);
    if (nextFollowUpDate !== undefined) lead.nextFollowUpDate = nextFollowUpDate || undefined;
    if (lostReason !== undefined) lead.lostReason = sanitizePlainText(lostReason, 500);
    if (source !== undefined) lead.source = sanitizePlainText(source, 80);

    if (estimatedBudget !== undefined) {
      const b = Number(estimatedBudget);
      lead.estimatedBudget = Number.isFinite(b) && b > 0 ? b : undefined;
    }
    if (estimatedCurrency !== undefined) {
      lead.estimatedCurrency = sanitizePlainText(String(estimatedCurrency).toUpperCase(), 8) || 'USD';
    }
    if (tags !== undefined) {
      lead.tags = sanitizeTags(tags);
    }

    if (assignedToUserId !== undefined) {
      lead.assignedToUserId = assignedToUserId || undefined;
      const staff = d.users.find(u => u.id === assignedToUserId);
      lead.assignedToName = staff ? staff.name : 'Unassigned';
    }

    if (leadScore !== undefined) {
      const s = Number(leadScore);
      lead.leadScore = Number.isFinite(s) ? Math.max(5, Math.min(100, Math.round(s))) : computeLeadScore(lead);
    } else {
      lead.leadScore = computeLeadScore(lead);
    }

    const changeLogs: string[] = [];
    if (lead.status !== prevStatus) {
      changeLogs.push(`Pipeline stage moved from "${prevStatus.replace(/_/g, ' ')}" to "${lead.status.replace(/_/g, ' ')}"`);
    }
    if (lead.priority !== prevPriority) {
      changeLogs.push(`Priority changed from "${prevPriority || 'medium'}" to "${lead.priority}"`);
    }
    if (lead.assignedToUserId !== prevAssigneeId) {
      changeLogs.push(`Lead assigned from "${prevAssignee || 'Unassigned'}" to "${lead.assignedToName || 'Unassigned'}"`);
    }
    if (lead.nextFollowUpDate !== prevFollowUp && lead.nextFollowUpDate) {
      changeLogs.push(`Next follow-up scheduled for ${lead.nextFollowUpDate}`);
    }
    if (lead.estimatedBudget !== prevBudget && lead.estimatedBudget) {
      changeLogs.push(`Estimated budget updated to ${lead.estimatedCurrency || 'USD'} ${lead.estimatedBudget.toLocaleString()}`);
    }
    if (notes !== undefined && lead.notes !== prevNotes && lead.notes.trim()) {
      changeLogs.push(`Follow-up dossier notes updated: "${lead.notes.slice(0, 140)}${lead.notes.length > 140 ? '…' : ''}"`);
    }

    if (changeLogs.length > 0) {
      appendLeadActivity(lead, {
        type: lead.assignedToUserId !== prevAssigneeId && changeLogs.length === 1 ? 'assignment' : 'status_change',
        summary: changeLogs.join(' · '),
        conductedByUserId: user.id,
        conductedByName: user.name,
        outcome: lead.status === 'lost' && lead.lostReason ? `Reason: ${lead.lostReason}` : `Stage: ${lead.status.replace(/_/g, ' ')}`,
        automated: true
      });
    }

    lead.updatedAt = new Date().toISOString();
    updatedLead = lead;
  });

  if (!updatedLead) {
    res.status(404).json({ error: 'Lead not found' });
    return;
  }

  db.logAudit(user.name, 'UPDATE_LEAD_STATUS', 'crm', `Updated lead ${updatedLead.name} (${updatedLead.status})`, user.id);

  res.json({
    success: true,
    message: 'Lead updated successfully.',
    lead: updatedLead
  });
});

// 6. ADMIN / AGENT: Record an interaction
router.post('/:id/interactions', authenticateToken, requirePermission('crm', 'update'), (req: AuthenticatedRequest, res: Response): void => {
  const { id } = req.params;
  const { type, summary, outcome, nextFollowUpDate } = req.body;
  const user = req.user!;

  if (!summary || !type) {
    res.status(400).json({ error: 'Interaction type and summary are required.' });
    return;
  }

  const safeType = VALID_INTERACTION_TYPES.has(type) ? type : 'note';
  const now = new Date().toISOString();

  const interaction: LeadInteraction = {
    id: `int-${Date.now()}`,
    type: safeType as LeadInteraction['type'],
    summary: sanitizePlainText(summary, 2000),
    conductedByUserId: user.id,
    conductedByName: user.name,
    timestamp: now,
    outcome: outcome ? sanitizePlainText(outcome, 500) : undefined
  };

  let updatedLead: InquiryLead | undefined;

  db.update(d => {
    const lead = d.inquiries.find(l => l.id === id);
    if (!lead) return;

    lead.interactions.unshift(interaction);
    lead.lastContactedAt = now;
    if (nextFollowUpDate !== undefined && nextFollowUpDate) {
      lead.nextFollowUpDate = sanitizePlainText(String(nextFollowUpDate), 20);
    }
    if (lead.status === 'new') {
      lead.status = 'contacted';
    }
    lead.leadScore = computeLeadScore(lead);
    lead.updatedAt = now;
    updatedLead = lead;
  });

  if (!updatedLead) {
    res.status(404).json({ error: 'Lead not found' });
    return;
  }

  db.logAudit(user.name, 'RECORD_CRM_INTERACTION', 'crm', `Recorded ${safeType} with lead ${updatedLead.name}`, user.id);

  res.json({
    success: true,
    message: 'Interaction recorded successfully.',
    lead: updatedLead
  });
});

// 6b. ADMIN / AGENT: Lead Follow-Up Tasks Checklist
router.post('/:id/tasks', authenticateToken, requirePermission('crm', 'update'), (req: AuthenticatedRequest, res: Response): void => {
  const { id } = req.params;
  const { title, dueDate, assignedToName } = req.body || {};
  const user = req.user!;

  if (!title || !String(title).trim()) {
    res.status(400).json({ error: 'Task title is required.' });
    return;
  }

  const task: LeadTask = {
    id: `task-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    title: sanitizePlainText(title, 200),
    dueDate: dueDate ? sanitizePlainText(String(dueDate), 20) : undefined,
    completed: false,
    assignedToName: assignedToName ? sanitizePlainText(assignedToName, 100) : user.name,
    createdAt: new Date().toISOString()
  };

  let updatedLead: InquiryLead | undefined;
  db.update(d => {
    const lead = d.inquiries.find(l => l.id === id);
    if (!lead) return;
    if (!Array.isArray(lead.tasks)) lead.tasks = [];
    lead.tasks.unshift(task);
    appendLeadActivity(lead, {
      type: 'task',
      summary: `Created follow-up task: "${task.title}"${task.dueDate ? ` (due ${task.dueDate})` : ''}.`,
      conductedByUserId: user.id,
      conductedByName: user.name,
      outcome: `Assigned to ${task.assignedToName || user.name}`,
      automated: true
    });
    lead.updatedAt = new Date().toISOString();
    updatedLead = lead;
  });

  if (!updatedLead) {
    res.status(404).json({ error: 'Lead not found.' });
    return;
  }

  res.status(201).json({ success: true, lead: updatedLead, task });
});

router.patch('/:id/tasks/:taskId', authenticateToken, requirePermission('crm', 'update'), (req: AuthenticatedRequest, res: Response): void => {
  const { id, taskId } = req.params;
  const { completed, title, dueDate } = req.body || {};
  const user = req.user!;

  let updatedLead: InquiryLead | undefined;
  let foundTask = false;
  db.update(d => {
    const lead = d.inquiries.find(l => l.id === id);
    if (!lead || !Array.isArray(lead.tasks)) return;
    const task = lead.tasks.find(t => t.id === taskId);
    if (!task) return;
    foundTask = true;
    const wasCompleted = task.completed;
    if (typeof completed === 'boolean') task.completed = completed;
    if (title !== undefined) task.title = sanitizePlainText(title, 200);
    if (dueDate !== undefined) task.dueDate = dueDate ? sanitizePlainText(String(dueDate), 20) : undefined;
    if (typeof completed === 'boolean' && completed !== wasCompleted) {
      appendLeadActivity(lead, {
        type: 'task',
        summary: `${completed ? 'Completed' : 'Reopened'} task: "${task.title}".`,
        conductedByUserId: user.id,
        conductedByName: user.name,
        outcome: completed ? 'Completed' : 'Open',
        automated: true
      });
    }
    lead.updatedAt = new Date().toISOString();
    updatedLead = lead;
  });

  if (!updatedLead || !foundTask) {
    res.status(404).json({ error: 'Lead task not found.' });
    return;
  }

  res.json({ success: true, lead: updatedLead });
});

router.delete('/:id/tasks/:taskId', authenticateToken, requirePermission('crm', 'update'), (req: AuthenticatedRequest, res: Response): void => {
  const { id, taskId } = req.params;

  let updatedLead: InquiryLead | undefined;
  db.update(d => {
    const lead = d.inquiries.find(l => l.id === id);
    if (!lead || !Array.isArray(lead.tasks)) return;
    lead.tasks = lead.tasks.filter(t => t.id !== taskId);
    lead.updatedAt = new Date().toISOString();
    updatedLead = lead;
  });

  if (!updatedLead) {
    res.status(404).json({ error: 'Lead not found.' });
    return;
  }

  res.json({ success: true, lead: updatedLead });
});

// 6c. ADMIN / AGENT: Convert lead to Won Deal
router.post('/:id/convert-deal', authenticateToken, requirePermission('crm', 'update'), (req: AuthenticatedRequest, res: Response): void => {
  const user = req.user!;
  const { id } = req.params;
  const { transactionValue, commissionPercentage, notes } = req.body || {};

  let updatedLead: InquiryLead | undefined;
  let createdDeal: FinanceDeal | undefined;

  db.update(d => {
    const lead = d.inquiries.find(l => l.id === id);
    if (!lead) return;

    const prop = lead.propertyId ? d.properties.find(p => p.id === lead.propertyId) : undefined;
    const rawVal = Number(transactionValue ?? lead.estimatedBudget ?? prop?.originalPrice ?? prop?.price ?? 0);
    const val = Number.isFinite(rawVal) && rawVal > 0 ? rawVal : 0;
    const commPct = Number.isFinite(Number(commissionPercentage)) ? Math.max(0, Math.min(30, Number(commissionPercentage))) : 2.5;
    const companyRevenue = Number(((val * commPct) / 100).toFixed(2));
    const today = new Date().toISOString().slice(0, 10);

    createdDeal = {
      id: `deal-${Date.now()}`,
      propertyId: prop?.id || lead.propertyId || 'general',
      propertyTitle: prop?.title || lead.propertyTitle || 'Private Advisory Mandate',
      dealType: prop?.transactionType || 'sale',
      clientName: lead.name,
      agentUserId: lead.assignedToUserId || user.id,
      agentName: lead.assignedToName || user.name,
      currency: lead.estimatedCurrency || prop?.originalCurrency || prop?.currency || 'USD',
      transactionValue: val,
      commissionPercentage: commPct,
      companyRevenue,
      agentCommissionRate: 50,
      agentCommissionAmount: Number((companyRevenue * 0.5).toFixed(2)),
      paidAmount: 0,
      outstandingAmount: companyRevenue,
      paymentStatus: 'unpaid',
      payments: [],
      recordedDate: today,
      month: today.slice(0, 7),
      status: 'in_progress',
      notes: sanitizePlainText(notes || `Converted from CRM Lead (${lead.id})`, 1000)
    };

    d.financeDeals.unshift(createdDeal);
    lead.status = 'won';
    lead.convertedDealId = createdDeal.id;
    lead.leadScore = 100;
    lead.updatedAt = new Date().toISOString();
    lead.interactions.unshift({
      id: `int-${Date.now()}`,
      type: 'note',
      summary: `Lead converted to Finance Deal ${createdDeal.id} (${createdDeal.currency} ${val.toLocaleString()}).`,
      conductedByUserId: user.id,
      conductedByName: user.name,
      timestamp: new Date().toISOString(),
      outcome: 'Won / Converted'
    });
    updatedLead = lead;
  });

  if (!updatedLead || !createdDeal) {
    res.status(404).json({ error: 'Lead not found.' });
    return;
  }

  db.logAudit(user.name, 'CONVERT_LEAD_TO_DEAL', 'crm', `Converted ${updatedLead.name} to Finance Deal ${createdDeal.id}`, user.id);

  res.status(201).json({
    success: true,
    message: 'Lead converted to finance deal and marked as Won.',
    lead: updatedLead,
    deal: createdDeal
  });
});

// 7. ADMIN: Delete a lead
router.delete('/:id', authenticateToken, requirePermission('crm', 'delete'), (req: AuthenticatedRequest, res: Response): void => {
  const user = req.user!;
  const { id } = req.params;
  let removed: InquiryLead | undefined;

  db.update(d => {
    removed = d.inquiries.find(l => l.id === id);
    if (!removed) return;
    d.inquiries = d.inquiries.filter(l => l.id !== id);
  });

  if (!removed) {
    res.status(404).json({ error: 'Lead not found.' });
    return;
  }

  db.logAudit(user.name, 'DELETE_CRM_LEAD', 'crm', `Deleted lead ${removed.name}`, user.id);
  res.json({ success: true, message: 'Lead removed.' });
});

export default router;
