import { Router, Request, Response } from 'express';
import {
  db,
  DEFAULT_HEADER_CONFIG,
  DEFAULT_FOOTER_CONFIG,
  INITIAL_CUSTOMIZER_SETTINGS,
  DEFAULT_THEMES
} from '../db.ts';
import { authenticateToken, requirePermission, sanitizePlainText, AuthenticatedRequest } from '../auth.ts';
import {
  sliderAnalyticsLimiter,
  handleTrackSliderEvent,
  buildSliderAnalyticsReport
} from './analytics.ts';
import type {
  CustomizerSettings,
  CustomizerRevision,
  CustomizerHeaderConfig,
  CustomizerFooterConfig,
  CustomizerFooterLink,
  TestimonialItem,
  FloatingWhatsAppConfig
} from '../../src/types/index.ts';

const router = Router();

const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

function sanitizeTestimonials(input: unknown): TestimonialItem[] {
  if (!Array.isArray(input)) return [];
  const results: TestimonialItem[] = [];
  for (let i = 0; i < Math.min(input.length, 80); i++) {
    const item = input[i];
    if (!item || typeof item !== 'object') continue;
    const rawId = typeof item.id === 'string' && item.id.trim() ? item.id.trim().slice(0, 64) : `test-${Date.now()}-${i}`;
    if (FORBIDDEN_KEYS.has(rawId)) continue;
    const quote = sanitizePlainText(item.quote || '', 1000);
    const author = sanitizePlainText(item.author || '', 120);
    const role = sanitizePlainText(item.role || '', 120);
    const location = sanitizePlainText(item.location || '', 120);
    const rawRating = Number(item.rating ?? 5);
    const rating = Number.isFinite(rawRating) ? Math.max(1, Math.min(5, Math.round(rawRating))) : 5;
    const status = item.status === 'pending' || item.status === 'rejected' || item.status === 'approved'
      ? item.status
      : undefined;
    results.push({
      id: rawId,
      quote,
      author,
      role,
      location,
      rating,
      active: item.active !== false,
      order: typeof item.order === 'number' && Number.isFinite(item.order) ? item.order : i + 1,
      ...(status ? { status } : {}),
      ...(typeof item.clientUserId === 'string' ? { clientUserId: sanitizePlainText(item.clientUserId, 80) } : {}),
      ...(typeof item.clientEmail === 'string' ? { clientEmail: sanitizePlainText(item.clientEmail, 160) } : {}),
      ...(typeof item.propertyId === 'string' ? { propertyId: sanitizePlainText(item.propertyId, 80) } : {}),
      ...(typeof item.propertyTitle === 'string' ? { propertyTitle: sanitizePlainText(item.propertyTitle, 200) } : {}),
      ...(typeof item.transactionType === 'string' ? { transactionType: sanitizePlainText(item.transactionType, 60) } : {}),
      ...(typeof item.submittedAt === 'string' ? { submittedAt: item.submittedAt.slice(0, 40) } : {}),
      ...(typeof item.reviewedAt === 'string' ? { reviewedAt: item.reviewedAt.slice(0, 40) } : {}),
      ...(typeof item.reviewedBy === 'string' ? { reviewedBy: sanitizePlainText(item.reviewedBy, 120) } : {}),
      ...(typeof item.rejectionReason === 'string' ? { rejectionReason: sanitizePlainText(item.rejectionReason, 300) } : {})
    });
  }
  return results;
}

