import { Router, Request, Response } from 'express';
import bcrypt from 'bcryptjs';
import { db } from '../db.ts';
import { generateToken } from '../auth.ts';

const router = Router();

// Check first-run status
router.get('/status', (_req: Request, res: Response): void => {
  const data = db.get();
  const superAdmin = data.users.find(u => u.role === 'Super Admin' && u.isActive);
  res.json({
    setupWizardCompleted: data.companySettings.setupWizardCompleted,
    hasSuperAdmin: !!superAdmin,
    companyName: data.companySettings.companyName,
    isDemoContact: data.companySettings.isDemoContact
  });
});

// Run First-Run Setup Wizard (Super Admin configuration)
router.post('/complete', (req: Request, res: Response): void => {
  const {
    adminName,
    adminEmail,
    adminPassword,
    companyName,
    brandTagline,
    phone,
    whatsappNumber,
    email,
    officeAddress,
    countriesServed,
    regionsServed,
    defaultCurrency,
    currencySymbol,
    measurementUnit,
    timezone,
    language,
    primaryColor,
    secondaryColor,
    accentGold,
    googleMapsApiKey,
    clearDemoBadges
  } = req.body;

  if (!adminEmail || !companyName) {
    res.status(400).json({ error: 'Company Name and Administrator Email are required.' });
    return;
  }

  let token = '';

  db.update(data => {
    // 1. Update company settings
    data.companySettings.companyName = companyName;
    data.companySettings.logoText = companyName;
    if (brandTagline) data.companySettings.brandTagline = brandTagline;
    if (phone) data.companySettings.phone = phone;
    if (whatsappNumber) data.companySettings.whatsappNumber = whatsappNumber;
    if (email) data.companySettings.email = email;
    if (officeAddress) data.companySettings.officeAddress = officeAddress;
    if (Array.isArray(countriesServed) && countriesServed.length > 0) data.companySettings.countriesServed = countriesServed;
    if (Array.isArray(regionsServed) && regionsServed.length > 0) data.companySettings.regionsServed = regionsServed;
    if (defaultCurrency) data.companySettings.defaultCurrency = defaultCurrency;
    if (currencySymbol) data.companySettings.currencySymbol = currencySymbol;
    if (measurementUnit) data.companySettings.measurementUnit = measurementUnit;
    if (timezone) data.companySettings.timezone = timezone;
    if (language) data.companySettings.language = language;
    if (primaryColor) data.companySettings.primaryColor = primaryColor;
    if (secondaryColor) data.companySettings.secondaryColor = secondaryColor;
    if (accentGold) data.companySettings.accentGold = accentGold;
    if (googleMapsApiKey) {
      data.companySettings.googleMapsApiKey = googleMapsApiKey;
      data.companySettings.googleMapsConfigured = true;
    }
    if (clearDemoBadges) {
      data.companySettings.isDemoContact = false;
    }
    data.companySettings.setupWizardCompleted = true;

    // 2. Setup Super Admin
    let superAdmin = data.users.find(u => u.role === 'Super Admin');
    const salt = bcrypt.genSaltSync(10);
    const pwdHash = adminPassword ? bcrypt.hashSync(adminPassword, salt) : superAdmin?.passwordHash || bcrypt.hashSync('RealEstateAdmin2026!', salt);

    if (superAdmin) {
      superAdmin.name = adminName || superAdmin.name;
      superAdmin.email = adminEmail;
      superAdmin.passwordHash = pwdHash;
      superAdmin.isActive = true;
    } else {
      superAdmin = {
        id: `usr-super-${Date.now()}`,
        name: adminName || 'Super Admin',
        email: adminEmail,
        phone: phone || '',
        role: 'Super Admin',
        isActive: true,
        department: 'Executive',
        createdAt: new Date().toISOString(),
        passwordHash: pwdHash
      } as any;
      data.users.unshift(superAdmin!);
    }

    const { passwordHash: _, ...safeUser } = superAdmin!;
    token = generateToken(safeUser as any);
  });

  db.logAudit(adminName || 'Super Admin', 'FIRST_RUN_WIZARD_COMPLETED', 'settings', `Configured company: ${companyName}`);

  res.json({
    success: true,
    message: 'First-run setup wizard successfully completed.',
    token,
    companySettings: db.get().companySettings
  });
});

export default router;
