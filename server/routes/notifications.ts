import { Router, Request, Response } from 'express';
import { db } from '../db.ts';
import { authenticateToken, requirePermission, AuthenticatedRequest } from '../auth.ts';
import type { InAppNotification, NotificationTemplate } from '../../src/types/index.ts';

const router = Router();

// 1. AUTHENTICATED: Get user's in-app notifications (plus staff broadcasts if staff)
router.get('/', authenticateToken, (req: AuthenticatedRequest, res: Response): void => {
  const user = req.user!;
  const isStaff = ['Super Admin', 'Admin', 'Sales Agent', 'Manager', 'Web Developer', 'Marketer', 'Employee'].includes(user.role);
  const data = db.get();

  const items = data.notifications.filter(n => {
    if (n.userId) return n.userId === user.id;
    if (n.targetRole) return n.targetRole === user.role;
    return isStaff;
  });

  res.json({
    notifications: items.slice(0, 50),
    unreadCount: items.filter(n => !n.isRead).length
  });
});

// 2. AUTHENTICATED: Mark single notification read
router.patch('/:id/read', authenticateToken, (req: AuthenticatedRequest, res: Response): void => {
  const { id } = req.params;
  db.update(d => {
    const target = d.notifications.find(n => n.id === id);
    if (target) target.isRead = true;
  });
  res.json({ success: true });
});

// 3. AUTHENTICATED: Mark all visible notifications read
router.post('/read-all', authenticateToken, (req: AuthenticatedRequest, res: Response): void => {
  const user = req.user!;
  const isStaff = ['Super Admin', 'Admin', 'Sales Agent', 'Manager', 'Web Developer', 'Marketer', 'Employee'].includes(user.role);

  db.update(d => {
    d.notifications.forEach(n => {
      if ((n.userId && n.userId === user.id) || (n.targetRole && n.targetRole === user.role) || (!n.userId && !n.targetRole && isStaff)) {
        n.isRead = true;
      }
    });
  });

  res.json({ success: true });
});

// 4. ADMIN: Get email/whatsapp dispatch logs & templates
router.get('/admin/templates', authenticateToken, requirePermission('notifications', 'read'), (_req: AuthenticatedRequest, res: Response): void => {
  const data = db.get();
  res.json({
    templates: data.notificationTemplates,
    logs: data.notificationLogs.slice(0, 100)
  });
});

// 5. ADMIN: Update notification template
router.put('/admin/templates/:id', authenticateToken, requirePermission('notifications', 'update'), (req: AuthenticatedRequest, res: Response): void => {
  const { id } = req.params;
  let updated: NotificationTemplate | undefined;

  db.update(d => {
    const tpl = d.notificationTemplates.find(t => t.id === id);
    if (!tpl) return;
    if (req.body.subject !== undefined) tpl.subject = String(req.body.subject);
    if (req.body.emailBody !== undefined) tpl.emailBody = String(req.body.emailBody);
    if (req.body.whatsappBody !== undefined) tpl.whatsappBody = String(req.body.whatsappBody);
    if (req.body.enabled !== undefined) tpl.enabled = !!req.body.enabled;
    tpl.updatedAt = new Date().toISOString();
    updated = tpl;
  });

  if (!updated) {
    res.status(404).json({ error: 'Template not found' });
    return;
  }

  db.logAudit(req.user!.name, 'UPDATE_NOTIFICATION_TEMPLATE', 'notifications', `Updated template ${updated.name}`, req.user!.id);
  res.json({ success: true, template: updated });
});

// 6. PUBLIC: Get all translations dictionaries
router.get('/translations/public', (_req: Request, res: Response): void => {
  res.json({ translations: db.get().translations });
});

// 7. ADMIN: Update translation dictionary
router.put('/translations/:code', authenticateToken, requirePermission('settings', 'update'), (req: AuthenticatedRequest, res: Response): void => {
  const { code } = req.params;
  const { entries, name, nativeName, rtl } = req.body;

  db.update(d => {
    let lang = d.translations.find(t => t.code === code);
    if (!lang) {
      lang = {
        code,
        name: name || code.toUpperCase(),
        nativeName: nativeName || code.toUpperCase(),
        rtl: !!rtl,
        entries: {}
      };
      d.translations.push(lang);
    }
    if (name) lang.name = name;
    if (nativeName) lang.nativeName = nativeName;
    if (rtl !== undefined) lang.rtl = !!rtl;
    if (entries && typeof entries === 'object') {
      lang.entries = { ...lang.entries, ...entries };
    }
  });

  res.json({ success: true, translations: db.get().translations });
});

export default router;
