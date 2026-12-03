import { Router, Response } from 'express';
import multer from 'multer';
import path from 'path';
import fs from 'fs';
import { authenticateToken, AuthenticatedRequest } from '../auth.ts';

const router = Router();

const PUBLIC_UPLOADS_DIR = path.resolve(process.cwd(), 'uploads/properties');
const PRIVATE_UPLOADS_DIR = path.resolve(process.cwd(), 'uploads/private');

if (!fs.existsSync(PUBLIC_UPLOADS_DIR)) {
  fs.mkdirSync(PUBLIC_UPLOADS_DIR, { recursive: true });
}
if (!fs.existsSync(PRIVATE_UPLOADS_DIR)) {
  fs.mkdirSync(PRIVATE_UPLOADS_DIR, { recursive: true });
}

// Multer storage for public property images and videos
const publicStorage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    cb(null, PUBLIC_UPLOADS_DIR);
  },
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const sanitized = file.originalname
      .replace(/[^a-zA-Z0-9.-]/g, '_')
      .substring(0, 40);
    const unique = `${Date.now()}-${Math.random().toString(36).substring(2, 8)}-${sanitized}`;
    cb(null, `${unique}${ext}`);
  }
});

// Multer storage for private identity / legal / HR documents
const privateStorage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    cb(null, PRIVATE_UPLOADS_DIR);
  },
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const unique = `priv-${Date.now()}-${Math.random().toString(36).substring(2, 8)}${ext}`;
    cb(null, unique);
  }
});

const ALLOWED_PUBLIC_EXTENSIONS = ['.jpg', '.jpeg', '.png', '.webp', '.avif', '.gif', '.mp4', '.webm', '.mov'];
const ALLOWED_PRIVATE_EXTENSIONS = ['.pdf', '.jpg', '.jpeg', '.png', '.doc', '.docx', '.csv'];

const publicFileFilter = (_req: any, file: Express.Multer.File, cb: multer.FileFilterCallback) => {
  const ext = path.extname(file.originalname).toLowerCase();
  if (ALLOWED_PUBLIC_EXTENSIONS.includes(ext)) {
    cb(null, true);
  } else {
    cb(new Error(`Unsupported file type: ${ext}. Allowed: ${ALLOWED_PUBLIC_EXTENSIONS.join(', ')}`));
  }
};

const privateFileFilter = (_req: any, file: Express.Multer.File, cb: multer.FileFilterCallback) => {
  const ext = path.extname(file.originalname).toLowerCase();
  if (ALLOWED_PRIVATE_EXTENSIONS.includes(ext)) {
    cb(null, true);
  } else {
    cb(new Error(`Unsupported file type: ${ext}. Allowed: ${ALLOWED_PRIVATE_EXTENSIONS.join(', ')}`));
  }
};

// Max 50MB for property media (video and hi-res photos)
const uploadPublic = multer({
  storage: publicStorage,
  limits: { fileSize: 50 * 1024 * 1024 },
  fileFilter: publicFileFilter
});

// Max 20MB for private legal/HR documents
const uploadPrivate = multer({
  storage: privateStorage,
  limits: { fileSize: 20 * 1024 * 1024 },
  fileFilter: privateFileFilter
});

// Upload single or multiple property media (images/videos)
router.post('/property-media', authenticateToken, (req: AuthenticatedRequest, res: Response): void => {
  uploadPublic.array('media', 12)(req, res, (err) => {
    if (err) {
      res.status(400).json({ error: err.message || 'File upload failed' });
      return;
    }

    const files = req.files as Express.Multer.File[];
    if (!files || files.length === 0) {
      res.status(400).json({ error: 'No files provided for upload' });
      return;
    }

    const uploaded = files.map((f, idx) => {
      const isVideo = ['.mp4', '.webm', '.mov'].includes(path.extname(f.originalname).toLowerCase());
      const publicUrl = `/uploads/properties/${f.filename}`;
      return {
        id: `media-${Date.now()}-${idx}`,
        url: publicUrl,
        filename: f.filename,
        originalName: f.originalname,
        size: f.size,
        mimetype: f.mimetype,
        isVideo,
        caption: '',
        altText: f.originalname.replace(path.extname(f.originalname), ''),
        order: idx + 1
      };
    });

    res.json({
      success: true,
      message: `Successfully uploaded ${uploaded.length} file(s)`,
      files: uploaded
    });
  });
});

// Upload private identity / legal document (restricted access)
router.post('/private-document', authenticateToken, (req: AuthenticatedRequest, res: Response): void => {
  uploadPrivate.single('document')(req, res, (err) => {
    if (err) {
      res.status(400).json({ error: err.message || 'Private document upload failed' });
      return;
    }

    const file = req.file;
    if (!file) {
      res.status(400).json({ error: 'No document file uploaded' });
      return;
    }

    const secureUrl = `/api/private-files/${file.filename}`;
    res.json({
      success: true,
      message: 'Private document uploaded securely and stored outside public access.',
      file: {
        id: `doc-${Date.now()}`,
        secureUrl,
        filename: file.filename,
        originalName: file.originalname,
        size: file.size,
        uploadedAt: new Date().toISOString()
      }
    });
  });
});

export default router;
