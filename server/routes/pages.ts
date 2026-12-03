import { Router, Request, Response } from 'express';
import { db } from '../db.ts';
import { authenticateToken, optionalAuth, requirePermission, sanitizePlainText, AuthenticatedRequest } from '../auth.ts';
import type { DynamicPage, BlogPost } from '../../src/types/index.ts';

const router = Router();

function slugify(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^\w\s-]/g, '')
    .replace(/[\s_-]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function sanitizeSafeUrl(value: unknown, maxLen = 500): string {
  const raw = typeof value === 'string' ? value.trim().slice(0, maxLen) : '';
  if (!raw) return '';
  if (raw.startsWith('/')) return raw;
  try {
    const parsed = new URL(raw);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return raw;
    }
  } catch {
    // Reject non-http/relative URLs
  }
  return '';
}

// 1. PUBLIC: List published dynamic pages (for nav & sitemap)
router.get('/public', optionalAuth, (req: AuthenticatedRequest, res: Response): void => {
  const data = db.get();
  const pages = data.dynamicPages
    .filter(p => p.status === 'published' && (p.visibility === 'public' || (p.visibility === 'authenticated' && !!req.user)))
    .sort((a, b) => a.navOrder - b.navOrder);

  res.json({ pages });
});

// 2. PUBLIC: Get dynamic page by slug
router.get('/public/slug/:slug', optionalAuth, (req: AuthenticatedRequest, res: Response): void => {
  const { slug } = req.params;
  const data = db.get();
  const page = data.dynamicPages.find(p => p.slug === slug);

  if (!page) {
    res.status(404).json({ error: 'Page not found' });
    return;
  }

  const isStaff = req.user && ['Super Admin', 'Admin', 'Web Developer', 'Manager', 'Marketer'].includes(req.user.role);
  if ((page.status !== 'published' || page.visibility === 'hidden') && !isStaff) {
    res.status(404).json({ error: 'Page not available' });
    return;
  }
  if (page.visibility === 'authenticated' && !req.user) {
    res.status(401).json({ error: 'Sign in required to view this page' });
    return;
  }

  res.json({ page });
});

// 3. ADMIN: List all pages (all statuses)
router.get('/admin', authenticateToken, requirePermission('pages', 'read'), (_req: AuthenticatedRequest, res: Response): void => {
  const pages = [...db.get().dynamicPages].sort((a, b) => a.navOrder - b.navOrder);
  res.json({ pages });
});

// 4. ADMIN: Create page
router.post('/admin', authenticateToken, requirePermission('pages', 'create'), (req: AuthenticatedRequest, res: Response): void => {
  const user = req.user!;
  const body = req.body;

  if (!body.title) {
    res.status(400).json({ error: 'Page title is required.' });
    return;
  }

  const baseSlug = slugify(body.slug || body.title) || `page-${Date.now()}`;
  const data = db.get();
  let uniqueSlug = baseSlug;
  let counter = 1;
  while (data.dynamicPages.some(p => p.slug === uniqueSlug)) {
    uniqueSlug = `${baseSlug}-${counter++}`;
  }

  const now = new Date().toISOString();
  const newPage: DynamicPage = {
    id: `page-${Date.now()}`,
    title: sanitizePlainText(body.title, 180),
    slug: uniqueSlug,
    status: body.status || 'draft',
    visibility: body.visibility || 'public',
    showInNav: !!body.showInNav,
    navOrder: Number(body.navOrder) || data.dynamicPages.length + 1,
    showHeader: body.showHeader !== false,
    showFooter: body.showFooter !== false,
    layout: body.layout || 'standard',
    seoTitle: sanitizePlainText(body.seoTitle || body.title, 180),
    seoDescription: sanitizePlainText(body.seoDescription || '', 400),
    seoKeywords: sanitizePlainText(body.seoKeywords || '', 300),
    ogTitle: body.ogTitle !== undefined ? sanitizePlainText(body.ogTitle, 180) : undefined,
    ogDescription: body.ogDescription !== undefined ? sanitizePlainText(body.ogDescription, 400) : undefined,
    ogImage: body.ogImage !== undefined ? sanitizeSafeUrl(body.ogImage) : undefined,
    ogType: body.ogType !== undefined ? sanitizePlainText(body.ogType, 40) : undefined,
    canonicalUrl: body.canonicalUrl !== undefined ? sanitizeSafeUrl(body.canonicalUrl) : undefined,
    featuredImage: body.featuredImage || '',
    isDefault: false,
    customConfig: body.customConfig && typeof body.customConfig === 'object' ? body.customConfig : undefined,
    sections: Array.isArray(body.sections) ? body.sections : [],
    createdAt: now,
    updatedAt: now
  };

  db.update(d => {
    d.dynamicPages.push(newPage);
  });

  db.logAudit(user.name, 'CREATE_DYNAMIC_PAGE', 'pages', `Created page /p/${newPage.slug}`, user.id);

  res.status(201).json({ success: true, message: 'Page created successfully.', page: newPage });
});

