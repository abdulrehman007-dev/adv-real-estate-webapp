import { Router, Request, Response } from 'express';
import multer from 'multer';
import path from 'path';
import fs from 'fs';
import { db } from '../db.ts';
import { authenticateToken, requirePermission, isSafeExternalUrl, AuthenticatedRequest } from '../auth.ts';
import type { MediaLibraryItem } from '../../src/types/index.ts';

const router = Router();
const MEDIA_DIR = path.resolve(process.cwd(), 'uploads/properties');

if (!fs.existsSync(MEDIA_DIR)) {
  fs.mkdirSync(MEDIA_DIR, { recursive: true });
}

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, MEDIA_DIR),
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const base = path.basename(file.originalname, ext).replace(/[^a-zA-Z0-9.-]/g, '_').slice(0, 40);
    cb(null, `${Date.now()}-${Math.random().toString(36).slice(2, 7)}-${base}${ext}`);
  }
});

const ALLOWED_EXTENSIONS = ['.jpg', '.jpeg', '.png', '.webp', '.avif', '.gif', '.mp4', '.webm', '.mov', '.pdf', '.doc', '.docx'];

const upload = multer({
  storage,
  limits: { fileSize: 50 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (ALLOWED_EXTENSIONS.includes(ext)) {
      cb(null, true);
    } else {
      cb(new Error(`Unsupported file extension: ${ext}`));
    }
  }
});

// 1. ADMIN / AGENT: List media library items
router.get('/', authenticateToken, requirePermission('media', 'read'), (req: AuthenticatedRequest, res: Response): void => {
  const { folder, type, search } = req.query;
  let items = [...db.get().mediaLibrary];

  if (folder && folder !== 'all') {
    items = items.filter(i => i.folder === folder);
  }
  if (type && type !== 'all') {
    items = items.filter(i => i.mediaType === type);
  }
  if (search) {
    const q = String(search).toLowerCase();
    items = items.filter(
      i => i.originalName.toLowerCase().includes(q) || (i.altText && i.altText.toLowerCase().includes(q))
    );
  }

  const folders = Array.from(new Set(['general', 'properties', 'pages', 'branding', 'documents', ...db.get().mediaLibrary.map(m => m.folder)]));
  res.json({ items, folders });
});

// 2. ADMIN / AGENT: Upload files to Media Library
router.post('/upload', authenticateToken, requirePermission('media', 'create'), (req: AuthenticatedRequest, res: Response): void => {
  upload.array('files', 12)(req, res, (err) => {
    if (err) {
      res.status(400).json({ error: err.message || 'Upload failed' });
      return;
    }
    const files = req.files as Express.Multer.File[];
    if (!files || files.length === 0) {
      res.status(400).json({ error: 'No files uploaded' });
      return;
    }

    const folder = String(req.body.folder || 'general').replace(/[^a-zA-Z0-9_-]/g, '') || 'general';
    const user = req.user!;
    const createdItems: MediaLibraryItem[] = [];

    db.update(d => {
      files.forEach((f, idx) => {
        const ext = path.extname(f.originalname).toLowerCase();
        const mediaType: MediaLibraryItem['mediaType'] =
          ['.mp4', '.webm', '.mov'].includes(ext) ? 'video'
            : ['.pdf', '.doc', '.docx'].includes(ext) ? 'document'
              : 'image';

        const item: MediaLibraryItem = {
          id: `med-${Date.now()}-${idx}`,
          filename: f.filename,
          originalName: f.originalname,
          url: `/uploads/properties/${f.filename}`,
          mediaType,
          folder,
          size: f.size,
          mimetype: f.mimetype,
          altText: path.basename(f.originalname, ext),
          uploadedById: user.id,
          uploadedByName: user.name,
          createdAt: new Date().toISOString()
        };
        d.mediaLibrary.unshift(item);
        createdItems.push(item);
      });
    });

    db.logAudit(user.name, 'UPLOAD_MEDIA', 'media', `Uploaded ${createdItems.length} media file(s) to '${folder}'`, user.id);

    res.status(201).json({
      success: true,
      message: `Uploaded ${createdItems.length} file(s) to media library.`,
      items: createdItems
    });
  });
});

// 3. ADMIN: Register external URL into media library
router.post('/register-url', authenticateToken, requirePermission('media', 'create'), (req: AuthenticatedRequest, res: Response): void => {
  const { url, originalName, mediaType, folder, altText } = req.body;
  if (!url || !isSafeExternalUrl(url)) {
    res.status(400).json({ error: 'A valid public HTTP/HTTPS URL is required.' });
    return;
  }
  const user = req.user!;
  const item: MediaLibraryItem = {
    id: `med-${Date.now()}`,
    filename: path.basename(new URL(url).pathname) || 'external-asset',
    originalName: originalName || 'External Media Asset',
    url,
    mediaType: mediaType || 'image',
    folder: folder || 'general',
    size: 0,
    mimetype: mediaType === 'video' ? 'video/mp4' : 'image/jpeg',
    altText: altText || originalName || '',
    uploadedById: user.id,
    uploadedByName: user.name,
    createdAt: new Date().toISOString()
  };

  db.update(d => d.mediaLibrary.unshift(item));
  res.status(201).json({ success: true, item });
});

