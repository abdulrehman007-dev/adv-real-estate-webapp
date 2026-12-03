import express, { Request, Response, NextFunction } from 'express';
import path from 'path';
import cors from 'cors';
import fs from 'fs';
import rateLimit from 'express-rate-limit';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

import { db } from './server/db.ts';
import { sanitizePropertyForViewer, scrubConfidentialAddressText } from './server/lib/propertyPrivacy.ts';
import setupRoutes from './server/routes/setup.ts';
import authRoutes from './server/routes/auth.ts';
import companyRoutes from './server/routes/company.ts';
import propertiesRoutes from './server/routes/properties.ts';
import uploadRoutes from './server/routes/upload.ts';
import crmRoutes from './server/routes/crm.ts';
import usersRoutes from './server/routes/users.ts';
import hrmRoutes from './server/routes/hrm.ts';
import financeRoutes from './server/routes/finance.ts';
import customizerRoutes from './server/routes/customizer.ts';
import servicesRoutes from './server/routes/services.ts';
import integrationsRoutes from './server/routes/integrations.ts';
import currencyRoutes from './server/routes/currency.ts';
import pagesRoutes from './server/routes/pages.ts';
import mediaRoutes from './server/routes/media.ts';
import notificationsRoutes from './server/routes/notifications.ts';
import analyticsRoutes from './server/routes/analytics.ts';
import testimonialsRoutes from './server/routes/testimonials.ts';
import priceAlertsRoutes from './server/routes/priceAlerts.ts';
import conciergeRoutes from './server/routes/concierge.ts';

const app = express();
const PORT = parseInt(process.env.PORT || '3000', 10);
const isProd = process.env.NODE_ENV === 'production';

// Security & request middleware
app.set('trust proxy', 1);
app.use(cors());
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ extended: true, limit: '50mb' }));

// Rate limiting on auth endpoints
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 60,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many authentication attempts. Please try again shortly.' }
});

const publicFormLimiter = rateLimit({
  windowMs: 10 * 60 * 1000,
  max: 40,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Rate limit exceeded. Please wait before submitting again.' }
});

// Ensure upload directories exist
const publicUploads = path.resolve(__dirname, 'uploads/properties');
const privateUploads = path.resolve(__dirname, 'uploads/private');
if (!fs.existsSync(publicUploads)) fs.mkdirSync(publicUploads, { recursive: true });
if (!fs.existsSync(privateUploads)) fs.mkdirSync(privateUploads, { recursive: true });

// Serve public property uploads statically
app.use('/uploads/properties', express.static(publicUploads));

// Mount API routes
app.use('/api/setup', setupRoutes);
app.use('/api/auth/login', authLimiter);
app.use('/api/auth/register', authLimiter);
app.use('/api/auth', authRoutes);
app.use('/api/company', companyRoutes);
app.use('/api/currency', currencyRoutes);
app.use('/api/properties', propertiesRoutes);
app.use('/api/upload', uploadRoutes);
app.use('/api/media', mediaRoutes);
app.use('/api/crm/inquire', publicFormLimiter);
app.use('/api/crm', crmRoutes);
app.use('/api/users', usersRoutes);
app.use('/api/hrm', hrmRoutes);
app.use('/api/finance', financeRoutes);
app.use('/api/customizer', customizerRoutes);
app.use('/api/analytics', analyticsRoutes);
app.use('/api/testimonials', testimonialsRoutes);
app.use('/api/pages', pagesRoutes);
app.use('/api/services', servicesRoutes);
app.use('/api/notifications', notificationsRoutes);
app.use('/api/price-alerts', priceAlertsRoutes);
app.use('/api/concierge', conciergeRoutes);
app.use('/api', integrationsRoutes);

// Health check endpoint
app.get('/api/health', (_req: Request, res: Response) => {
  res.json({
    status: 'ok',
    brand: db.get().companySettings.companyName || 'Global Real Estate Platform',
    timestamp: new Date().toISOString()
  });
});

// Return JSON 404 for unmatched API routes instead of falling through to SPA HTML
app.use('/api', (_req: Request, res: Response) => {
  res.status(404).json({ error: 'API endpoint not found.' });
});