// 5. ADMIN: Update page
router.put('/admin/:id', authenticateToken, requirePermission('pages', 'update'), (req: AuthenticatedRequest, res: Response): void => {
  const { id } = req.params;
  const updates = req.body;
  const user = req.user!;
  let updated: DynamicPage | undefined;

  db.update(d => {
    const page = d.dynamicPages.find(p => p.id === id);
    if (!page) return;

    if (updates.title !== undefined) page.title = sanitizePlainText(updates.title, 180);
    if (updates.slug !== undefined && !page.isDefault) {
      const cleaned = slugify(updates.slug);
      if (cleaned && !d.dynamicPages.some(other => other.id !== id && other.slug === cleaned)) {
        page.slug = cleaned;
      }
    }
    if (updates.status !== undefined) page.status = updates.status;
    if (updates.visibility !== undefined) page.visibility = updates.visibility;
    if (updates.showInNav !== undefined) page.showInNav = !!updates.showInNav;
    if (updates.navOrder !== undefined) page.navOrder = Number(updates.navOrder);
    if (updates.showHeader !== undefined) page.showHeader = !!updates.showHeader;
    if (updates.showFooter !== undefined) page.showFooter = !!updates.showFooter;
    if (updates.layout !== undefined) page.layout = updates.layout;
    if (updates.seoTitle !== undefined) page.seoTitle = sanitizePlainText(updates.seoTitle, 180);
    if (updates.seoDescription !== undefined) page.seoDescription = sanitizePlainText(updates.seoDescription, 400);
    if (updates.seoKeywords !== undefined) page.seoKeywords = sanitizePlainText(updates.seoKeywords, 300);
    if (updates.ogTitle !== undefined) page.ogTitle = sanitizePlainText(updates.ogTitle, 180);
    if (updates.ogDescription !== undefined) page.ogDescription = sanitizePlainText(updates.ogDescription, 400);
    if (updates.ogImage !== undefined) page.ogImage = sanitizeSafeUrl(updates.ogImage);
    if (updates.ogType !== undefined) page.ogType = sanitizePlainText(updates.ogType, 40);
    if (updates.canonicalUrl !== undefined) page.canonicalUrl = sanitizeSafeUrl(updates.canonicalUrl);
    if (updates.featuredImage !== undefined) page.featuredImage = updates.featuredImage;
    if (updates.customConfig && typeof updates.customConfig === 'object') {
      page.customConfig = {
        ...(page.customConfig || {}),
        ...updates.customConfig
      };
    }
    if (Array.isArray(updates.sections)) page.sections = updates.sections;

    page.updatedAt = new Date().toISOString();
    updated = page;
  });

  if (!updated) {
    res.status(404).json({ error: 'Page not found' });
    return;
  }

  db.logAudit(user.name, 'UPDATE_DYNAMIC_PAGE', 'pages', `Updated page ${updated.title}`, user.id);

  res.json({ success: true, message: 'Page updated successfully.', page: updated });
});

// 6. ADMIN: Duplicate page
router.post('/admin/:id/duplicate', authenticateToken, requirePermission('pages', 'create'), (req: AuthenticatedRequest, res: Response): void => {
  const { id } = req.params;
  const user = req.user!;
  const source = db.get().dynamicPages.find(p => p.id === id);

  if (!source) {
    res.status(404).json({ error: 'Source page not found' });
    return;
  }

  const now = new Date().toISOString();
  const copySlug = `${source.slug}-copy-${Date.now().toString().slice(-4)}`;
  const copy: DynamicPage = {
    ...JSON.parse(JSON.stringify(source)),
    id: `page-${Date.now()}`,
    title: `${source.title} (Copy)`,
    slug: copySlug,
    status: 'draft',
    isDefault: false,
    systemRoute: undefined,
    navOrder: db.get().dynamicPages.length + 1,
    createdAt: now,
    updatedAt: now
  };

  db.update(d => {
    d.dynamicPages.push(copy);
  });

  db.logAudit(user.name, 'DUPLICATE_DYNAMIC_PAGE', 'pages', `Duplicated ${source.title} -> ${copy.title}`, user.id);
  res.status(201).json({ success: true, message: 'Page duplicated as draft.', page: copy });
});

