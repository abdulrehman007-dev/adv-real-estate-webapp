import { Request, Response, NextFunction } from 'express';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import jwt from 'jsonwebtoken';
import { db } from './db.ts';
import type { User, RoleDefinition, DataScope } from '../src/types/index.ts';

function getJwtSecret(): string {
  if (process.env.JWT_SECRET && process.env.JWT_SECRET.trim().length >= 16) {
    return process.env.JWT_SECRET.trim();
  }
  const secretFile = path.resolve(process.cwd(), 'data', '.jwt-secret');
  try {
    if (fs.existsSync(secretFile)) {
      const existing = fs.readFileSync(secretFile, 'utf-8').trim();
      if (existing.length >= 32) return existing;
    }
    const dir = path.dirname(secretFile);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    const generated = crypto.randomBytes(48).toString('hex');
    fs.writeFileSync(secretFile, generated, { mode: 0o600 });
    return generated;
  } catch {
    return crypto.randomBytes(48).toString('hex');
  }
}

const JWT_SECRET = getJwtSecret();
const LOCATION_PRIVACY_SEED = crypto
  .createHmac('sha256', JWT_SECRET)
  .update('rea-location-privacy-v1')
  .digest('hex');

export function getLocationPrivacySeed(): string {
  return LOCATION_PRIVACY_SEED;
}

export interface AuthenticatedRequest extends Request {
  user?: User;
  roleDefinition?: RoleDefinition;
}

export function generateToken(user: User): string {
  return jwt.sign(
    {
      id: user.id,
      email: user.email,
      role: user.role,
      name: user.name
    },
    JWT_SECRET,
    { expiresIn: '7d' }
  );
}

export function resolveUserRole(user: User): RoleDefinition | undefined {
  const currentData = db.get();
  let roleDef: RoleDefinition | undefined;
  if (user.customRoleId) {
    roleDef = currentData.roles.find(r => r.id === user.customRoleId);
  }
  if (!roleDef) {
    roleDef = currentData.roles.find(r => r.name.toLowerCase() === user.role.toLowerCase());
  }
  return roleDef;
}

export function getUserDataScope(user: User): DataScope {
  if (user.role === 'Super Admin') return 'all';
  const roleDef = resolveUserRole(user);
  return roleDef?.dataScope || 'all';
}

export function sanitizePlainText(input: unknown, maxLen = 5000): string {
  if (typeof input !== 'string') return '';
  return input
    .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, '')
    .replace(/on\w+\s*=\s*(['"]).*?\1/gi, '')
    .replace(/javascript:/gi, '')
    .trim()
    .slice(0, maxLen);
}

export function isSafeExternalUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return false;
    const host = parsed.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '0.0.0.0' ||
      host === '::1' ||
      host.startsWith('10.') ||
      host.startsWith('192.168.') ||
      host.startsWith('169.254.') ||
      /^172\.(1[6-9]|2\d|3[0-1])\./.test(host) ||
      host.endsWith('.local') ||
      host.endsWith('.internal')
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

export function authenticateToken(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.startsWith('Bearer ') ? authHeader.substring(7) : null;

  if (!token) {
    res.status(401).json({ error: 'Authentication required. No token provided.' });
    return;
  }

  try {
    const payload = jwt.verify(token, JWT_SECRET) as { id: string; email: string; role: string; name: string };
    const currentData = db.get();
    const user = currentData.users.find(u => u.id === payload.id);

    if (!user) {
      res.status(401).json({ error: 'User account no longer exists.' });
      return;
    }

    if (!user.isActive) {
      res.status(403).json({ error: 'User account has been deactivated. Please contact an administrator.' });
      return;
    }

    const roleDef = resolveUserRole(user as User);
    if (user.role !== 'Super Admin' && roleDef && roleDef.isActive === false) {
      res.status(403).json({ error: 'Assigned role has been deactivated. Please contact an administrator.' });
      return;
    }

    const { passwordHash, ...safeUser } = user;
    req.user = safeUser as User;
    req.roleDefinition = roleDef;
    next();
  } catch {
    res.status(401).json({ error: 'Invalid or expired authentication session.' });
  }
}

export function optionalAuth(req: AuthenticatedRequest, _res: Response, next: NextFunction): void {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.startsWith('Bearer ') ? authHeader.substring(7) : null;

  if (!token) {
    next();
    return;
  }

  try {
    const payload = jwt.verify(token, JWT_SECRET) as { id: string };
    const currentData = db.get();
    const user = currentData.users.find(u => u.id === payload.id);
    if (user && user.isActive) {
      const { passwordHash, ...safeUser } = user;
      req.user = safeUser as User;
      req.roleDefinition = resolveUserRole(safeUser as User);
    }
  } catch {
    // Ignore invalid token in optional auth
  }
  next();
}

export function requireSuperAdmin(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  if (!req.user) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }
  if (req.user.role !== 'Super Admin') {
    res.status(403).json({ error: 'Forbidden: Super Admin access required.' });
    return;
  }
  next();
}

export function userHasPermission(user: User, module: string, action: string): boolean {
  if (user.role === 'Super Admin') return true;
  const roleDef = resolveUserRole(user);
  if (!roleDef || roleDef.isActive === false) return false;
  const modPerm = roleDef.permissions.find(p => p.module === module);
  if (!modPerm) return false;
  return modPerm.actions.includes(action as any) || modPerm.actions.includes('manage' as any);
}

export function requirePermission(module: string, action: string) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({ error: 'Authentication required' });
      return;
    }

    if (req.user.role === 'Super Admin') {
      next();
      return;
    }

    const roleDef = req.roleDefinition || resolveUserRole(req.user);

    if (!roleDef) {
      res.status(403).json({ error: `Permission denied: Role '${req.user.role}' has no defined permission schema.` });
      return;
    }

    if (roleDef.isActive === false) {
      res.status(403).json({ error: `Permission denied: Role '${roleDef.name}' is currently inactive.` });
      return;
    }

    const modPerm = roleDef.permissions.find(p => p.module === module);
    if (!modPerm) {
      res.status(403).json({ error: `Permission denied: No access to module '${module}'.` });
      return;
    }

    const hasAction = modPerm.actions.includes(action as any) || modPerm.actions.includes('manage' as any);
    if (!hasAction) {
      res.status(403).json({ error: `Permission denied: Action '${action}' not permitted on '${module}'.` });
      return;
    }

    next();
  };
}
