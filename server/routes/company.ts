import { Router, Request, Response } from 'express';
import { db, DEFAULT_PROPERTY_CATEGORIES, DEFAULT_MEASUREMENT_UNITS, DEFAULT_EXPENSE_CATEGORIES } from '../db.ts';
import { authenticateToken, requirePermission, AuthenticatedRequest } from '../auth.ts';

const router = Router();

// Public company details (never exposes raw API keys or credentials)
router.get('/public', (_req: Request, res: Response): void => {
  const settings = db.get().companySettings;
  const publicSettings = {
    companyName: settings.companyName,
    brandTagline: settings.brandTagline,
    logoUrl: settings.logoUrl,
    logoText: settings.logoText,
    phone: settings.phone,
    whatsappNumber: settings.whatsappNumber,
    email: settings.email,
    websiteUrl: settings.websiteUrl,
    officeAddress: settings.officeAddress,
    isDemoContact: settings.isDemoContact,
    countriesServed: settings.countriesServed,
    regionsServed: settings.regionsServed,
    defaultCurrency: settings.defaultCurrency,
    currencySymbol: settings.currencySymbol,
    supportedCurrencies: settings.supportedCurrencies,
    exchangeRateProvider: settings.exchangeRateProvider,
    enabledTransactionTypes: settings.enabledTransactionTypes,
    measurementUnit: settings.measurementUnit,
    propertyCategories: settings.propertyCategories?.length ? settings.propertyCategories : DEFAULT_PROPERTY_CATEGORIES,
    measurementUnits: settings.measurementUnits?.length ? settings.measurementUnits : DEFAULT_MEASUREMENT_UNITS,
    expenseCategories: settings.expenseCategories?.length ? settings.expenseCategories : DEFAULT_EXPENSE_CATEGORIES,
    timezone: settings.timezone,
    dateFormat: settings.dateFormat,
    language: settings.language,
    supportedLanguages: settings.supportedLanguages,
    socialLinks: settings.socialLinks,
    companyDescription: settings.companyDescription,
    registrationNumber: settings.registrationNumber,
    taxNumber: settings.taxNumber,
    licenseNumber: settings.licenseNumber,
    primaryColor: settings.primaryColor,
    secondaryColor: settings.secondaryColor,
    accentGold: settings.accentGold,
    fontHeading: settings.fontHeading,
    fontBody: settings.fontBody,
    themeStyle: settings.themeStyle,
    googleMapsConfigured: settings.googleMapsConfigured,
    emailSmtpConfigured: settings.emailSmtpConfigured,
    whatsappApiConfigured: settings.whatsappApiConfigured,
    listWithUsEnabled: settings.listWithUsEnabled !== false,
    tradersEnabled: settings.tradersEnabled !== false,
    setupWizardCompleted: settings.setupWizardCompleted
  };
  res.json(publicSettings);
});

// Admin get full settings (redacts raw secret passwords/tokens)
router.get('/', authenticateToken, requirePermission('settings', 'read'), (_req: AuthenticatedRequest, res: Response): void => {
  const cs = db.get().companySettings;
  const safeSmtp = cs.smtpSettings
    ? {
        host: cs.smtpSettings.host,
        port: cs.smtpSettings.port,
        secure: cs.smtpSettings.secure,
        user: cs.smtpSettings.user,
        fromEmail: cs.smtpSettings.fromEmail,
        fromName: cs.smtpSettings.fromName,
        hasPassword: cs.smtpSettings.hasPassword || !!cs.smtpSettings.password
      }
    : undefined;
  res.json({
    ...cs,
    smtpSettings: safeSmtp,
    googleMapsApiKey: cs.googleMapsApiKey ? '••••••••' + cs.googleMapsApiKey.slice(-4) : '',
    googleMapsConfigured: !!cs.googleMapsApiKey && cs.googleMapsConfigured
  });
});

