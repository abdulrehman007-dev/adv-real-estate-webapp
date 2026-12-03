import { Router, Request, Response } from 'express';
import bcrypt from 'bcryptjs';
import { db } from '../db.ts';
import { generateToken, authenticateToken, optionalAuth, sanitizePlainText, AuthenticatedRequest } from '../auth.ts';
import { sanitizePropertyForViewer } from '../lib/propertyPrivacy.ts';

const router = Router();

// Login
router.post('/login', (req: Request, res: Response): void => {
  const { email, password } = req.body;
  if (!email || !password) {
    res.status(400).json({ error: 'Email and password are required.' });
    return;
  }

  const data = db.get();
  const user = data.users.find(u => u.email.toLowerCase() === String(email).toLowerCase().trim());

  if (!user) {
    res.status(401).json({ error: 'Invalid email or password.' });
    return;
  }

  if (!user.isActive) {
    res.status(403).json({ error: 'Account has been deactivated. Please contact support.' });
    return;
  }

  const valid = bcrypt.compareSync(String(password), user.passwordHash);
  if (!valid) {
    res.status(401).json({ error: 'Invalid email or password.' });
    return;
  }

  db.update(d => {
    const target = d.users.find(u => u.id === user.id);
    if (target) {
      target.lastLogin = new Date().toISOString();
    }
  });

  const { passwordHash: _, ...safeUser } = user;
  const token = generateToken(safeUser as any);

  db.logAudit(safeUser.name, 'USER_LOGIN', 'users', `User signed in from role: ${safeUser.role}`, safeUser.id);

  res.json({
    success: true,
    token,
    user: safeUser
  });
});

// Client / Public Registration (Defaults to 'Client / Property Owner' or 'Tradesperson')
router.post('/register', (req: Request, res: Response): void => {
  const { name, email, password, phone, role } = req.body;

  if (!name || !email || !password) {
    res.status(400).json({ error: 'Name, email, and password are required.' });
    return;
  }

  if (String(password).length < 8) {
    res.status(400).json({ error: 'Password must be at least 8 characters long.' });
    return;
  }

  const normalizedEmail = String(email).toLowerCase().trim();
  const data = db.get();
  const existing = data.users.find(u => u.email.toLowerCase() === normalizedEmail);

  if (existing) {
    res.status(400).json({ error: 'An account with this email address already exists.' });
    return;
  }

  const assignedRole = role === 'Tradesperson' ? 'Tradesperson' : 'Client / Property Owner';
  if (assignedRole === 'Tradesperson' && data.companySettings?.tradersEnabled === false) {
    res.status(403).json({ error: 'Tradesperson registration is currently disabled by site administration.' });
    return;
  }
  const salt = bcrypt.genSaltSync(10);
  const passwordHash = bcrypt.hashSync(String(password), salt);

  const newUser = {
    id: `usr-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
    name: sanitizePlainText(name, 120),
    email: normalizedEmail,
    phone: phone ? sanitizePlainText(phone, 40) : '',
    role: assignedRole,
    isActive: true,
    department: assignedRole === 'Tradesperson' ? 'Services' : 'Client',
    preferredCurrency: data.companySettings.defaultCurrency || 'USD',
    preferredLanguage: data.companySettings.language || 'en',
    preferredUnit: data.companySettings.measurementUnit || 'sqm',
    savedPropertyIds: [],
    createdAt: new Date().toISOString(),
    passwordHash
  };

  db.update(d => {
    d.users.push(newUser);

    if (assignedRole === 'Tradesperson') {
      d.tradespersons.push({
        id: `tp-${Date.now()}`,
        userId: newUser.id,
        businessName: sanitizePlainText(req.body.businessName, 140) || `${newUser.name}'s Trade Services`,
        contactName: newUser.name,
        email: normalizedEmail,
        phone: newUser.phone,
        tradeCategory: req.body.tradeCategory || 'general_building',
        licenseNumber: sanitizePlainText(req.body.licenseNumber, 80) || 'PENDING-SUBMISSION',
        insuranceDocUrl: '',
        status: 'pending',
        approvalNotes: 'Pending credential and insurance review.',
        rating: 0,
        completedJobsCount: 0,
        joinedAt: new Date().toISOString()
      });
    }

    d.notifications.unshift({
      id: `inapp-${Date.now()}`,
      title: `New ${assignedRole} Account Registered`,
      message: `${newUser.name} (${newUser.email}) joined the platform.`,
      category: 'account',
      link: '/admin',
      isRead: false,
      createdAt: new Date().toISOString()
    });
  });

  const { passwordHash: _, ...safeUser } = newUser;
  const token = generateToken(safeUser as any);

  db.logAudit(safeUser.name, 'USER_REGISTERED', 'users', `New account registered as ${assignedRole}`, safeUser.id);

  res.status(201).json({
    success: true,
    message: assignedRole === 'Tradesperson'
      ? 'Tradesperson account registered. Your profile is currently pending review by our administrator.'
      : 'Account created successfully.',
    token,
    user: safeUser
  });
});