function sanitizeFloatingWhatsApp(input: unknown, prev?: FloatingWhatsAppConfig): FloatingWhatsAppConfig {
  const base: FloatingWhatsAppConfig = prev || {
    added: false,
    enabled: true,
    phoneNumber: '',
    buttonLabel: 'WhatsApp Advisor',
    prefilledMessage: 'Hello, I would like private advisory regarding your property portfolio.',
    position: 'bottom-right',
    style: 'pill',
    accentColor: '#16a34a'
  };
  if (!input || typeof input !== 'object') return base;
  const obj = input as Record<string, any>;
  const rawColor = typeof obj.accentColor === 'string' && /^#[0-9a-fA-F]{3,8}$/.test(obj.accentColor.trim())
    ? obj.accentColor.trim()
    : base.accentColor;

  return {
    added: typeof obj.added === 'boolean' ? obj.added : base.added,
    enabled: typeof obj.enabled === 'boolean' ? obj.enabled : base.enabled,
    phoneNumber: typeof obj.phoneNumber === 'string'
      ? sanitizePlainText(obj.phoneNumber, 32).replace(/[^0-9+\s()-]/g, '')
      : base.phoneNumber,
    buttonLabel: typeof obj.buttonLabel === 'string'
      ? sanitizePlainText(obj.buttonLabel, 48) || 'WhatsApp Advisor'
      : base.buttonLabel,
    prefilledMessage: typeof obj.prefilledMessage === 'string'
      ? sanitizePlainText(obj.prefilledMessage, 400)
      : base.prefilledMessage,
    position: obj.position === 'bottom-left' ? 'bottom-left' : 'bottom-right',
    style: obj.style === 'icon' ? 'icon' : 'pill',
    accentColor: rawColor
  };
}

function sanitizeSafeLink(raw: unknown, fallback = '/'): string {
  if (typeof raw !== 'string') return fallback;
  const trimmed = raw.trim();
  if (!trimmed) return fallback;
  if (/^(javascript|data|vbscript):/i.test(trimmed)) return fallback;
  return trimmed.slice(0, 300);
}

function sanitizeGoogleFontFamily(raw: unknown, fallback: string): string {
  if (typeof raw !== 'string') return fallback;
  const cleaned = raw.trim().replace(/\s+/g, ' ').slice(0, 64);
  if (!cleaned || !/^[A-Za-z0-9\s\-]{1,64}$/.test(cleaned)) {
    return fallback;
  }
  return cleaned;
}

function sanitizeThemesPayload(input: unknown, fallbackThemes: CustomizerSettings['themes']): CustomizerSettings['themes'] {
  if (!input || typeof input !== 'object') return fallbackThemes;
  const result = { ...fallbackThemes } as Record<string, any>;
  for (const [scopeKey, rawTheme] of Object.entries(input as Record<string, any>)) {
    if (FORBIDDEN_KEYS.has(scopeKey) || !rawTheme || typeof rawTheme !== 'object') continue;
    const prev = (fallbackThemes as Record<string, any>)[scopeKey] || {};
    const next = { ...prev };
    for (const [k, v] of Object.entries(rawTheme)) {
      if (FORBIDDEN_KEYS.has(k)) continue;
      if (k === 'fontHeading') {
        next.fontHeading = sanitizeGoogleFontFamily(v, prev.fontHeading || 'Playfair Display');
      } else if (k === 'fontBody') {
        next.fontBody = sanitizeGoogleFontFamily(v, prev.fontBody || 'Plus Jakarta Sans');
      } else if (typeof v === 'string') {
        next[k] = sanitizePlainText(v, 160);
      } else if (typeof v === 'boolean' || typeof v === 'number') {
        next[k] = v;
      }
    }
    result[scopeKey] = next;
  }
  return result as CustomizerSettings['themes'];
}

function sanitizeHeaderConfig(input: unknown, prev?: CustomizerHeaderConfig): CustomizerHeaderConfig {
  const base = prev || DEFAULT_HEADER_CONFIG;
  if (!input || typeof input !== 'object') return base;
  const obj = input as Record<string, any>;
  const rawHeight = Number(obj.logoHeightPx ?? base.logoHeightPx);
  const logoHeightPx = Number.isFinite(rawHeight) ? Math.max(24, Math.min(72, Math.round(rawHeight))) : base.logoHeightPx;

  return {
    showLogoImage: typeof obj.showLogoImage === 'boolean' ? obj.showLogoImage : base.showLogoImage,
    showBrandText: typeof obj.showBrandText === 'boolean' ? obj.showBrandText : base.showBrandText,
    logoHeightPx,
    showListPropertyButton: typeof obj.showListPropertyButton === 'boolean' ? obj.showListPropertyButton : base.showListPropertyButton,
    listPropertyLabel: typeof obj.listPropertyLabel === 'string'
      ? sanitizePlainText(obj.listPropertyLabel, 40) || base.listPropertyLabel
      : base.listPropertyLabel,
    listPropertyLink: sanitizeSafeLink(obj.listPropertyLink, base.listPropertyLink),
    showSignInButton: typeof obj.showSignInButton === 'boolean' ? obj.showSignInButton : base.showSignInButton,
    signInLabel: typeof obj.signInLabel === 'string'
      ? sanitizePlainText(obj.signInLabel, 32) || base.signInLabel
      : base.signInLabel,
    announcementLinkLabel: typeof obj.announcementLinkLabel === 'string'
      ? sanitizePlainText(obj.announcementLinkLabel, 48) || base.announcementLinkLabel
      : base.announcementLinkLabel
  };
}