// 4. ADMIN: Update metadata or folder
router.put('/:id', authenticateToken, requirePermission('media', 'update'), (req: AuthenticatedRequest, res: Response): void => {
  const { altText, folder, originalName } = req.body;
  let updated: MediaLibraryItem | undefined;
  db.update(d => {
    const item = d.mediaLibrary.find(i => i.id === req.params.id);
    if (!item) return;
    if (altText !== undefined) item.altText = String(altText);
    if (folder !== undefined) item.folder = String(folder);
    if (originalName !== undefined) item.originalName = String(originalName);
    updated = item;
  });
  if (!updated) {
    res.status(404).json({ error: 'Media item not found' });
    return;
  }
  res.json({ success: true, item: updated });
});

// 5. ADMIN: Delete media item (also removes local file if in uploads/properties)
router.delete('/:id', authenticateToken, requirePermission('media', 'delete'), (req: AuthenticatedRequest, res: Response): void => {
  const target = db.get().mediaLibrary.find(i => i.id === req.params.id);
  if (!target) {
    res.status(404).json({ error: 'Media item not found' });
    return;
  }

  if (target.url.startsWith('/uploads/properties/')) {
    const safeName = path.basename(target.url);
    const fullPath = path.resolve(MEDIA_DIR, safeName);
    if (fullPath.startsWith(MEDIA_DIR + path.sep) && fs.existsSync(fullPath)) {
      try {
        fs.unlinkSync(fullPath);
      } catch {
        // ignore fs unlink errors
      }
    }
  }

  db.update(d => {
    const idx = d.mediaLibrary.findIndex(i => i.id === req.params.id);
    if (idx !== -1) d.mediaLibrary.splice(idx, 1);
  });

  db.logAudit(req.user!.name, 'DELETE_MEDIA', 'media', `Deleted media ${target.originalName}`, req.user!.id);
  res.json({ success: true, message: 'Media file deleted.' });
});

// 6. PUBLIC: Safe Image Proxy -> Base64 Data URL (Used by PDF Brochure Generator to avoid canvas CORS taint)
router.get('/image-base64', async (req: Request, res: Response): Promise<void> => {
  const rawUrl = String(req.query.url || '').trim();
  if (!rawUrl) {
    res.status(400).json({ error: 'Image URL is required.' });
    return;
  }

  try {
    // Handle local uploaded files directly from disk with strict path confinement
    if (rawUrl.startsWith('/uploads/properties/')) {
      const safeName = path.basename(rawUrl);
      const localPath = path.resolve(MEDIA_DIR, safeName);
      if (!localPath.startsWith(MEDIA_DIR + path.sep) || !fs.existsSync(localPath)) {
        res.status(404).json({ error: 'Local image not found.' });
        return;
      }
      const ext = path.extname(safeName).toLowerCase().replace('.', '');
      const mime = ext === 'png' ? 'image/png' : ext === 'webp' ? 'image/webp' : 'image/jpeg';
      const buf = fs.readFileSync(localPath);
      res.json({ dataUrl: `data:${mime};base64,${buf.toString('base64')}`, mime });
      return;
    }

    if (!isSafeExternalUrl(rawUrl)) {
      res.status(400).json({ error: 'Invalid or disallowed image URL.' });
      return;
    }

    const response = await fetch(rawUrl, { signal: AbortSignal.timeout(6000) });
    if (!response.ok) {
      res.status(502).json({ error: `Failed to retrieve image (${response.status})` });
      return;
    }
    const contentType = response.headers.get('content-type') || 'image/jpeg';
    if (!contentType.startsWith('image/')) {
      res.status(400).json({ error: 'Target resource is not an image.' });
      return;
    }
    const arrayBuffer = await response.arrayBuffer();
    if (arrayBuffer.byteLength > 10 * 1024 * 1024) {
      res.status(413).json({ error: 'Image exceeds brochure limit.' });
      return;
    }
    const base64 = Buffer.from(arrayBuffer).toString('base64');
    res.json({ dataUrl: `data:${contentType};base64,${base64}`, mime: contentType });
  } catch (err: any) {
    res.status(502).json({ error: err?.message || 'Unable to process image for brochure.' });
  }
});

export default router;