// Get current user profile + resolved role permissions
router.get('/me', authenticateToken, (req: AuthenticatedRequest, res: Response): void => {
  res.json({
    user: req.user,
    roleDefinition: req.roleDefinition || null
  });
});

// Update Profile & Preferences (including Currency, Language, Measurement Unit)
router.put('/me', authenticateToken, (req: AuthenticatedRequest, res: Response): void => {
  const {
    name,
    phone,
    whatsappNumber,
    bio,
    avatarUrl,
    designation,
    specialties,
    languagesSpoken,
    preferredCurrency,
    preferredLanguage,
    preferredUnit,
    preferredFontHeading,
    preferredFontBody,
    currentPassword,
    newPassword
  } = req.body;
  const userId = req.user!.id;

  const sanitizeFontFamily = (raw: unknown): string | undefined => {
    if (typeof raw !== 'string') return undefined;
    const cleaned = raw.trim().replace(/\s+/g, ' ').slice(0, 64);
    if (!cleaned) return '';
    return /^[A-Za-z0-9\s\-]{1,64}$/.test(cleaned) ? cleaned : undefined;
  };

  let updateSuccess = true;
  let errorMessage = '';

  db.update(d => {
    const user = d.users.find(u => u.id === userId);
    if (!user) {
      updateSuccess = false;
      errorMessage = 'User not found';
      return;
    }

    if (newPassword) {
      if (!currentPassword) {
        updateSuccess = false;
        errorMessage = 'Current password is required to set a new password.';
        return;
      }
      if (!bcrypt.compareSync(String(currentPassword), user.passwordHash)) {
        updateSuccess = false;
        errorMessage = 'Current password is incorrect.';
        return;
      }
      if (String(newPassword).length < 8) {
        updateSuccess = false;
        errorMessage = 'New password must be at least 8 characters long.';
        return;
      }
      user.passwordHash = bcrypt.hashSync(String(newPassword), 10);
    }

    if (name) user.name = sanitizePlainText(name, 120);
    if (phone !== undefined) user.phone = sanitizePlainText(phone, 40);
    if (whatsappNumber !== undefined) user.whatsappNumber = sanitizePlainText(whatsappNumber, 40);
    if (bio !== undefined) user.bio = sanitizePlainText(bio, 1000);
    if (avatarUrl !== undefined) user.avatarUrl = String(avatarUrl).trim();
    if (designation !== undefined) user.designation = sanitizePlainText(designation, 120);
    if (Array.isArray(specialties)) user.specialties = specialties;
    if (Array.isArray(languagesSpoken)) user.languagesSpoken = languagesSpoken;
    if (preferredCurrency) user.preferredCurrency = String(preferredCurrency).toUpperCase().slice(0, 5);
    if (preferredLanguage) user.preferredLanguage = String(preferredLanguage).toLowerCase().slice(0, 8);
    if (preferredUnit && ['sqm', 'sqft', 'acres', 'hectares'].includes(preferredUnit)) {
      user.preferredUnit = preferredUnit;
    }
    if (preferredFontHeading !== undefined) {
      const fH = sanitizeFontFamily(preferredFontHeading);
      if (fH !== undefined) user.preferredFontHeading = fH || undefined;
    }
    if (preferredFontBody !== undefined) {
      const fB = sanitizeFontFamily(preferredFontBody);
      if (fB !== undefined) user.preferredFontBody = fB || undefined;
    }
  });

  if (!updateSuccess) {
    res.status(400).json({ error: errorMessage });
    return;
  }

  const updatedUser = db.get().users.find(u => u.id === userId);
  const { passwordHash: _, ...safeUser } = updatedUser!;

  res.json({
    success: true,
    message: 'Profile updated successfully.',
    user: safeUser
  });
});