function sanitizeFooterLinks(input: unknown, fallback: CustomizerFooterLink[]): CustomizerFooterLink[] {
  if (!Array.isArray(input)) return fallback;
  return input.slice(0, 20).map((item, idx) => ({
    id: typeof item?.id === 'string' && item.id.trim() && !FORBIDDEN_KEYS.has(item.id.trim())
      ? item.id.trim().slice(0, 64)
      : `flink-${Date.now()}-${idx}`,
    label: sanitizePlainText(item?.label || 'Link', 80) || 'Link',
    link: sanitizeSafeLink(item?.link, '/'),
    visible: item?.visible !== false
  }));
}

function sanitizeFooterConfig(input: unknown, prev?: CustomizerFooterConfig): CustomizerFooterConfig {
  const base = prev || DEFAULT_FOOTER_CONFIG;
  if (!input || typeof input !== 'object') return base;
  const obj = input as Record<string, any>;

  return {
    visible: typeof obj.visible === 'boolean' ? obj.visible : base.visible,
    sectorsHeading: typeof obj.sectorsHeading === 'string'
      ? sanitizePlainText(obj.sectorsHeading, 60) || base.sectorsHeading
      : base.sectorsHeading,
    companyHeading: typeof obj.companyHeading === 'string'
      ? sanitizePlainText(obj.companyHeading, 60) || base.companyHeading
      : base.companyHeading,
    contactHeading: typeof obj.contactHeading === 'string'
      ? sanitizePlainText(obj.contactHeading, 60) || base.contactHeading
      : base.contactHeading,
    showLicenseInfo: typeof obj.showLicenseInfo === 'boolean' ? obj.showLicenseInfo : base.showLicenseInfo,
    showSocialLinks: typeof obj.showSocialLinks === 'boolean' ? obj.showSocialLinks : base.showSocialLinks,
    showWhatsappButton: typeof obj.showWhatsappButton === 'boolean' ? obj.showWhatsappButton : base.showWhatsappButton,
    whatsappButtonLabel: typeof obj.whatsappButtonLabel === 'string'
      ? sanitizePlainText(obj.whatsappButtonLabel, 48) || base.whatsappButtonLabel
      : base.whatsappButtonLabel,
    sectorsLinks: sanitizeFooterLinks(obj.sectorsLinks, base.sectorsLinks || []),
    companyLinks: sanitizeFooterLinks(obj.companyLinks, base.companyLinks || []),
    legalLinks: sanitizeFooterLinks(obj.legalLinks, base.legalLinks || [])
  };
}

// 1. PUBLIC: Get active published customizer settings for the live website
router.get('/public', (_req: Request, res: Response): void => {
  const current = db.get().customizerSettings;
  res.json(current);
});

// 1a. PUBLIC: Get pristine factory branding & theme defaults
router.get('/defaults', (_req: Request, res: Response): void => {
  const freshDefaults: CustomizerSettings = {
    ...JSON.parse(JSON.stringify(INITIAL_CUSTOMIZER_SETTINGS)),
    themes: JSON.parse(JSON.stringify(DEFAULT_THEMES)),
    updatedAt: new Date().toISOString()
  };
  res.json(freshDefaults);
});

// 1b. PUBLIC: Record hero showcase slide impressions, CTA clicks, and dwell time
router.post('/hero-analytics/track', sliderAnalyticsLimiter, handleTrackSliderEvent);

// 2. ADMIN: Get customizer settings, draft state, and revision history
router.get('/', authenticateToken, requirePermission('customizer', 'read'), (_req: AuthenticatedRequest, res: Response): void => {
  const data = db.get();
  res.json({
    settings: data.customizerSettings,
    revisions: data.customizerRevisions
  });
});

