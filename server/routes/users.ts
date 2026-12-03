import { Router, Response } from 'express';
import bcrypt from 'bcryptjs';
import { db } from '../db.ts';
import { authenticateToken, requirePermission, requireSuperAdmin, sanitizePlainText, AuthenticatedRequest } from '../auth.ts';
import type { RoleDefinition, RolePermission, DataScope, DashboardAccessType } from '../../src/types/index.ts';

const router = Router();

// 1. List users + roles with assigned user counts
router.get('/', authenticateToken, requirePermission('users', 'read'), (_req: AuthenticatedRequest, res: Response): void => {
  const data = db.get();
  const safeUsers = data.users.map(({ passwordHash: _, ...u }) => u);
  const rolesWithCounts = data.roles.map(r => ({
    ...r,
    assignedUsersCount: data.users.filter(u => u.customRoleId === r.id || u.role.toLowerCase() === r.name.toLowerCase()).length
  }));
  res.json({
    users: safeUsers,
    roles: rolesWithCounts
  });
});

// 2. Create staff user
router.post('/', authenticateToken, requirePermission('users', 'create'), (req: AuthenticatedRequest, res: Response): void => {
  const { name, email, password, phone, whatsappNumber, role, customRoleId, department, designation, bio } = req.body;
  const currentUser = req.user!;

  if (!name || !email || !password || !role) {
    res.status(400).json({ error: 'Name, email, password, and role are required.' });
    return;
  }

  if (String(password).length < 8) {
    res.status(400).json({ error: 'Password must be at least 8 characters long.' });
    return;
  }

  if (role === 'Super Admin' && currentUser.role !== 'Super Admin') {
    res.status(403).json({ error: 'Only an active Super Admin can create a Super Admin user.' });
    return;
  }

  const normalizedEmail = String(email).toLowerCase().trim();
  const data = db.get();

  if (data.users.some(u => u.email.toLowerCase() === normalizedEmail)) {
    res.status(400).json({ error: 'A user with this email address already exists.' });
    return;
  }

  const salt = bcrypt.genSaltSync(10);
  const passwordHash = bcrypt.hashSync(String(password), salt);

  const newUser = {
    id: `usr-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
    name: sanitizePlainText(name, 120),
    email: normalizedEmail,
    phone: phone ? sanitizePlainText(phone, 40) : '',
    whatsappNumber: whatsappNumber ? sanitizePlainText(whatsappNumber, 40) : '',
    role,
    customRoleId: customRoleId || undefined,
    isActive: true,
    department: department || 'General',
    designation: designation ? sanitizePlainText(designation, 120) : role,
    bio: bio ? sanitizePlainText(bio, 1000) : '',
    preferredCurrency: data.companySettings.defaultCurrency || 'USD',
    preferredLanguage: data.companySettings.language || 'en',
    preferredUnit: data.companySettings.measurementUnit || 'sqm',
    savedPropertyIds: [],
    createdAt: new Date().toISOString(),
    passwordHash
  };

  db.update(d => {
    d.users.push(newUser);
  });

  db.logAudit(currentUser.name, 'CREATE_STAFF_USER', 'users', `Created user ${newUser.name} with role ${role}`, currentUser.id);

  const { passwordHash: _, ...safeUser } = newUser;
  res.status(201).json({
    success: true,
    message: 'User created successfully.',
    user: safeUser
  });
});

// 3. Update staff user
router.put('/:id', authenticateToken, requirePermission('users', 'update'), (req: AuthenticatedRequest, res: Response): void => {
  const { id } = req.params;
  const { name, email, phone, whatsappNumber, role, customRoleId, isActive, department, designation, bio, newPassword } = req.body;
  const currentUser = req.user!;

  const data = db.get();
  const targetUser = data.users.find(u => u.id === id);

  if (!targetUser) {
    res.status(404).json({ error: 'User not found' });
    return;
  }

  if (role === 'Super Admin' && currentUser.role !== 'Super Admin') {
    res.status(403).json({ error: 'Only an active Super Admin can assign the Super Admin role.' });
    return;
  }

  const activeSuperAdmins = data.users.filter(u => u.role === 'Super Admin' && u.isActive);
  const isTargetCurrentSuperAdmin = targetUser.role === 'Super Admin' && targetUser.isActive;

  if (isTargetCurrentSuperAdmin && activeSuperAdmins.length === 1) {
    if (role && role !== 'Super Admin') {
      res.status(400).json({ error: 'Cannot change the role of the last active Super Admin. Create another Super Admin first.' });
      return;
    }
    if (isActive === false) {
      res.status(400).json({ error: 'Cannot deactivate the last active Super Admin.' });
      return;
    }
  }

  db.update(d => {
    const u = d.users.find(user => user.id === id);
    if (!u) return;

    if (name) u.name = sanitizePlainText(name, 120);
    if (email) u.email = String(email).toLowerCase().trim();
    if (phone !== undefined) u.phone = sanitizePlainText(phone, 40);
    if (whatsappNumber !== undefined) u.whatsappNumber = sanitizePlainText(whatsappNumber, 40);
    if (role) u.role = role;
    if (customRoleId !== undefined) u.customRoleId = customRoleId;
    if (isActive !== undefined) u.isActive = !!isActive;
    if (department) u.department = department;
    if (designation !== undefined) u.designation = sanitizePlainText(designation, 120);
    if (bio !== undefined) u.bio = sanitizePlainText(bio, 1000);

    if (newPassword && String(newPassword).length >= 8) {
      u.passwordHash = bcrypt.hashSync(String(newPassword), 10);
    }
  });

  db.logAudit(currentUser.name, 'UPDATE_USER', 'users', `Updated user ${targetUser.email}`, currentUser.id);

  const updated = db.get().users.find(u => u.id === id);
  const { passwordHash: _, ...safeUser } = updated!;

  res.json({
    success: true,
    message: 'User updated successfully.',
    user: safeUser
  });
});

// 4. Delete staff user (Guarded)
router.delete('/:id', authenticateToken, requirePermission('users', 'delete'), (req: AuthenticatedRequest, res: Response): void => {
  const { id } = req.params;
  const currentUser = req.user!;
  const data = db.get();
  const target = data.users.find(u => u.id === id);

  if (!target) {
    res.status(404).json({ error: 'User not found' });
    return;
  }

  if (target.role === 'Super Admin' && currentUser.role !== 'Super Admin') {
    res.status(403).json({ error: 'Only a Super Admin can delete a Super Admin account.' });
    return;
  }

  const activeSuperAdmins = data.users.filter(u => u.role === 'Super Admin' && u.isActive);
  if (target.role === 'Super Admin' && activeSuperAdmins.length <= 1) {
    res.status(400).json({ error: 'Action blocked: Cannot delete the last active Super Admin.' });
    return;
  }

  db.update(d => {
    const idx = d.users.findIndex(u => u.id === id);
    if (idx !== -1) d.users.splice(idx, 1);
  });

  db.logAudit(currentUser.name, 'DELETE_USER', 'users', `Deleted user ${target.email} (${target.role})`, currentUser.id);

  res.json({
    success: true,
    message: 'User removed successfully.'
  });
});

// --- DYNAMIC ROLES & PERMISSIONS ENDPOINTS ---

router.get('/roles/list', authenticateToken, requirePermission('users', 'read'), (_req: AuthenticatedRequest, res: Response): void => {
  const data = db.get();
  const roles = data.roles.map(r => ({
    ...r,
    assignedUsersCount: data.users.filter(u => u.customRoleId === r.id || u.role.toLowerCase() === r.name.toLowerCase()).length
  }));
  res.json({ roles });
});

router.post('/roles/custom', authenticateToken, requireSuperAdmin, (req: AuthenticatedRequest, res: Response): void => {
  const { name, description, permissions, dataScope, dashboardAccess, assignedPages, isActive } = req.body as {
    name: string;
    description: string;
    permissions: RolePermission[];
    dataScope?: DataScope;
    dashboardAccess?: DashboardAccessType;
    assignedPages?: string[];
    isActive?: boolean;
  };

  if (!name || !Array.isArray(permissions)) {
    res.status(400).json({ error: 'Role name and permissions list are required.' });
    return;
  }

  const trimmedName = sanitizePlainText(name, 80);
  if (db.get().roles.some(r => r.name.toLowerCase() === trimmedName.toLowerCase())) {
    res.status(400).json({ error: `A role named '${trimmedName}' already exists.` });
    return;
  }

  const newRole: RoleDefinition = {
    id: `role-custom-${Date.now()}`,
    name: trimmedName,
    description: description ? sanitizePlainText(description, 400) : 'Custom role with defined permissions.',
    isSystem: false,
    isActive: isActive !== false,
    dataScope: dataScope || 'all',
    dashboardAccess: dashboardAccess || 'admin',
    assignedPages: Array.isArray(assignedPages) ? assignedPages : ['/admin'],
    permissions
  };

  db.update(d => {
    d.roles.push(newRole);
  });

  db.logAudit(req.user!.name, 'CREATE_CUSTOM_ROLE', 'users', `Created custom role: ${newRole.name}`, req.user!.id);

  res.status(201).json({
    success: true,
    message: `Custom role '${newRole.name}' created successfully.`,
    role: newRole
  });
});

// Clone existing role
router.post('/roles/:id/clone', authenticateToken, requireSuperAdmin, (req: AuthenticatedRequest, res: Response): void => {
  const source = db.get().roles.find(r => r.id === req.params.id);
  if (!source) {
    res.status(404).json({ error: 'Source role not found' });
    return;
  }

  const cloned: RoleDefinition = {
    ...JSON.parse(JSON.stringify(source)),
    id: `role-custom-${Date.now()}`,
    name: `${source.name} Copy`,
    isSystem: false,
    isActive: true
  };

  db.update(d => {
    d.roles.push(cloned);
  });

  db.logAudit(req.user!.name, 'CLONE_ROLE', 'users', `Cloned role ${source.name} -> ${cloned.name}`, req.user!.id);

  res.status(201).json({
    success: true,
    message: `Cloned '${source.name}' into '${cloned.name}'.`,
    role: cloned
  });
});

// Update role permissions & settings
router.put('/roles/:id', authenticateToken, requireSuperAdmin, (req: AuthenticatedRequest, res: Response): void => {
  const { id } = req.params;
  const { name, description, permissions, isActive, dataScope, dashboardAccess, assignedPages } = req.body;

  const existing = db.get().roles.find(r => r.id === id);
  if (!existing) {
    res.status(404).json({ error: 'Role not found' });
    return;
  }

  // Prevent locking out Super Admin role
  if (existing.id === 'role-super-admin') {
    if (isActive === false) {
      res.status(400).json({ error: 'The Super Admin role cannot be deactivated.' });
      return;
    }
    if (name && name.trim() !== 'Super Admin') {
      res.status(400).json({ error: 'The Super Admin system role cannot be renamed.' });
      return;
    }
  }

  let updatedRole: RoleDefinition | undefined;

  db.update(d => {
    const r = d.roles.find(role => role.id === id);
    if (!r) return;

    if (name && !r.isSystem) r.name = sanitizePlainText(name, 80);
    if (description !== undefined) r.description = sanitizePlainText(description, 400);
    if (Array.isArray(permissions) && r.id !== 'role-super-admin') r.permissions = permissions;
    if (isActive !== undefined && r.id !== 'role-super-admin') r.isActive = !!isActive;
    if (dataScope && r.id !== 'role-super-admin') r.dataScope = dataScope;
    if (dashboardAccess && r.id !== 'role-super-admin') r.dashboardAccess = dashboardAccess;
    if (Array.isArray(assignedPages)) r.assignedPages = assignedPages;
    updatedRole = r;
  });

  db.logAudit(req.user!.name, 'UPDATE_ROLE_PERMISSIONS', 'users', `Updated permissions for role ${updatedRole!.name}`, req.user!.id);

  res.json({
    success: true,
    message: 'Role permissions updated successfully.',
    role: updatedRole
  });
});

// Toggle role status
router.patch('/roles/:id/status', authenticateToken, requireSuperAdmin, (req: AuthenticatedRequest, res: Response): void => {
  const { id } = req.params;
  const { isActive } = req.body;

  if (id === 'role-super-admin') {
    res.status(400).json({ error: 'The Super Admin role cannot be deactivated.' });
    return;
  }

  let updatedRole: RoleDefinition | undefined;
  db.update(d => {
    const r = d.roles.find(role => role.id === id);
    if (!r) return;
    r.isActive = !!isActive;
    updatedRole = r;
  });

  if (!updatedRole) {
    res.status(404).json({ error: 'Role not found' });
    return;
  }

  db.logAudit(req.user!.name, 'TOGGLE_ROLE_STATUS', 'users', `Set role ${updatedRole.name} active=${updatedRole.isActive}`, req.user!.id);
  res.json({ success: true, role: updatedRole });
});

// Delete custom role
router.delete('/roles/:id', authenticateToken, requireSuperAdmin, (req: AuthenticatedRequest, res: Response): void => {
  const { id } = req.params;
  const data = db.get();
  const role = data.roles.find(r => r.id === id);

  if (!role) {
    res.status(404).json({ error: 'Role not found' });
    return;
  }

  if (role.isSystem) {
    res.status(400).json({ error: 'System built-in roles cannot be deleted.' });
    return;
  }

  const assignedUsers = data.users.filter(u => u.customRoleId === id || u.role === role.name);
  if (assignedUsers.length > 0) {
    res.status(400).json({ error: `Cannot delete role '${role.name}'. It is currently assigned to ${assignedUsers.length} user(s). Reassign them first.` });
    return;
  }

  db.update(d => {
    const idx = d.roles.findIndex(r => r.id === id);
    if (idx !== -1) d.roles.splice(idx, 1);
  });

  db.logAudit(req.user!.name, 'DELETE_CUSTOM_ROLE', 'users', `Deleted custom role: ${role.name}`, req.user!.id);

  res.json({
    success: true,
    message: `Role '${role.name}' was removed.`
  });
});

export default router;