// 7. ADMIN: Reorder pages
router.post('/admin/reorder', authenticateToken, requirePermission('pages', 'update'), (req: AuthenticatedRequest, res: Response): void => {
  const { orderedIds } = req.body as { orderedIds: string[] };
  if (!Array.isArray(orderedIds)) {
    res.status(400).json({ error: 'orderedIds array is required.' });
    return;
  }

  db.update(d => {
    orderedIds.forEach((pid, index) => {
      const p = d.dynamicPages.find(page => page.id === pid);
      if (p) p.navOrder = index + 1;
    });
  });

  res.json({
    success: true,
    pages: [...db.get().dynamicPages].sort((a, b) => a.navOrder - b.navOrder)
  });
});

// 8. ADMIN: Delete page (blocks deleting default system pages)
router.delete('/admin/:id', authenticateToken, requirePermission('pages', 'delete'), (req: AuthenticatedRequest, res: Response): void => {
  const { id } = req.params;
  const user = req.user!;
  const target = db.get().dynamicPages.find(p => p.id === id);

  if (!target) {
    res.status(404).json({ error: 'Page not found' });
    return;
  }
  if (target.isDefault) {
    res.status(400).json({ error: 'Default system pages cannot be deleted; you may unpublish or hide them instead.' });
    return;
  }

  db.update(d => {
    const idx = d.dynamicPages.findIndex(p => p.id === id);
    if (idx !== -1) d.dynamicPages.splice(idx, 1);
  });

  db.logAudit(user.name, 'DELETE_DYNAMIC_PAGE', 'pages', `Deleted page ${target.title}`, user.id);
  res.json({ success: true, message: 'Page deleted successfully.' });
});

// --- BLOG ENDPOINTS ---
router.get('/blog/public', (_req: Request, res: Response): void => {
  const posts = db.get().blogPosts
    .filter(p => p.status === 'published')
    .sort((a, b) => new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime());
  res.json({ posts });
});

router.get('/blog/public/:slug', (req: Request, res: Response): void => {
  const post = db.get().blogPosts.find(p => (p.slug === req.params.slug || p.id === req.params.slug) && p.status === 'published');
  if (!post) {
    res.status(404).json({ error: 'Article not found' });
    return;
  }
  res.json({ post });
});

router.get('/blog/admin', authenticateToken, requirePermission('blog', 'read'), (_req: AuthenticatedRequest, res: Response): void => {
  res.json({ posts: db.get().blogPosts });
});

router.post('/blog/admin', authenticateToken, requirePermission('blog', 'create'), (req: AuthenticatedRequest, res: Response): void => {
  const user = req.user!;
  const b = req.body;
  if (!b.title || !b.content) {
    res.status(400).json({ error: 'Title and article content are required.' });
    return;
  }
  const slug = slugify(b.slug || b.title) || `post-${Date.now()}`;
  const now = new Date().toISOString();
  const post: BlogPost = {
    id: `blog-${Date.now()}`,
    title: sanitizePlainText(b.title, 200),
    slug: `${slug}-${Date.now().toString().slice(-3)}`,
    excerpt: sanitizePlainText(b.excerpt || b.content.slice(0, 180), 400),
    content: sanitizePlainText(b.content, 20000),
    coverImage: b.coverImage || '',
    category: sanitizePlainText(b.category || 'Market Intelligence', 60),
    tags: Array.isArray(b.tags) ? b.tags : [],
    authorId: user.id,
    authorName: user.name,
    status: b.status === 'published' ? 'published' : 'draft',
    publishedAt: now,
    updatedAt: now
  };
  db.update(d => d.blogPosts.unshift(post));
  db.logAudit(user.name, 'CREATE_BLOG_POST', 'blog', `Created article ${post.title}`, user.id);
  res.status(201).json({ success: true, post });
});

router.put('/blog/admin/:id', authenticateToken, requirePermission('blog', 'update'), (req: AuthenticatedRequest, res: Response): void => {
  let updated: BlogPost | undefined;
  db.update(d => {
    const post = d.blogPosts.find(p => p.id === req.params.id);
    if (!post) return;
    Object.assign(post, req.body);
    post.updatedAt = new Date().toISOString();
    updated = post;
  });
  if (!updated) {
    res.status(404).json({ error: 'Blog post not found' });
    return;
  }
  res.json({ success: true, post: updated });
});

router.delete('/blog/admin/:id', authenticateToken, requirePermission('blog', 'delete'), (req: AuthenticatedRequest, res: Response): void => {
  let removed = false;
  db.update(d => {
    const idx = d.blogPosts.findIndex(p => p.id === req.params.id);
    if (idx !== -1) {
      d.blogPosts.splice(idx, 1);
      removed = true;
    }
  });
  if (!removed) {
    res.status(404).json({ error: 'Blog post not found' });
    return;
  }
  res.json({ success: true, message: 'Blog post deleted.' });
});

export default router;