// 2b. ADMIN: Get hero slide interaction & dwell-time performance analytics
router.get('/hero-analytics', authenticateToken, requirePermission('customizer', 'read'), (_req: AuthenticatedRequest, res: Response): void => {
  res.json(buildSliderAnalyticsReport());
});

// 2c. ADMIN: Reset hero slide analytics
router.delete('/hero-analytics', authenticateToken, requirePermission('customizer', 'manage'), (req: AuthenticatedRequest, res: Response): void => {
  const user = req.user!;
  db.update(d => {
    d.heroSlideAnalytics = {};
    d.heroSlideTrends = {};
  });
  db.logAudit(user.name, 'RESET_HERO_ANALYTICS', 'customizer', 'Cleared hero showcase interaction and dwell-time analytics', user.id);
  res.json({ success: true, message: 'Hero slider analytics reset successfully.' });
});

// 3. ADMIN: Save changes & publish immediately to live website
router.put('/publish', authenticateToken, requirePermission('customizer', 'publish'), (req: AuthenticatedRequest, res: Response): void => {
  const user = req.user!;
  const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, any>;
  const note = typeof body.revisionNote === 'string' && body.revisionNote.trim()
    ? body.revisionNote.trim().slice(0, 140)
    : 'Website appearance updated';

  const sanitizedUpdates: Partial<CustomizerSettings> = {};
  const allowedKeys: Array<keyof CustomizerSettings> = [
    'brandName', 'logoText', 'logoUrl', 'tagline', 'primaryColor', 'secondaryColor',
    'accentGold', 'fontHeading', 'fontBody', 'announcementBar', 'heroSlider',
    'sliderSpeed', 'sliderAutoPlay', 'sliderTransition', 'showCurrencySelector',
    'showLanguageSelector', 'testimonials', 'floatingWhatsApp', 'headerConfig', 'footerConfig',
    'navMenuItems', 'sectionsOrder', 'themes',
    'propertyCategories', 'footerText', 'copyrightText', 'seoTitle',
    'seoDescription', 'seoKeywords', 'ogImage'
  ];

  const currentSettings = db.get().customizerSettings;

  for (const key of allowedKeys) {
    if (key in body && !FORBIDDEN_KEYS.has(key)) {
      if (key === 'testimonials') {
        sanitizedUpdates.testimonials = sanitizeTestimonials(body[key]);
      } else if (key === 'floatingWhatsApp') {
        sanitizedUpdates.floatingWhatsApp = sanitizeFloatingWhatsApp(body[key], currentSettings.floatingWhatsApp);
      } else if (key === 'headerConfig') {
        sanitizedUpdates.headerConfig = sanitizeHeaderConfig(body[key], currentSettings.headerConfig);
      } else if (key === 'footerConfig') {
        sanitizedUpdates.footerConfig = sanitizeFooterConfig(body[key], currentSettings.footerConfig);
      } else if (key === 'fontHeading') {
        sanitizedUpdates.fontHeading = sanitizeGoogleFontFamily(body[key], currentSettings.fontHeading || 'Playfair Display');
      } else if (key === 'fontBody') {
        sanitizedUpdates.fontBody = sanitizeGoogleFontFamily(body[key], currentSettings.fontBody || 'Plus Jakarta Sans');
      } else if (key === 'themes') {
        sanitizedUpdates.themes = sanitizeThemesPayload(body[key], currentSettings.themes);
      } else if (key === 'ogImage') {
        sanitizedUpdates.ogImage = typeof body[key] === 'string' && body[key].trim()
          ? sanitizeSafeLink(body[key], '')
          : '';
      } else {
        (sanitizedUpdates as any)[key] = body[key];
      }
    }
  }

  let saved: CustomizerSettings | undefined;

  db.update(d => {
    Object.assign(d.customizerSettings, sanitizedUpdates);
    d.customizerSettings.updatedAt = new Date().toISOString();
    saved = d.customizerSettings;

    const revision: CustomizerRevision = {
      id: `rev-${Date.now()}`,
      publishedAt: new Date().toISOString(),
      publishedByName: user.name,
      snapshot: JSON.parse(JSON.stringify(d.customizerSettings)),
      note
    };
    d.customizerRevisions.unshift(revision);
    if (d.customizerRevisions.length > 20) {
      d.customizerRevisions.pop();
    }
  });

  db.logAudit(user.name, 'PUBLISH_WEBSITE_CUSTOMIZER', 'customizer', `Published website customizer updates: ${note}`, user.id);

  res.json({
    success: true,
    message: 'Website customizations published successfully to the live site.',
    settings: saved,
    revisions: db.get().customizerRevisions
  });
});

