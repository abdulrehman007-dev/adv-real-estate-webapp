import { Router, Request, Response } from 'express';
import { db } from '../db.ts';
import {
  authenticateToken,
  optionalAuth,
  requirePermission,
  sanitizePlainText,
  AuthenticatedRequest
} from '../auth.ts';
import { sendSmtpEmail, isSmtpConfigured } from '../lib/mailer.ts';
import type { Tradesperson, ServiceJob } from '../../src/types/index.ts';

const router = Router();

const CATEGORY_LABELS: Record<string, string> = {
  general_building: 'Luxury Construction & Extensions',
  electrical: 'Smart Home & Electrical Engineering',
  plumbing: 'Plumbing & Hydraulic Infrastructure',
  painting: 'Architectural Coatings & Fine Finishes',
  landscaping: 'Botanical & Estate Grounds Architecture',
  carpentry: 'Bespoke Millwork & Fine Cabinetry',
  cleaning: 'White-Glove Estate & Turnkey Management',
  roofing: 'Roofing & Structural Weatherproofing',
  hvac: 'Climate & HVAC Engineering'
};

function formatCategoryLabel(category: string): string {
  return CATEGORY_LABELS[category] || category.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
}

function escapeHtml(value: string): string {
  return String(value || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

// 1. PUBLIC: Get verified tradespeople and service categories
router.get('/public', (_req: Request, res: Response): void => {
  const data = db.get();
  const tradersEnabled = data.companySettings?.tradersEnabled !== false;
  if (!tradersEnabled) {
    res.json({
      tradersEnabled: false,
      tradespersons: [],
      categories: []
    });
    return;
  }

  // Only approved tradespeople visible publicly
  const approvedTrades = data.tradespersons
    .filter(t => t.status === 'approved')
    .map(({ licenseNumber: _, insuranceDocUrl: __, ...safeTrade }) => safeTrade);

  res.json({
    tradersEnabled: true,
    tradespersons: approvedTrades,
    categories: [
      { id: 'general_building', title: 'Luxury Construction & Extensions', description: 'Master builders for architectural renovations, structural additions, and heritage restorations.' },
      { id: 'electrical', title: 'Smart Home & Electrical Engineering', description: 'Crestron, C-Bus, intelligent illumination, and backup solar microgrids.' },
      { id: 'plumbing', title: 'Plumbing & Hydraulic Infrastructure', description: 'Underfloor radiant heating, infinity pool hydraulics, and filtration systems.' },
      { id: 'painting', title: 'Architectural Coatings & Fine Finishes', description: 'Venetian plaster, acoustic rendering, and high-durability exterior paints.' },
      { id: 'landscaping', title: 'Botanical & Estate Grounds Architecture', description: 'Formal gardens, automated irrigation, stonework, and outdoor living loggias.' },
      { id: 'carpentry', title: 'Bespoke Millwork & Fine Cabinetry', description: 'Custom dressing rooms, wine cellars, and architectural wood paneling.' },
      { id: 'cleaning', title: 'White-Glove Estate & Turnkey Management', description: 'Pre-handover presentation, marble restoration, and periodic estate care.' }
    ]
  });
});

// 2. PUBLIC / CLIENT: Request a quote / submit a service job request
router.post('/jobs/request', optionalAuth, async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  if (db.get().companySettings?.tradersEnabled === false) {
    res.status(403).json({ error: 'Trades & property services quote requests are currently disabled by site administration.' });
    return;
  }
  const rawTitle = sanitizePlainText(req.body?.title, 200);
  const rawCategory = sanitizePlainText(req.body?.category, 60);
  const rawDescription = sanitizePlainText(req.body?.description, 3000);
  const rawAddress = sanitizePlainText(req.body?.propertyAddress, 250);
  const rawClientName = sanitizePlainText(req.body?.clientName, 120);
  const rawClientEmail = sanitizePlainText(req.body?.clientEmail, 160).toLowerCase();
  const rawClientPhone = sanitizePlainText(req.body?.clientPhone, 50);
  const rawUrgency = sanitizePlainText(req.body?.urgency, 30);
  const budgetNum = req.body?.budgetEstimate ? Number(req.body.budgetEstimate) : undefined;

  if (!rawTitle || !rawCategory || !rawDescription || !rawClientName || !rawClientEmail) {
    res.status(400).json({ error: 'Title, category, description, client name, and email are required.' });
    return;
  }

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(rawClientEmail)) {
    res.status(400).json({ error: 'Please provide a valid email address.' });
    return;
  }

  const allowedUrgencies = new Set(['routine', 'standard', 'urgent', 'emergency']);
  const urgency = (allowedUrgencies.has(rawUrgency) ? rawUrgency : 'standard') as ServiceJob['urgency'];

  const newId = `job-${Date.now()}`;
  const refNumber = `JOB-${new Date().getFullYear()}-${Math.floor(100 + Math.random() * 900)}`;

  const job: ServiceJob = {
    id: newId,
    refNumber,
    title: rawTitle,
    category: rawCategory,
    description: rawDescription,
    propertyAddress: rawAddress || 'Location on file',
    budgetEstimate: budgetNum && Number.isFinite(budgetNum) && budgetNum > 0 ? budgetNum : undefined,
    urgency,
    status: 'open',
    clientName: rawClientName,
    clientEmail: rawClientEmail,
    clientPhone: rawClientPhone,
    quotes: [],
    documents: [],
    messages: [],
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  };

  const categoryLabel = formatCategoryLabel(job.category);
  const matchedUserId = (() => {
    if (req.user?.id && req.user.email.toLowerCase() === rawClientEmail) {
      return req.user.id;
    }
    const u = db.get().users.find(usr => usr.email.toLowerCase() === rawClientEmail);
    return u?.id || req.user?.id;
  })();

  db.update(d => {
    d.serviceJobs.unshift(job);

    const now = new Date().toISOString();

    // Staff broadcast notification (visible to Admins, Managers, and Coordinators)
    d.notifications.unshift({
      id: `notif-srv-staff-${Date.now()}`,
      title: `New Trade Quote Request (${job.refNumber})`,
      message: `${job.clientName} requested a ${job.urgency} quote for ${categoryLabel}: "${job.title}".`,
      category: 'system',
      isRead: false,
      link: '/admin?tab=services',
      createdAt: now
    });

    // Direct client receipt notification if user account exists or session is active
    if (matchedUserId) {
      d.notifications.unshift({
        id: `notif-srv-client-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        userId: matchedUserId,
        title: `Trade Quote Request Logged (${job.refNumber})`,
        message: `Your request "${job.title}" (${categoryLabel}) has been received and queued for contractor quotes.`,
        category: 'system',
        isRead: false,
        link: '/services',
        createdAt: now
      });
    }

    // Notify approved contractors in this specialty who have user accounts
    d.tradespersons
      .filter(tp => tp.status === 'approved' && tp.tradeCategory === job.category && tp.userId)
      .forEach(tp => {
        d.notifications.unshift({
          id: `notif-srv-tp-${Date.now()}-${tp.id}`,
          userId: tp.userId,
          title: `New ${categoryLabel} Opportunity (${job.refNumber})`,
          message: `${job.title} at ${job.propertyAddress} (${job.urgency.toUpperCase()} priority). Submit a quote in your Tradesperson Portal.`,
          category: 'system',
          isRead: false,
          link: '/tradesperson',
          createdAt: now
        });
      });
  });

  db.logAudit(
    rawClientName,
    'SERVICE_JOB_REQUESTED',
    'services',
    `Submitted service job request ${job.refNumber}: ${job.title}`,
    matchedUserId
  );

  const companyName = db.get().companySettings?.companyName || 'Global Real Estate Advisory';
  const budgetText = job.budgetEstimate ? `$${job.budgetEstimate.toLocaleString()} USD` : 'Upon Contractor Assessment';

  const emailResult = await sendSmtpEmail({
    to: job.clientEmail,
    subject: `${companyName}: Trade Quote Request Confirmed (${job.refNumber})`,
    purpose: 'trade_quote_confirmation',
    text: [
      `Dear ${job.clientName},`,
      '',
      `Thank you for submitting your trade quote request with ${companyName}.`,
      '',
      `Reference Number: ${job.refNumber}`,
      `Project Title: ${job.title}`,
      `Trade Discipline: ${categoryLabel}`,
      `Urgency: ${job.urgency.toUpperCase()}`,
      `Property Location: ${job.propertyAddress}`,
      `Estimated Budget: ${budgetText}`,
      `Current Status: Open — Awaiting Coordinator Review & Verified Contractor Quotes`,
      '',
      `Scope Summary:`,
      job.description,
      '',
      `You can track status updates and incoming contractor quotes anytime on our Services page using reference ${job.refNumber} and your email ${job.clientEmail}.`
    ].join('\n'),
    html: `
      <div style="font-family: Georgia, serif; max-width: 600px; margin: 0 auto; color: #1c1917; border: 1px solid #e7e5e4; border-radius: 12px; overflow: hidden;">
        <div style="background: #1c1917; color: #fbbf24; padding: 20px 24px;">
          <p style="margin: 0; font-size: 11px; letter-spacing: 0.14em; text-transform: uppercase;">${escapeHtml(companyName)}</p>
          <h2 style="margin: 6px 0 0; font-size: 20px; color: #ffffff;">Trade Quote Request Confirmed</h2>
        </div>
        <div style="padding: 24px; font-family: system-ui, sans-serif; font-size: 14px; line-height: 1.6;">
          <p>Dear ${escapeHtml(job.clientName)},</p>
          <p>Your service quote request has been logged with our trade coordination desk and routed to verified licensed contractors.</p>
          <div style="background: #fafaf9; border: 1px solid #e7e5e4; border-radius: 8px; padding: 16px; margin: 16px 0;">
            <p style="margin: 4px 0;"><strong>Reference Number:</strong> ${escapeHtml(job.refNumber)}</p>
            <p style="margin: 4px 0;"><strong>Project:</strong> ${escapeHtml(job.title)}</p>
            <p style="margin: 4px 0;"><strong>Discipline:</strong> ${escapeHtml(categoryLabel)}</p>
            <p style="margin: 4px 0;"><strong>Urgency:</strong> ${escapeHtml(job.urgency.toUpperCase())}</p>
            <p style="margin: 4px 0;"><strong>Location:</strong> ${escapeHtml(job.propertyAddress)}</p>
            <p style="margin: 4px 0;"><strong>Estimated Budget:</strong> ${escapeHtml(budgetText)}</p>
          </div>
          <p style="font-size: 13px; color: #57534e;">Track contractor assignments and quotes anytime on the Services page using reference <strong>${escapeHtml(job.refNumber)}</strong>.</p>
        </div>
      </div>
    `
  });

  res.status(201).json({
    success: true,
    message: `Quote request ${job.refNumber} has been logged. Our trade coordinator and verified contractors have been notified.`,
    job,
    emailNotification: {
      status: emailResult.status,
      configured: isSmtpConfigured(),
      errorMessage: emailResult.errorMessage
    }
  });
});

// 2b. AUTHENTICATED CLIENT: View my own submitted trade quote requests
router.get('/jobs/my', authenticateToken, (req: AuthenticatedRequest, res: Response): void => {
  const userEmail = req.user!.email.toLowerCase();
  const data = db.get();
  const myJobs = data.serviceJobs.filter(j => j.clientEmail.toLowerCase() === userEmail);
  res.json({ jobs: myJobs });
});

// 2c. PUBLIC: Track submitted trade quote request(s) by Ref # + matching Email
router.post('/jobs/track', (req: Request, res: Response): void => {
  const data = db.get();
  const lookups: Array<{ refNumber: string; email: string }> = Array.isArray(req.body?.lookups)
    ? req.body.lookups
    : req.body?.refNumber && req.body?.email
      ? [{ refNumber: req.body.refNumber, email: req.body.email }]
      : [];

  if (lookups.length === 0) {
    res.status(400).json({ error: 'Please provide both Reference Number and Email Address.' });
    return;
  }

  const matchedJobs: ServiceJob[] = [];
  const seen = new Set<string>();

  for (const item of lookups.slice(0, 20)) {
    const ref = sanitizePlainText(item?.refNumber, 40).toUpperCase();
    const email = sanitizePlainText(item?.email, 160).toLowerCase();
    if (!ref || !email) continue;
    const found = data.serviceJobs.find(
      j => j.refNumber.toUpperCase() === ref && j.clientEmail.toLowerCase() === email
    );
    if (found && !seen.has(found.id)) {
      seen.add(found.id);
      matchedJobs.push(found);
    }
  }

  res.json({
    jobs: matchedJobs,
    job: matchedJobs[0] || null
  });
});

// 3. TRADESPERSON / STAFF: List job opportunities
router.get('/jobs', authenticateToken, (req: AuthenticatedRequest, res: Response): void => {
  const user = req.user!;
  const data = db.get();

  // If user is a tradesperson, verify they are APPROVED before granting job access
  if (user.role === 'Tradesperson') {
    const tp = data.tradespersons.find(t => t.userId === user.id || t.email.toLowerCase() === user.email.toLowerCase());
    if (!tp || tp.status !== 'approved') {
      res.status(403).json({
        error: 'Access pending approval: Only verified and approved tradespeople can access job opportunities and submit quotes.'
      });
      return;
    }
  }

  // Return jobs
  res.json({
    jobs: data.serviceJobs
  });
});

// 4. TRADESPERSON: Submit quote on a job
router.post('/jobs/:id/quote', authenticateToken, async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  const { id } = req.params;
  const user = req.user!;
  const { amount, notes } = req.body;
  const data = db.get();

  const tp = data.tradespersons.find(t => t.userId === user.id || t.email.toLowerCase() === user.email.toLowerCase());
  if (!tp || tp.status !== 'approved') {
    res.status(403).json({ error: 'Only approved contractors can submit quotes.' });
    return;
  }

  if (!amount) {
    res.status(400).json({ error: 'Quote amount is required.' });
    return;
  }

  const quote = {
    id: `quote-${Date.now()}`,
    tradespersonId: tp.id,
    tradespersonName: tp.businessName,
    amount: Number(amount),
    notes: notes ? sanitizePlainText(notes, 1500) : '',
    submittedAt: new Date().toISOString()
  };

  let updatedJob: ServiceJob | undefined;

  db.update(d => {
    const j = d.serviceJobs.find(job => job.id === id);
    if (!j) return;
    j.quotes.push(quote);
    j.updatedAt = new Date().toISOString();
    updatedJob = j;

    const clientUser = d.users.find(u => u.email.toLowerCase() === j.clientEmail.toLowerCase());
    if (clientUser) {
      d.notifications.unshift({
        id: `notif-srv-q-${Date.now()}`,
        userId: clientUser.id,
        title: `New Contractor Quote Received (${j.refNumber})`,
        message: `${tp.businessName} submitted a quote of $${quote.amount.toLocaleString()} for "${j.title}".`,
        category: 'system',
        isRead: false,
        link: '/services',
        createdAt: new Date().toISOString()
      });
    }
  });

  if (!updatedJob) {
    res.status(404).json({ error: 'Job not found' });
    return;
  }

  await sendSmtpEmail({
    to: updatedJob.clientEmail,
    subject: `New Contractor Quote Received for ${updatedJob.refNumber}`,
    purpose: 'trade_quote_received',
    text: `Dear ${updatedJob.clientName},\n\n${tp.businessName} has submitted a quote of $${quote.amount.toLocaleString()} USD for your request "${updatedJob.title}" (${updatedJob.refNumber}).\n\nContractor Notes: ${quote.notes || 'None provided.'}`,
    html: `<div style="font-family:system-ui,sans-serif;max-width:560px;margin:0 auto;padding:20px;border:1px solid #e7e5e4;border-radius:10px;"><h3 style="margin-top:0;">New Contractor Quote (${escapeHtml(updatedJob.refNumber)})</h3><p>Dear ${escapeHtml(updatedJob.clientName)},</p><p><strong>${escapeHtml(tp.businessName)}</strong> submitted a quote of <strong>$${quote.amount.toLocaleString()} USD</strong> for <em>${escapeHtml(updatedJob.title)}</em>.</p>${quote.notes ? `<p><strong>Notes:</strong> ${escapeHtml(quote.notes)}</p>` : ''}</div>`
  });

  res.json({
    success: true,
    message: 'Quote submitted successfully for review.',
    job: updatedJob
  });
});

// 5. CLIENT / STAFF / TRADESPERSON: Post message on job thread
router.post('/jobs/:id/messages', authenticateToken, (req: AuthenticatedRequest, res: Response): void => {
  const { id } = req.params;
  const user = req.user!;
  const { message } = req.body;

  if (!message || !message.trim()) {
    res.status(400).json({ error: 'Message cannot be empty.' });
    return;
  }

  const msg = {
    id: `msg-${Date.now()}`,
    senderId: user.id,
    senderName: user.name,
    role: user.role,
    message: sanitizePlainText(message, 2000),
    timestamp: new Date().toISOString()
  };

  let updatedJob: ServiceJob | undefined;

  db.update(d => {
    const j = d.serviceJobs.find(job => job.id === id);
    if (!j) return;
    j.messages.push(msg);
    j.updatedAt = new Date().toISOString();
    updatedJob = j;
  });

  if (!updatedJob) {
    res.status(404).json({ error: 'Job not found' });
    return;
  }

  res.json({
    success: true,
    message: 'Message posted.',
    job: updatedJob
  });
});

// 6. STAFF: Admin manage tradespeople (verify / approve / reject)
router.get('/admin/tradespersons', authenticateToken, requirePermission('services', 'read'), (_req: AuthenticatedRequest, res: Response): void => {
  res.json({
    tradespersons: db.get().tradespersons
  });
});

router.patch('/admin/tradespersons/:id/status', authenticateToken, requirePermission('services', 'update'), (req: AuthenticatedRequest, res: Response): void => {
  const { id } = req.params;
  const { status, approvalNotes } = req.body;
  const user = req.user!;

  const allowedStatuses = new Set(['pending', 'approved', 'rejected', 'suspended']);
  if (!allowedStatuses.has(status)) {
    res.status(400).json({ error: 'Invalid tradesperson status.' });
    return;
  }

  let updatedTp: Tradesperson | undefined;

  db.update(d => {
    const tp = d.tradespersons.find(t => t.id === id);
    if (!tp) return;

    tp.status = status;
    if (approvalNotes !== undefined) tp.approvalNotes = sanitizePlainText(approvalNotes, 500);
    updatedTp = tp;

    if (tp.userId) {
      d.notifications.unshift({
        id: `notif-tp-stat-${Date.now()}`,
        userId: tp.userId,
        title: `Contractor Account ${status === 'approved' ? 'Enabled' : status === 'suspended' ? 'Disabled' : status.toUpperCase()}`,
        message:
          status === 'approved'
            ? `Your contractor profile "${tp.businessName}" is active and visible for property service mandates.`
            : `Your contractor profile "${tp.businessName}" status has been updated to '${status}'.`,
        category: 'account',
        isRead: false,
        link: '/tradesperson',
        createdAt: new Date().toISOString()
      });
    }
  });

  if (!updatedTp) {
    res.status(404).json({ error: 'Tradesperson record not found' });
    return;
  }

  db.logAudit(user.name, 'UPDATE_TRADESPERSON_STATUS', 'services', `Updated contractor ${updatedTp.businessName} status to '${status}'`, user.id);

  res.json({
    success: true,
    message: `Tradesperson status updated to '${status}'.`,
    tradesperson: updatedTp
  });
});

// 7. STAFF: Assign job to tradesperson
router.patch('/admin/jobs/:id/assign', authenticateToken, requirePermission('services', 'assign'), async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  const { id } = req.params;
  const { tradespersonId, status } = req.body;
  const user = req.user!;

  const data = db.get();
  const tp = data.tradespersons.find(t => t.id === tradespersonId);

  let updatedJob: ServiceJob | undefined;

  db.update(d => {
    const j = d.serviceJobs.find(job => job.id === id);
    if (!j) return;

    if (tp) {
      j.assignedTradespersonId = tp.id;
      j.assignedTradespersonName = tp.businessName;
    }
    if (status) j.status = status;
    j.updatedAt = new Date().toISOString();
    updatedJob = j;

    const clientUser = d.users.find(u => u.email.toLowerCase() === j.clientEmail.toLowerCase());
    if (clientUser && tp) {
      d.notifications.unshift({
        id: `notif-srv-asg-${Date.now()}`,
        userId: clientUser.id,
        title: `Contractor Assigned to ${j.refNumber}`,
        message: `${tp.businessName} has been assigned to your service request "${j.title}".`,
        category: 'system',
        isRead: false,
        link: '/services',
        createdAt: new Date().toISOString()
      });
    }
    if (tp?.userId) {
      d.notifications.unshift({
        id: `notif-srv-tpa-${Date.now()}`,
        userId: tp.userId,
        title: `Mandate Assigned: ${j.refNumber}`,
        message: `You have been assigned to "${j.title}" at ${j.propertyAddress}.`,
        category: 'system',
        isRead: false,
        link: '/tradesperson',
        createdAt: new Date().toISOString()
      });
    }
  });

  if (!updatedJob) {
    res.status(404).json({ error: 'Job not found' });
    return;
  }

  db.logAudit(user.name, 'ASSIGN_SERVICE_JOB', 'services', `Assigned job ${updatedJob.refNumber} to ${tp?.businessName || 'tradesperson'}`, user.id);

  if (tp) {
    await sendSmtpEmail({
      to: updatedJob.clientEmail,
      subject: `Contractor Assigned to Your Request (${updatedJob.refNumber})`,
      purpose: 'trade_job_assigned',
      text: `Dear ${updatedJob.clientName},\n\nVerified contractor ${tp.businessName} (${tp.contactName}) has been assigned to your service request "${updatedJob.title}" (${updatedJob.refNumber}). Current status: ${updatedJob.status}.`,
      html: `<div style="font-family:system-ui,sans-serif;max-width:560px;margin:0 auto;padding:20px;border:1px solid #e7e5e4;border-radius:10px;"><h3 style="margin-top:0;">Contractor Assigned (${escapeHtml(updatedJob.refNumber)})</h3><p>Dear ${escapeHtml(updatedJob.clientName)},</p><p><strong>${escapeHtml(tp.businessName)}</strong> (${escapeHtml(tp.contactName)}) has been assigned to <em>${escapeHtml(updatedJob.title)}</em>.</p></div>`
    });
  }

  res.json({
    success: true,
    message: 'Job assigned successfully.',
    job: updatedJob
  });
});

export default router;