// Admin update company settings
router.put('/', authenticateToken, requirePermission('settings', 'update'), (req: AuthenticatedRequest, res: Response): void => {
  const rawBody = req.body && typeof req.body === 'object' ? req.body : {};
  const updates: Record<string, any> = {};
  for (const [k, v] of Object.entries(rawBody)) {
    if (k !== '__proto__' && k !== 'constructor' && k !== 'prototype') {
      updates[k] = v;
    }
  }

  db.update(d => {
    // Preserve existing Google Maps key if masked placeholder returned from UI
    if (typeof updates.googleMapsApiKey === 'string' && updates.googleMapsApiKey.startsWith('••••')) {
      delete updates.googleMapsApiKey;
    }

    // Handle SMTP settings safely (store password server-side only, never expose in responses)
    if (updates.smtpSettings) {
      const incomingSmtp = updates.smtpSettings;
      const prevSmtp = d.companySettings.smtpSettings || {};
      const hasNewPass = typeof incomingSmtp.password === 'string' && incomingSmtp.password.length > 0;
      const resolvedPassword = hasNewPass ? incomingSmtp.password : prevSmtp.password;
      d.companySettings.smtpSettings = {
        host: incomingSmtp.host ?? prevSmtp.host,
        port: Number(incomingSmtp.port ?? prevSmtp.port ?? 587),
        secure: !!(incomingSmtp.secure ?? prevSmtp.secure),
        user: incomingSmtp.user ?? prevSmtp.user,
        password: resolvedPassword,
        fromEmail: incomingSmtp.fromEmail ?? prevSmtp.fromEmail,
        fromName: incomingSmtp.fromName ?? prevSmtp.fromName,
        hasPassword: !!resolvedPassword || !!prevSmtp.hasPassword
      };
      d.companySettings.emailSmtpConfigured = !!(
        d.companySettings.smtpSettings.host &&
        d.companySettings.smtpSettings.user &&
        d.companySettings.smtpSettings.hasPassword
      );
      delete updates.smtpSettings;
    }

    // Handle WhatsApp settings safely
    if (updates.whatsappSettings) {
      const incomingWa = updates.whatsappSettings;
      const prevWa = d.companySettings.whatsappSettings || {};
      const hasNewToken = !!incomingWa.accessToken;
      d.companySettings.whatsappSettings = {
        phoneNumberId: incomingWa.phoneNumberId ?? prevWa.phoneNumberId,
        businessAccountId: incomingWa.businessAccountId ?? prevWa.businessAccountId,
        hasToken: hasNewToken || !!prevWa.hasToken
      };
      d.companySettings.whatsappApiConfigured = !!(
        d.companySettings.whatsappSettings.phoneNumberId &&
        d.companySettings.whatsappSettings.hasToken
      );
      delete updates.whatsappSettings;
    }

    if (updates.listWithUsEnabled !== undefined) {
      updates.listWithUsEnabled = Boolean(updates.listWithUsEnabled);
    }
    if (updates.tradersEnabled !== undefined) {
      updates.tradersEnabled = Boolean(updates.tradersEnabled);
    }

    Object.assign(d.companySettings, updates);

    if (updates.googleMapsApiKey !== undefined) {
      d.companySettings.googleMapsConfigured = !!String(updates.googleMapsApiKey).trim();
    }
  });

  db.logAudit(
    req.user?.name || 'Admin',
    'UPDATE_COMPANY_SETTINGS',
    'settings',
    'Updated company configuration, branding, or integrations',
    req.user?.id
  );

  const saved = db.get().companySettings;
  const safeSmtp = saved.smtpSettings
    ? {
        host: saved.smtpSettings.host,
        port: saved.smtpSettings.port,
        secure: saved.smtpSettings.secure,
        user: saved.smtpSettings.user,
        fromEmail: saved.smtpSettings.fromEmail,
        fromName: saved.smtpSettings.fromName,
        hasPassword: saved.smtpSettings.hasPassword || !!saved.smtpSettings.password
      }
    : undefined;
  res.json({
    success: true,
    message: 'Company settings updated successfully.',
    companySettings: {
      ...saved,
      smtpSettings: safeSmtp,
      googleMapsApiKey: saved.googleMapsApiKey ? '••••••••' + saved.googleMapsApiKey.slice(-4) : ''
    }
  });
});

export default router;