// 4. ADMIN: Rollback to a previous revision
router.post('/rollback/:revisionId', authenticateToken, requirePermission('customizer', 'manage'), (req: AuthenticatedRequest, res: Response): void => {
  const { revisionId } = req.params;
  const user = req.user!;
  const data = db.get();
  const rev = data.customizerRevisions.find(r => r.id === revisionId);

  if (!rev) {
    res.status(404).json({ error: 'Revision snapshot not found' });
    return;
  }

  db.update(d => {
    d.customizerSettings = {
      ...JSON.parse(JSON.stringify(rev.snapshot)),
      showCurrencySelector: rev.snapshot.showCurrencySelector ?? true,
      showLanguageSelector: rev.snapshot.showLanguageSelector ?? true,
      testimonials: Array.isArray(rev.snapshot.testimonials)
        ? rev.snapshot.testimonials
        : d.customizerSettings.testimonials,
      floatingWhatsApp: rev.snapshot.floatingWhatsApp
        ? sanitizeFloatingWhatsApp(rev.snapshot.floatingWhatsApp, d.customizerSettings.floatingWhatsApp)
        : d.customizerSettings.floatingWhatsApp,
      headerConfig: rev.snapshot.headerConfig
        ? sanitizeHeaderConfig(rev.snapshot.headerConfig, d.customizerSettings.headerConfig)
        : d.customizerSettings.headerConfig,
      footerConfig: rev.snapshot.footerConfig
        ? sanitizeFooterConfig(rev.snapshot.footerConfig, d.customizerSettings.footerConfig)
        : d.customizerSettings.footerConfig,
      updatedAt: new Date().toISOString()
    };

    const rollbackLogRev: CustomizerRevision = {
      id: `rev-rb-${Date.now()}`,
      publishedAt: new Date().toISOString(),
      publishedByName: user.name,
      snapshot: JSON.parse(JSON.stringify(d.customizerSettings)),
      note: `Rolled back to revision from ${new Date(rev.publishedAt).toLocaleString()}`
    };
    d.customizerRevisions.unshift(rollbackLogRev);
  });

  db.logAudit(user.name, 'ROLLBACK_CUSTOMIZER', 'customizer', `Restored revision ${revisionId}`, user.id);

  res.json({
    success: true,
    message: 'Website settings successfully restored from revision.',
    settings: db.get().customizerSettings
  });
});

// 5. ADMIN: Reset customizer settings & all themes back to original branding defaults
router.post('/reset', authenticateToken, requirePermission('customizer', 'publish'), (req: AuthenticatedRequest, res: Response): void => {
  const user = req.user!;
  const freshDefaults: CustomizerSettings = {
    ...JSON.parse(JSON.stringify(INITIAL_CUSTOMIZER_SETTINGS)),
    themes: JSON.parse(JSON.stringify(DEFAULT_THEMES)),
    updatedAt: new Date().toISOString()
  };

  db.update(d => {
    d.customizerSettings = freshDefaults;
    const resetRevision: CustomizerRevision = {
      id: `rev-reset-${Date.now()}`,
      publishedAt: new Date().toISOString(),
      publishedByName: user.name,
      snapshot: JSON.parse(JSON.stringify(freshDefaults)),
      note: 'Reset to original branding & theme defaults'
    };
    d.customizerRevisions.unshift(resetRevision);
    if (d.customizerRevisions.length > 20) {
      d.customizerRevisions.pop();
    }
  });

  db.logAudit(user.name, 'RESET_CUSTOMIZER_DEFAULTS', 'customizer', 'Reset website branding and all 6 theme scopes to factory defaults', user.id);

  res.json({
    success: true,
    message: 'Customizer settings reverted to original branding defaults.',
    settings: db.get().customizerSettings,
    revisions: db.get().customizerRevisions
  });
});

export default router;