function escapeHtmlAttr(value: string): string {
  return String(value || '')
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function injectPropertyMetaTags(html: string, idOrSlug: string, req: Request): string {
  const data = db.get();
  const rawProp = data.properties.find(
    (p) => (p.id === idOrSlug || p.slug === idOrSlug) && p.status === 'published'
  );
  if (!rawProp) return html;

  const publicProp = sanitizePropertyForViewer(rawProp, undefined, data.appointments);
  const brandName = data.customizerSettings?.brandName || data.companySettings.companyName || 'Global Real Estate';
  const publicLoc = publicProp.hideExactAddress
    ? `${publicProp.approximateLocation || publicProp.city}, ${publicProp.country}`
    : `${publicProp.city}, ${publicProp.country}`;

  const safeTitle = (publicProp.seoTitle || `${publicProp.title} | ${publicLoc} — ${brandName}`).trim();
  const safeRawDesc = scrubConfidentialAddressText(
    publicProp.description || '',
    rawProp,
    publicProp.approximateLocation
  ) || '';
  const safeDesc = (publicProp.seoDescription || safeRawDesc.slice(0, 160)).trim();
  const ogTitle = (publicProp.ogTitle || publicProp.seoTitle || `${publicProp.title} — ${publicLoc}`).trim();
  const ogDesc = (publicProp.ogDescription || publicProp.seoDescription || safeDesc).trim();
  const ogImageRaw = (publicProp.ogImage || publicProp.images?.[0]?.url || '').trim();
  const protocol = req.protocol || 'https';
  const host = req.get('host') || '';
  const origin = host ? `${protocol}://${host}` : '';
  const ogUrl = publicProp.canonicalUrl
    ? (publicProp.canonicalUrl.startsWith('/') && origin ? `${origin}${publicProp.canonicalUrl}` : publicProp.canonicalUrl)
    : `${origin}/properties/${publicProp.slug || publicProp.id}`;
  const ogImage = ogImageRaw.startsWith('/') && origin ? `${origin}${ogImageRaw}` : ogImageRaw;
  const safeKeywords = (
    publicProp.seoKeywords || `${publicProp.title}, ${publicLoc}, ${publicProp.category || 'real estate'}`
  ).trim();

  let out = html
    .replace(/<title>[\s\S]*?<\/title>/i, `<title>${escapeHtmlAttr(safeTitle)}</title>`)
    .replace(
      /<meta\s+name="description"\s+content="[^"]*"\s*\/?>/i,
      `<meta name="description" content="${escapeHtmlAttr(safeDesc)}" />`
    )
    .replace(
      /<meta\s+property="og:title"\s+content="[^"]*"\s*\/?>/i,
      `<meta property="og:title" content="${escapeHtmlAttr(ogTitle)}" />`
    )
    .replace(
      /<meta\s+property="og:description"\s+content="[^"]*"\s*\/?>/i,
      `<meta property="og:description" content="${escapeHtmlAttr(ogDesc)}" />`
    )
    .replace(
      /<meta\s+property="og:type"\s+content="[^"]*"\s*\/?>/i,
      `<meta property="og:type" content="${escapeHtmlAttr(publicProp.ogType || 'article')}" />`
    )
    .replace(
      /<meta\s+name="twitter:card"\s+content="[^"]*"\s*\/?>/i,
      `<meta name="twitter:card" content="${ogImage ? 'summary_large_image' : 'summary'}" />`
    );

  const extraTags = [
    `<meta name="keywords" content="${escapeHtmlAttr(safeKeywords)}" />`,
    `<meta property="og:url" content="${escapeHtmlAttr(ogUrl)}" />`,
    `<meta property="og:site_name" content="${escapeHtmlAttr(brandName)}" />`,
    ogImage ? `<meta property="og:image" content="${escapeHtmlAttr(ogImage)}" />` : '',
    `<meta name="twitter:title" content="${escapeHtmlAttr(ogTitle)}" />`,
    `<meta name="twitter:description" content="${escapeHtmlAttr(ogDesc)}" />`,
    ogImage ? `<meta name="twitter:image" content="${escapeHtmlAttr(ogImage)}" />` : '',
    `<link rel="canonical" href="${escapeHtmlAttr(ogUrl)}" />`
  ]
    .filter(Boolean)
    .join('\n    ');

  return out.replace('</head>', `    ${extraTags}\n  </head>`);
}

async function startServer() {
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR !== 'true',
        watch: process.env.DISABLE_HMR === 'true' ? null : {}
      },
      appType: 'spa'
    });
    app.get('/properties/:idOrSlug', async (req: Request, res: Response, next: NextFunction) => {
      if (!req.accepts('html') || req.params.idOrSlug.includes('.')) {
        next();
        return;
      }
      try {
        const templatePath = path.resolve(__dirname, 'index.html');
        let html = fs.readFileSync(templatePath, 'utf-8');
        html = await vite.transformIndexHtml(req.originalUrl, html);
        html = injectPropertyMetaTags(html, req.params.idOrSlug, req);
        res.status(200).set({ 'Content-Type': 'text/html' }).end(html);
      } catch (err) {
        vite.ssrFixStacktrace(err as Error);
        next(err);
      }
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('/properties/:idOrSlug', (req: Request, res: Response) => {
      const indexPath = path.join(distPath, 'index.html');
      if (fs.existsSync(indexPath)) {
        const rawHtml = fs.readFileSync(indexPath, 'utf-8');
        const injected = injectPropertyMetaTags(rawHtml, req.params.idOrSlug, req);
        res.status(200).set({ 'Content-Type': 'text/html' }).end(injected);
        return;
      }
      res.sendFile(indexPath);
    });
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  // Centralized error handler + persistent error logging
  app.use((err: any, req: Request, res: Response, _next: NextFunction) => {
    console.error('Unhandled server error:', err);
    try {
      db.logError(`${req.method} ${req.originalUrl}`, err?.message || 'Internal server error', err?.stack);
    } catch {
      // ignore logging failures
    }
    res.status(err.status || 500).json({
      error: err.message || 'Internal server error'
    });
  });

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`[Global Real Estate Platform] Server running at http://0.0.0.0:${PORT}`);
  });
}

startServer();
