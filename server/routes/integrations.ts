import { Router, Request, Response } from 'express';
import path from 'path';
import fs from 'fs';
import { db } from '../db.ts';
import { authenticateToken, requirePermission, requireSuperAdmin, AuthenticatedRequest } from '../auth.ts';
import { isSmtpConfigured } from '../lib/mailer.ts';

const router = Router();
const PRIVATE_UPLOADS_DIR = path.resolve(process.cwd(), 'uploads/private');

// 1. Integrations Status & Configuration Verification
router.get('/status', (_req: Request, res: Response): void => {
  const data = db.get();
  const settings = data.companySettings;
  const envGoogleKey = (process.env.GOOGLE_MAPS_API_KEY || process.env.VITE_GOOGLE_MAPS_API_KEY || '').trim();
  const dbGoogleKey =
    settings.googleMapsApiKey && !/^https?:\/\//i.test(settings.googleMapsApiKey.trim())
      ? settings.googleMapsApiKey.trim()
      : '';
  const hasGoogleKey = Boolean(envGoogleKey || (settings.googleMapsConfigured && dbGoogleKey));
  const fxStatus = data.exchangeRates?.status === 'live'
    ? 'Connected'
    : data.exchangeRates?.status === 'cached_fallback' && data.exchangeRates?.errorMessage
      ? 'Connection Error'
      : 'Connected';

  res.json({
    googleMaps: {
      isConfigured: hasGoogleKey,
      statusLabel: hasGoogleKey ? 'Connected' : 'Not Configured',
      fallbackActive: !hasGoogleKey,
      helpNotice: 'To enable dynamic Google Maps tiles and interactive Places autocomplete, configure your Google Maps API Key in Admin Settings.'
    },
    emailSmtp: {
      isConfigured: settings.emailSmtpConfigured || isSmtpConfigured(),
      statusLabel: settings.emailSmtpConfigured || isSmtpConfigured() ? 'Connected' : 'Configuration Required',
      helpNotice: 'Configure SMTP host, port, username, and password in Admin Settings to dispatch automated email notifications.'
    },
    whatsapp: {
      isConfigured: settings.whatsappApiConfigured,
      statusLabel: settings.whatsappApiConfigured ? 'Connected' : 'Not Configured',
      helpNotice: 'Direct click-to-chat links are active. Configure WhatsApp Cloud API credentials for automated template messaging.'
    },
    exchangeRates: {
      isConfigured: true,
      statusLabel: fxStatus,
      provider: settings.exchangeRateProvider || 'open-er-api',
      lastUpdated: data.exchangeRates?.lastUpdated,
      errorMessage: data.exchangeRates?.errorMessage
    },
    storage: {
      isConfigured: true,
      statusLabel: 'Connected',
      provider: settings.storageProvider || 'local'
    }
  });
});

// 2. Public Maps Loader Config (only exposes browser Maps key if configured; never exposes unrelated secrets)
router.get('/maps-config', (_req: Request, res: Response): void => {
  const settings = db.get().companySettings;
  const envKey = (process.env.GOOGLE_MAPS_API_KEY || process.env.VITE_GOOGLE_MAPS_API_KEY || '').trim();
  const dbKey =
    settings.googleMapsApiKey && !/^https?:\/\//i.test(settings.googleMapsApiKey.trim())
      ? settings.googleMapsApiKey.trim()
      : '';
  const key = envKey || (settings.googleMapsConfigured ? dbKey : '');
  res.json({
    configured: Boolean(key),
    apiKey: key
  });
});

// 3. Audit Logs
router.get('/audit-logs', authenticateToken, requirePermission('settings', 'read'), (_req: AuthenticatedRequest, res: Response): void => {
  res.json({
    logs: db.get().auditLogs
  });
});

// 4. Error Logs (Admin / Super Admin)
router.get('/error-logs', authenticateToken, requirePermission('settings', 'read'), (_req: AuthenticatedRequest, res: Response): void => {
  res.json({
    errors: db.get().errorLogs || []
  });
});

// 5. Database Backup & Restore (Super Admin)
router.get('/backups', authenticateToken, requireSuperAdmin, (_req: AuthenticatedRequest, res: Response): void => {
  res.json({
    backups: db.listBackups()
  });
});

router.post('/backups', authenticateToken, requireSuperAdmin, (req: AuthenticatedRequest, res: Response): void => {
  const label = req.body?.label || 'manual';
  const backup = db.createBackup(String(label));
  db.logAudit(req.user!.name, 'CREATE_DB_BACKUP', 'settings', `Created database backup: ${backup.filename}`, req.user!.id);
  res.status(201).json({
    success: true,
    message: `Backup '${backup.filename}' created successfully.`,
    backup,
    backups: db.listBackups()
  });
});

router.post('/backups/:filename/restore', authenticateToken, requireSuperAdmin, (req: AuthenticatedRequest, res: Response): void => {
  try {
    db.restoreBackup(req.params.filename);
    db.logAudit(req.user!.name, 'RESTORE_DB_BACKUP', 'settings', `Restored database from ${req.params.filename}`, req.user!.id);
    res.json({
      success: true,
      message: `Database restored successfully from ${req.params.filename}.`
    });
  } catch (err: any) {
    res.status(404).json({ error: err?.message || 'Backup restore failed' });
  }
});

// 6. Secure Private File Download with strict path confinement & Permission Check
router.get('/private-files/:filename', authenticateToken, (req: AuthenticatedRequest, res: Response): void => {
  const { filename } = req.params;
  const user = req.user!;

  const safeFilename = path.basename(filename);
  const filePath = path.resolve(PRIVATE_UPLOADS_DIR, safeFilename);

  if (!filePath.startsWith(PRIVATE_UPLOADS_DIR + path.sep) || !fs.existsSync(filePath)) {
    res.status(404).json({ error: 'Requested private document not found.' });
    return;
  }

  const isAuthorized = ['Super Admin', 'Admin', 'Manager'].includes(user.role);
  if (!isAuthorized) {
    res.status(403).json({ error: 'Forbidden: Insufficient privileges to view confidential documents.' });
    return;
  }

  res.sendFile(filePath);
});

export default router;