// Saved / Favorite properties for logged-in user
router.get('/saved-properties', authenticateToken, (req: AuthenticatedRequest, res: Response): void => {
  const data = db.get();
  const user = data.users.find(u => u.id === req.user!.id);
  const savedIds = user?.savedPropertyIds || [];
  const savedProperties = data.properties
    .filter(p => savedIds.includes(p.id) && p.status === 'published')
    .map(p => sanitizePropertyForViewer(p, req.user, data.appointments));
  res.json({ savedIds, properties: savedProperties });
});

router.post('/saved-properties/:propertyId', authenticateToken, (req: AuthenticatedRequest, res: Response): void => {
  const { propertyId } = req.params;
  let savedIds: string[] = [];
  let saved = false;

  db.update(d => {
    const user = d.users.find(u => u.id === req.user!.id);
    if (!user) return;
    if (!Array.isArray(user.savedPropertyIds)) user.savedPropertyIds = [];
    const idx = user.savedPropertyIds.indexOf(propertyId);
    if (idx >= 0) {
      user.savedPropertyIds.splice(idx, 1);
      saved = false;
    } else {
      user.savedPropertyIds.push(propertyId);
      saved = true;
    }
    savedIds = [...user.savedPropertyIds];
  });

  res.json({ success: true, saved, savedIds });
});

// Public Agents Directory & Single Agent Profile
router.get('/agents', (_req: Request, res: Response): void => {
  const data = db.get();
  const agents = data.users
    .filter(u => u.isActive && ['Sales Agent', 'Manager', 'Super Admin', 'Admin'].includes(u.role))
    .map(u => {
      const listingsCount = data.properties.filter(p => p.contactAgentId === u.id && p.status === 'published').length;
      return {
        id: u.id,
        name: u.name,
        email: u.email,
        phone: u.phone || data.companySettings.phone,
        whatsappNumber: u.whatsappNumber || u.phone || data.companySettings.whatsappNumber,
        role: u.role,
        designation: u.designation || u.role,
        department: u.department || 'Sales',
        avatarUrl: u.avatarUrl || '',
        bio: u.bio || '',
        specialties: u.specialties || [],
        languagesSpoken: u.languagesSpoken || ['English'],
        listingsCount
      };
    });

  res.json({ agents });
});

router.get('/agents/:id', optionalAuth, (req: AuthenticatedRequest, res: Response): void => {
  const data = db.get();
  const u = data.users.find(user => user.id === req.params.id && user.isActive);
  if (!u) {
    res.status(404).json({ error: 'Advisor profile not found' });
    return;
  }

  const properties = data.properties
    .filter(p => p.contactAgentId === u.id && p.status === 'published')
    .map(p => sanitizePropertyForViewer(p, req.user, data.appointments));

  res.json({
    agent: {
      id: u.id,
      name: u.name,
      email: u.email,
      phone: u.phone || data.companySettings.phone,
      whatsappNumber: u.whatsappNumber || u.phone || data.companySettings.whatsappNumber,
      role: u.role,
      designation: u.designation || u.role,
      department: u.department || 'Sales',
      avatarUrl: u.avatarUrl || '',
      bio: u.bio || '',
      specialties: u.specialties || [],
      languagesSpoken: u.languagesSpoken || ['English']
    },
    properties
  });
});

// Password reset request
router.post('/forgot-password', (req: Request, res: Response): void => {
  const { email } = req.body;
  if (!email) {
    res.status(400).json({ error: 'Email address is required.' });
    return;
  }

  const data = db.get();
  const user = data.users.find(u => u.email.toLowerCase() === String(email).toLowerCase().trim());

  if (user) {
    db.logAudit('System', 'PASSWORD_RESET_REQUESTED', 'users', `Password reset requested for ${email}`);
  }

  res.json({
    success: true,
    message: 'If an account exists with this email, password reset instructions have been generated.'
  });
});

export default router;
