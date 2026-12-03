import { Router, Response } from 'express';
import { GoogleGenAI } from '@google/genai';
import { db, DEFAULT_PROPERTY_CATEGORIES, DEFAULT_MEASUREMENT_UNITS } from '../db.ts';
import {
  authenticateToken,
  optionalAuth,
  requirePermission,
  getUserDataScope,
  sanitizePlainText,
  AuthenticatedRequest
} from '../auth.ts';
import { dispatchPriceDropAlerts } from '../lib/priceDropNotifier.ts';
import {
  getViewerScopedCoordinates,
  sanitizePropertyForViewer,
  scrubConfidentialAddressText
} from '../lib/propertyPrivacy.ts';
import type {
  Property,
  PropertyStatus,
  PropertyHistoryCategory,
  PropertyHistoryEvent,
  ListingType,
  PropertyCategory,
  DynamicPropertyCategory,
  DynamicMeasurementUnit
} from '../../src/types/index.ts';

const router = Router();

function slugify(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^\w\s-]/g, '')
    .replace(/[\s_-]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function sanitizeOptionalCoordinates(
  input: unknown,
  fallback?: { lat: number; lng: number } | null
): { lat: number; lng: number } | undefined {
  if (input === null) return undefined;
  if (!input || typeof input !== 'object') return fallback ?? undefined;
  const rawLat = (input as any).lat;
  const rawLng = (input as any).lng;
  if (rawLat === '' || rawLat === null || rawLat === undefined || rawLng === '' || rawLng === null || rawLng === undefined) {
    return undefined;
  }
  const lat = Number(rawLat);
  const lng = Number(rawLng);
  if (
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    Math.abs(lat) <= 90 &&
    Math.abs(lng) <= 180 &&
    !(lat === 0 && lng === 0)
  ) {
    return { lat, lng };
  }
  return fallback ?? undefined;
}

function sanitizeConfidentialPinMode(
  value: unknown,
  fallback: 'approximate_pin' | 'locality_only' = 'approximate_pin'
): 'approximate_pin' | 'locality_only' {
  if (value === 'locality_only') return 'locality_only';
  if (value === 'approximate_pin') return 'approximate_pin';
  return fallback;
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
    // Reject invalid/unsafe URLs
  }
  return '';
}

const VALID_HISTORY_CATEGORIES = new Set<PropertyHistoryCategory>([
  'sale',
  'price_adjustment',
  'renovation',
  'valuation',
  'listing',
  'milestone'
]);

function sanitizePropertyHistory(input: unknown, defaultCurrency = 'USD'): PropertyHistoryEvent[] {
  if (!Array.isArray(input)) return [];
  const results: PropertyHistoryEvent[] = [];
  for (let i = 0; i < Math.min(input.length, 40); i++) {
    const item = input[i];
    if (!item || typeof item !== 'object') continue;
    const title = sanitizePlainText((item as any).title || '', 160);
    const date = sanitizePlainText(String((item as any).date || ''), 24);
    if (!title || !date) continue;
    const rawCat = String((item as any).category || 'milestone');
    const category: PropertyHistoryCategory = VALID_HISTORY_CATEGORIES.has(rawCat as PropertyHistoryCategory)
      ? (rawCat as PropertyHistoryCategory)
      : 'milestone';
    const rawPrice = Number((item as any).price);
    const rawPrevPrice = Number((item as any).previousPrice);
    results.push({
      id: typeof (item as any).id === 'string' && (item as any).id.trim()
        ? sanitizePlainText((item as any).id, 64)
        : `hist-${Date.now()}-${i}`,
      date,
      category,
      title,
      description: (item as any).description ? sanitizePlainText((item as any).description, 600) : undefined,
      price: Number.isFinite(rawPrice) && rawPrice > 0 ? rawPrice : undefined,
      previousPrice: Number.isFinite(rawPrevPrice) && rawPrevPrice > 0 ? rawPrevPrice : undefined,
      currency: (item as any).currency
        ? sanitizePlainText(String((item as any).currency).toUpperCase(), 8)
        : defaultCurrency,
      source: (item as any).source ? sanitizePlainText((item as any).source, 120) : undefined
    });
  }
  return results.sort((a, b) => b.date.localeCompare(a.date));
}

function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180) *
    Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

function matchesCategoryFilter(p: Property, cat: string): boolean {
  const c = cat.toLowerCase();
  if (c === 'all') return true;
  if (p.listingType?.toLowerCase() === c) return true;
  if (p.category?.toLowerCase() === c) return true;
  if (p.transactionType?.toLowerCase() === c) return true;
  // Intelligent category mapping for the 10 platform categories + legacy types
  if (c === 'residential' && (p.category === 'residential' || p.category === 'house_villa' || p.category === 'apartment' || p.listingType === 'sale')) return true;
  if (c === 'rental' && (p.category === 'rental' || p.listingType === 'rent' || p.transactionType === 'rent' || p.transactionType === 'lease')) return true;
  if (c === 'land_plot' && (p.category === 'land_plot' || p.listingType === 'land')) return true;
  if (c === 'commercial' && (p.category === 'commercial' || p.category === 'office_retail' || p.category === 'industrial' || p.listingType === 'commercial')) return true;
  if (c === 'luxury' && (p.category === 'luxury' || p.price >= 5000000 || !!p.featured)) return true;
  if (c === 'international_investment' && (p.category === 'international_investment' || p.listingType === 'commercial' || !!p.featured)) return true;
  return false;
}

function convertToUsdBase(amount: number, fromCurrency: string): number {
  const rates = db.get().exchangeRates?.rates || { USD: 1 };
  const rate = rates[fromCurrency.toUpperCase()] || 1;
  return amount / rate;
}

function convertToSqft(amount: number, unit?: string): number {
  const safe = Number(amount) || 0;
  switch (unit) {
    case 'sqft':
      return safe;
    case 'acres':
      return safe * 43560;
    case 'hectares':
      return safe * 107639.104;
    case 'sqm':
    default:
      return safe * 10.7639104;
  }
}

const AMENITY_KEYWORDS: Record<string, string[]> = {
  pool: ['pool', 'swimming', 'plunge'],
  garage: ['garage', 'parking', 'showroom', 'valet', 'ev supercharger'],
  waterfront: ['waterfront', 'ocean', 'oceanfront', 'coastal', 'harbour', 'harbor', 'lake', 'beach', 'sea', 'riparian'],
  garden_terrace: ['garden', 'terrace', 'courtyard', 'vineyard', 'alfresco', 'pavilion', 'rooftop'],
  gym_spa: ['gym', 'gymnasium', 'spa', 'sauna', 'wellness', 'tennis', 'fitness'],
  wine_cellar: ['wine', 'cellar', 'tasting room'],
  elevator: ['elevator', 'lift'],
  smart_home: ['smart home', 'automation', 'creston', 'solar', 'powerwall', 'climate control'],
  security: ['security', 'concierge', 'access control', 'key-locked', 'gated', 'helipad']
};

function matchesAmenityKey(p: Property, key: string): boolean {
  const norm = key.trim().toLowerCase();
  if (!norm) return true;
  if (norm === 'garage' && (p.parkingSpaces || 0) > 0) return true;
  const keywords = AMENITY_KEYWORDS[norm] || [norm.replace(/_/g, ' ')];
  const haystack = [
    ...(p.features || []),
    p.title || '',
    p.description || '',
    ...Object.entries(p.specifications || {}).flat()
  ]
    .join(' ')
    .toLowerCase();
  return keywords.some(kw => haystack.includes(kw));
}

// 1. PUBLIC: Search and filter published properties (with 10 categories, transaction types, nearby search)
router.get('/', optionalAuth, (req: AuthenticatedRequest, res: Response): void => {
  const {
    category,
    transactionType,
    country,
    region,
    city,
    minPrice,
    maxPrice,
    priceCurrency,
    bedrooms,
    bathrooms,
    minSize,
    minSqft,
    maxSqft,
    minYear,
    maxYear,
    amenities,
    condition,
    availabilityStatus,
    search,
    featured,
    lat,
    lng,
    radiusKm,
    sort = 'newest',
    page = '1',
    limit = '12'
  } = req.query;

  const data = db.get();
  let results = data.properties.filter(p => p.status === 'published');

  if (category && category !== 'all') {
    results = results.filter(p => matchesCategoryFilter(p, String(category)));
  }

  if (transactionType && transactionType !== 'all') {
    const tt = String(transactionType).toLowerCase();
    results = results.filter(p => (p.transactionType || p.listingType).toLowerCase() === tt);
  }

  if (country && country !== 'all') {
    results = results.filter(p => p.country.toLowerCase() === String(country).toLowerCase());
  }

  if (region && region !== 'all') {
    results = results.filter(p => p.region.toLowerCase().includes(String(region).toLowerCase()));
  }

  if (city && city !== 'all') {
    results = results.filter(p => p.city.toLowerCase().includes(String(city).toLowerCase()));
  }

  const filterCurrency = priceCurrency
    ? String(priceCurrency).trim().toUpperCase().replace(/[^A-Z]/g, '').slice(0, 6) || 'USD'
    : 'USD';

  if (minPrice) {
    const min = Number(minPrice);
    if (!isNaN(min) && min >= 0) {
      const minUsd = convertToUsdBase(min, filterCurrency);
      results = results.filter(p => convertToUsdBase(p.price, p.currency || 'USD') >= minUsd);
    }
  }

  if (maxPrice) {
    const max = Number(maxPrice);
    if (!isNaN(max) && max >= 0) {
      const maxUsd = convertToUsdBase(max, filterCurrency);
      results = results.filter(p => convertToUsdBase(p.price, p.currency || 'USD') <= maxUsd);
    }
  }

  if (bedrooms && bedrooms !== 'all') {
    const beds = Number(bedrooms);
    if (!isNaN(beds)) results = results.filter(p => p.bedrooms >= beds);
  }

  if (bathrooms && bathrooms !== 'all') {
    const baths = Number(bathrooms);
    if (!isNaN(baths)) results = results.filter(p => p.bathrooms >= baths);
  }

  if (minSize) {
    const size = Number(minSize);
    if (!isNaN(size)) results = results.filter(p => p.propertySize >= size);
  }

  if (minSqft) {
    const minSf = Number(minSqft);
    if (!isNaN(minSf) && minSf > 0) {
      results = results.filter(p => convertToSqft(p.propertySize, p.sizeUnit) >= minSf);
    }
  }

  if (maxSqft) {
    const maxSf = Number(maxSqft);
    if (!isNaN(maxSf) && maxSf > 0) {
      results = results.filter(p => convertToSqft(p.propertySize, p.sizeUnit) <= maxSf);
    }
  }

  if (minYear || maxYear) {
    const minY = minYear ? Number(minYear) : 0;
    const maxY = maxYear ? Number(maxYear) : 9999;
    if ((!isNaN(minY) && minY > 0) || (!isNaN(maxY) && maxY < 9999)) {
      results = results.filter(p => {
        if (!p.yearBuilt) return false;
        if (minY > 0 && p.yearBuilt < minY) return false;
        if (maxY < 9999 && p.yearBuilt > maxY) return false;
        return true;
      });
    }
  }

  if (amenities) {
    const requested = String(amenities)
      .split(',')
      .map(a => a.trim())
      .filter(Boolean);
    if (requested.length > 0) {
      results = results.filter(p => requested.every(key => matchesAmenityKey(p, key)));
    }
  }

  if (condition && condition !== 'all') {
    results = results.filter(p => p.condition === condition);
  }

  if (availabilityStatus && availabilityStatus !== 'all') {
    results = results.filter(p => (p.availabilityStatus || 'available') === availabilityStatus);
  }

  if (featured === 'true') {
    results = results.filter(p => p.featured);
  }

  if (lat && lng) {
    const originLat = Number(lat);
    const originLng = Number(lng);
    const maxRadius = Number(radiusKm) || 100;
    if (!isNaN(originLat) && !isNaN(originLng)) {
      results = results.filter(p => {
        const scopedCoords = getViewerScopedCoordinates(p, req.user, data.appointments);
        if (!scopedCoords) return false;
        return haversineKm(originLat, originLng, scopedCoords.lat, scopedCoords.lng) <= maxRadius;
      });
    }
  }

  if (search) {
    const q = String(search).toLowerCase();
    results = results.filter(
      p =>
        p.title.toLowerCase().includes(q) ||
        p.city.toLowerCase().includes(q) ||
        p.region.toLowerCase().includes(q) ||
        p.country.toLowerCase().includes(q) ||
        (p.approximateLocation && p.approximateLocation.toLowerCase().includes(q)) ||
        (!p.hideExactAddress && p.address.toLowerCase().includes(q)) ||
        p.refNumber.toLowerCase().includes(q) ||
        p.description.toLowerCase().includes(q) ||
        p.features.some(f => f.toLowerCase().includes(q))
    );
  }

  if (sort === 'price_asc') {
    results.sort((a, b) => convertToUsdBase(a.price, a.currency) - convertToUsdBase(b.price, b.currency));
  } else if (sort === 'price_desc') {
    results.sort((a, b) => convertToUsdBase(b.price, b.currency) - convertToUsdBase(a.price, a.currency));
  } else if (sort === 'views') {
    results.sort((a, b) => b.viewsCount - a.viewsCount);
  } else {
    results.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }

  const total = results.length;
  const pageNum = Math.max(1, parseInt(String(page)) || 1);
  const limitNum = Math.max(1, parseInt(String(limit)) || 12);
  const startIndex = (pageNum - 1) * limitNum;
  const paginated = results.slice(startIndex, startIndex + limitNum);

  const sanitized = paginated.map(p => sanitizePropertyForViewer(p, req.user, data.appointments));

  res.json({
    properties: sanitized,
    total,
    page: pageNum,
    totalPages: Math.ceil(total / limitNum),
    hasMore: startIndex + limitNum < total
  });
});

// 1b. PUBLIC: Get dynamic property categories & measurement units (MUST come before /:idOrSlug)
router.get('/meta/config', (_req, res: Response): void => {
  const settings = db.get().companySettings;
  res.json({
    categories: settings.propertyCategories?.length ? settings.propertyCategories : DEFAULT_PROPERTY_CATEGORIES,
    units: settings.measurementUnits?.length ? settings.measurementUnits : DEFAULT_MEASUREMENT_UNITS
  });
});

// 1c. ADMIN: Update editable Property Categories
router.put('/meta/categories', authenticateToken, requirePermission('properties', 'update'), (req: AuthenticatedRequest, res: Response): void => {
  const { categories } = req.body as { categories?: DynamicPropertyCategory[] };
  if (!Array.isArray(categories) || categories.length === 0) {
    res.status(400).json({ error: 'A non-empty array of property categories is required.' });
    return;
  }

  const sanitized: DynamicPropertyCategory[] = [];
  const seenIds = new Set<string>();
  for (const item of categories.slice(0, 40)) {
    const rawId = String(item?.id || item?.label || '')
      .trim()
      .toLowerCase()
      .replace(/[^\w\s-]/g, '')
      .replace(/[\s-]+/g, '_')
      .slice(0, 48);
    if (!rawId || rawId === 'all' || seenIds.has(rawId)) continue;
    seenIds.add(rawId);
    const label = sanitizePlainText(item?.label || rawId.replace(/_/g, ' '), 80);
    const shortLabel = sanitizePlainText(item?.shortLabel || label, 40);
    const description = sanitizePlainText(item?.description || '', 200);
    sanitized.push({ id: rawId, label, shortLabel, description });
  }

  if (sanitized.length === 0) {
    res.status(400).json({ error: 'At least one valid property category is required.' });
    return;
  }

  db.update(d => {
    d.companySettings.propertyCategories = sanitized;
    d.customizerSettings.propertyCategories = sanitized.map(cat => {
      const existing = (d.customizerSettings.propertyCategories || []).find(c => c.id === cat.id);
      return {
        id: cat.id,
        label: cat.shortLabel || cat.label,
        description: cat.description || existing?.description || '',
        visible: existing ? existing.visible : true
      };
    });
  });

  db.logAudit(req.user!.name, 'UPDATE_PROPERTY_CATEGORIES', 'properties', `Updated ${sanitized.length} property portfolio categories`, req.user!.id);

  res.json({
    success: true,
    categories: sanitized,
    message: 'Property categories updated successfully.'
  });
});

// 1d. ADMIN: Update editable Measurement Units
router.put('/meta/units', authenticateToken, requirePermission('properties', 'update'), (req: AuthenticatedRequest, res: Response): void => {
  const { units } = req.body as { units?: DynamicMeasurementUnit[] };
  if (!Array.isArray(units) || units.length === 0) {
    res.status(400).json({ error: 'A non-empty array of measurement units is required.' });
    return;
  }

  const sanitized: DynamicMeasurementUnit[] = [];
  const seenIds = new Set<string>();
  for (const item of units.slice(0, 25)) {
    const rawId = String(item?.id || item?.label || '')
      .trim()
      .toLowerCase()
      .replace(/[^\w-]/g, '')
      .slice(0, 24);
    if (!rawId || seenIds.has(rawId)) continue;
    seenIds.add(rawId);
    const factor = Number(item?.toSqmFactor);
    sanitized.push({
      id: rawId,
      label: sanitizePlainText(item?.label || rawId, 60),
      short: sanitizePlainText(item?.short || rawId, 20),
      toSqmFactor: Number.isFinite(factor) && factor > 0 ? factor : 1
    });
  }

  if (sanitized.length === 0) {
    res.status(400).json({ error: 'At least one valid measurement unit is required.' });
    return;
  }

  db.update(d => {
    d.companySettings.measurementUnits = sanitized;
  });

  db.logAudit(req.user!.name, 'UPDATE_MEASUREMENT_UNITS', 'properties', `Updated ${sanitized.length} property measurement units`, req.user!.id);

  res.json({
    success: true,
    units: sanitized,
    message: 'Measurement units updated successfully.'
  });
});

// 2. PUBLIC: Get single property by ID or slug + real assigned agent info + nearby properties
router.get('/:idOrSlug', optionalAuth, (req: AuthenticatedRequest, res: Response): void => {
  const { idOrSlug } = req.params;
  const data = db.get();
  const property = data.properties.find(p => p.id === idOrSlug || p.slug === idOrSlug);

  if (!property) {
    res.status(404).json({ error: 'Property not found' });
    return;
  }

  const isStaff = req.user && ['Super Admin', 'Admin', 'Sales Agent', 'Manager', 'Web Developer', 'Marketer'].includes(req.user.role);
  const isOwner = req.user && property.ownerClientId === req.user.id;

  if (property.status !== 'published' && !isStaff && !isOwner) {
    res.status(404).json({ error: 'This property listing is currently unavailable.' });
    return;
  }

  db.update(d => {
    const target = d.properties.find(p => p.id === property.id);
    if (target) {
      target.viewsCount = (target.viewsCount || 0) + 1;
    }
  });

  const responseProp = sanitizePropertyForViewer(property, req.user, data.appointments);

  // Real dynamic agent record from DB (no fake fallback)
  let agent: any = null;
  if (property.contactAgentId) {
    const agentUser = data.users.find(u => u.id === property.contactAgentId && u.isActive);
    if (agentUser) {
      agent = {
        id: agentUser.id,
        name: agentUser.name,
        email: agentUser.email,
        phone: agentUser.phone || '',
        whatsappNumber: agentUser.whatsappNumber || agentUser.phone || '',
        designation: agentUser.designation || agentUser.role,
        avatarUrl: agentUser.avatarUrl || '',
        bio: agentUser.bio || '',
        languagesSpoken: agentUser.languagesSpoken || []
      };
    }
  }

  const related = data.properties
    .filter(p => p.id !== property.id && p.status === 'published' && (p.listingType === property.listingType || p.category === property.category))
    .slice(0, 3)
    .map(p => sanitizePropertyForViewer(p, req.user, data.appointments));

  res.json({
    property: responseProp,
    agent,
    related
  });
});

// 2b. PUBLIC: Generate AI-powered luxury Quick Summary via Gemini API (server-side only)
router.post('/:idOrSlug/quick-summary', optionalAuth, async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  const { idOrSlug } = req.params;
  const data = db.get();
  const property = data.properties.find(p => p.id === idOrSlug || p.slug === idOrSlug);

  if (!property) {
    res.status(404).json({ error: 'Property not found.' });
    return;
  }

  const isStaff = req.user && ['Super Admin', 'Admin', 'Sales Agent', 'Manager', 'Web Developer', 'Marketer'].includes(req.user.role);
  const isOwner = req.user && property.ownerClientId === req.user.id;
  if (property.status !== 'published' && !isStaff && !isOwner) {
    res.status(404).json({ error: 'This property listing is currently unavailable.' });
    return;
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    res.status(503).json({
      error: 'AI Quick Summary is unavailable because GEMINI_API_KEY is not configured on the server.'
    });
    return;
  }

  try {
    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } }
    });

    const publicProp = sanitizePropertyForViewer(property, undefined, data.appointments);
    const locationSummary = publicProp.hideExactAddress
      ? `${publicProp.publicLocality || publicProp.approximateLocation || publicProp.city} (Private Enclave)`
      : `${publicProp.city}, ${publicProp.region}, ${publicProp.country}`;

    const scrubbedSpecs: Record<string, string> = {};
    for (const [k, v] of Object.entries(publicProp.specifications || {})) {
      const cleaned = scrubConfidentialAddressText(String(v || ''), property, publicProp.approximateLocation);
      if (cleaned) scrubbedSpecs[k] = cleaned;
    }

    const safeDescription =
      scrubConfidentialAddressText(publicProp.description || '', property, publicProp.approximateLocation)?.slice(0, 2500) || '';

    const promptData = {
      title: publicProp.title,
      transactionType: publicProp.transactionType || publicProp.listingType,
      category: publicProp.category || publicProp.listingType,
      price: `${publicProp.originalCurrency || publicProp.currency} ${(publicProp.originalPrice ?? publicProp.price).toLocaleString()}${publicProp.rentPeriod ? ` / ${publicProp.rentPeriod}` : ''}`,
      location: locationSummary,
      locationPrivacy: publicProp.hideExactAddress
        ? publicProp.publicPinAvailable
          ? 'Neighborhood-level confidentiality enforced'
          : 'Locality only (pin withheld)'
        : 'Publicly listed address',
      internalSize: publicProp.propertySize ? `${publicProp.propertySize} ${publicProp.sizeUnit}` : undefined,
      landSize: publicProp.landSize ? `${publicProp.landSize} ${publicProp.sizeUnit}` : undefined,
      bedrooms: publicProp.bedrooms || undefined,
      bathrooms: publicProp.bathrooms || undefined,
      parkingSpaces: publicProp.parkingSpaces || undefined,
      yearBuilt: publicProp.yearBuilt || undefined,
      condition: publicProp.condition,
      features: publicProp.features?.slice(0, 12) || [],
      specifications: scrubbedSpecs,
      description: safeDescription
    };

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: `Write one compelling luxury real estate editorial summary paragraph for the following property:\n\n${JSON.stringify(promptData, null, 2)}`,
      config: {
        systemInstruction:
          'You are the Senior Editorial Director at an international luxury real estate brokerage. Write exactly one polished, evocative, high-net-worth descriptive paragraph (90 to 130 words) highlighting the property architecture, setting, lifestyle appeal, and signature features. Strictly use only facts provided in the property data—never fabricate amenities, views, or figures. When a listing has private/confidential locality, refer only to its broad neighborhood/locality and never output street names, house numbers, or GPS coordinates. Output plain prose only with no markdown, headings, bullet points, or quotation marks.'
      }
    });

    const summary = response.text?.trim();
    if (!summary) {
      res.status(502).json({ error: 'Gemini returned an empty summary response.' });
      return;
    }

    res.json({
      success: true,
      summary,
      model: 'gemini-4-hydrogen',
      generatedAt: new Date().toISOString()
    });
  } catch (err: any) {
    console.error('Gemini Quick Summary error:', err);
    let friendlyMsg = 'Unable to generate AI Quick Summary at this time.';
    const rawMsg = typeof err?.message === 'string' ? err.message.trim() : '';
    if (rawMsg) {
      try {
        const parsed = JSON.parse(rawMsg);
        friendlyMsg = parsed?.error?.message || parsed?.message || rawMsg;
      } catch {
        friendlyMsg = rawMsg;
      }
    }
    res.status(502).json({ error: friendlyMsg });
  }
});

// 3. CLIENT: Submit property for review
router.post('/client-submit', authenticateToken, (req: AuthenticatedRequest, res: Response): void => {
  const settings = db.get().companySettings;
  if (settings.listWithUsEnabled === false) {
    res.status(403).json({
      error: 'Public "List With Us" property submissions are currently disabled by site administration.'
    });
    return;
  }

  const user = req.user!;
  const {
    title,
    listingType,
    category,
    transactionType,
    price,
    currency,
    rentPeriod,
    country,
    region,
    city,
    address,
    hideExactAddress,
    propertySize,
    landSize,
    sizeUnit,
    bedrooms,
    bathrooms,
    parkingSpaces,
    condition,
    features,
    description,
    images,
    videos,
    floorPlans,
    documents
  } = req.body;

  if (!title || (!listingType && !category) || !price || !city || !country) {
    res.status(400).json({ error: 'Title, category, price, city, and country are required.' });
    return;
  }

  const newId = `prop-client-${Date.now()}`;
  const refNumber = `REA-CLI-${Math.floor(1000 + Math.random() * 9000)}`;
  const numericPrice = Number(price);
  const propCurrency = (currency || db.get().companySettings.defaultCurrency || 'USD').toUpperCase();

  const newProperty: Property = {
    id: newId,
    refNumber,
    title: sanitizePlainText(title, 200),
    slug: `${slugify(title)}-${refNumber.toLowerCase()}`,
    listingType: (listingType || 'sale') as ListingType,
    category: (category || 'residential') as PropertyCategory,
    transactionType: transactionType || (listingType === 'rent' ? 'rent' : 'sale'),
    price: numericPrice,
    originalPrice: numericPrice,
    originalCurrency: propCurrency,
    rentPeriod: rentPeriod || undefined,
    currency: propCurrency,
    country: sanitizePlainText(country, 80),
    region: region ? sanitizePlainText(region, 80) : sanitizePlainText(city, 80),
    city: sanitizePlainText(city, 80),
    address: address ? sanitizePlainText(address, 250) : sanitizePlainText(city, 80),
    hideExactAddress: !!hideExactAddress,
    confidentialPinMode: sanitizeConfidentialPinMode(req.body.confidentialPinMode),
    approximateLocation: req.body.approximateLocation
      ? sanitizePlainText(req.body.approximateLocation, 160)
      : `${sanitizePlainText(city, 80)}, ${sanitizePlainText(country, 80)}`,
    coordinates: sanitizeOptionalCoordinates(req.body.coordinates),
    approximateCoordinates: req.body.approximateCoordinates
      ? sanitizeOptionalCoordinates(req.body.approximateCoordinates)
      : undefined,
    propertySize: Number(propertySize) || 0,
    landSize: landSize ? Number(landSize) : undefined,
    sizeUnit: (() => {
      const validUnits = (db.get().companySettings.measurementUnits || DEFAULT_MEASUREMENT_UNITS).map(u => u.id);
      return validUnits.includes(sizeUnit) ? sizeUnit : (validUnits[0] || 'sqm');
    })(),
    bedrooms: Number(bedrooms) || 0,
    bathrooms: Number(bathrooms) || 0,
    parkingSpaces: Number(parkingSpaces) || 0,
    condition: condition || 'excellent',
    availabilityStatus: 'available',
    features: Array.isArray(features) ? features : [],
    status: 'pending_review',
    description: sanitizePlainText(description, 10000),
    ownerClientId: user.id,
    ownerName: user.name,
    ownerEmail: user.email,
    inspectionSchedule: [],
    images: Array.isArray(images) ? images : [],
    videos: Array.isArray(videos) ? videos : [],
    virtualTourUrl: req.body.virtualTourUrl ? sanitizePlainText(String(req.body.virtualTourUrl), 500) : undefined,
    floorPlans: Array.isArray(floorPlans) ? floorPlans : [],
    documents: Array.isArray(documents) ? documents : [],
    featured: false,
    viewsCount: 0,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  };

  db.update(d => {
    d.properties.unshift(newProperty);
    d.notifications.unshift({
      id: `inapp-${Date.now()}`,
      title: 'Client Property Pending Review',
      message: `${user.name} submitted '${newProperty.title}' (${newProperty.refNumber}).`,
      category: 'property',
      link: '/admin',
      isRead: false,
      createdAt: new Date().toISOString()
    });
  });

  db.logAudit(user.name, 'CLIENT_PROPERTY_SUBMITTED', 'properties', `Client submitted listing ${newProperty.refNumber}`, user.id);

  res.status(201).json({
    success: true,
    message: 'Your property listing has been successfully submitted and is currently pending staff review.',
    property: newProperty
  });
});

// 4. CLIENT: Get my submitted listings
router.get('/client/my-listings', authenticateToken, (req: AuthenticatedRequest, res: Response): void => {
  const user = req.user!;
  const myListings = db.get().properties.filter(p => p.ownerClientId === user.id);
  res.json({ properties: myListings });
});

// 5. CLIENT: Update or withdraw own listing
router.put('/client/my-listings/:id', authenticateToken, (req: AuthenticatedRequest, res: Response): void => {
  const user = req.user!;
  const { id } = req.params;
  const updates = req.body;

  let updatedProp: Property | undefined;
  let errorMsg = '';
  let previousPrice = 0;

  db.update(d => {
    const prop = d.properties.find(p => p.id === id);
    if (!prop) {
      errorMsg = 'Listing not found.';
      return;
    }
    if (prop.ownerClientId !== user.id) {
      errorMsg = 'Permission denied: You do not own this listing.';
      return;
    }

    previousPrice = prop.originalPrice ?? prop.price;

    if (updates.title) prop.title = sanitizePlainText(updates.title, 200);
    if (updates.price) {
      prop.price = Number(updates.price);
      prop.originalPrice = Number(updates.price);
    }
    if (updates.description !== undefined) prop.description = sanitizePlainText(updates.description, 10000);
    if (updates.images) prop.images = updates.images;
    if (updates.videos) prop.videos = updates.videos;
    if (updates.features) prop.features = updates.features;
    if (updates.hideExactAddress !== undefined) prop.hideExactAddress = !!updates.hideExactAddress;
    if (updates.confidentialPinMode !== undefined) {
      prop.confidentialPinMode = sanitizeConfidentialPinMode(updates.confidentialPinMode, prop.confidentialPinMode);
    }
    if (updates.approximateLocation !== undefined) {
      prop.approximateLocation = sanitizePlainText(updates.approximateLocation, 160);
    }
    if (updates.address !== undefined) {
      prop.address = sanitizePlainText(updates.address, 250);
    }
    if (updates.coordinates !== undefined) {
      const nextCoords = sanitizeOptionalCoordinates(updates.coordinates, updates.coordinates === null ? undefined : prop.coordinates);
      if (nextCoords) {
        prop.coordinates = nextCoords;
      } else {
        delete prop.coordinates;
      }
    }
    if (updates.approximateCoordinates !== undefined) {
      const nextApprox = sanitizeOptionalCoordinates(updates.approximateCoordinates, undefined);
      if (nextApprox) {
        prop.approximateCoordinates = nextApprox;
      } else {
        delete prop.approximateCoordinates;
      }
    }

    if (updates.status === 'paused' || updates.status === 'draft') {
      prop.status = updates.status;
    } else if (prop.status === 'draft') {
      prop.status = 'pending_review';
    }

    prop.updatedAt = new Date().toISOString();
    updatedProp = prop;
  });

  if (errorMsg) {
    res.status(403).json({ error: errorMsg });
    return;
  }

  if (updatedProp) {
    const newPrice = updatedProp.originalPrice ?? updatedProp.price;
    if (newPrice > 0 && previousPrice > 0 && newPrice < previousPrice) {
      dispatchPriceDropAlerts(updatedProp, previousPrice, newPrice).catch(err =>
        console.error('Client listing price drop alert error:', err)
      );
    }
  }

  res.json({
    success: true,
    message: 'Your listing was updated successfully.',
    property: updatedProp
  });
});

// 6. ADMIN / AGENT: List properties filtered by dataScope
router.get('/admin/all', authenticateToken, requirePermission('properties', 'read'), (req: AuthenticatedRequest, res: Response): void => {
  const { status, category, search } = req.query;
  const user = req.user!;
  const scope = getUserDataScope(user);
  const data = db.get();
  let list = [...data.properties];

  if (scope === 'assigned') {
    const linkedEmp = data.hrmEmployees.find(e => e.userId === user.id || e.email.toLowerCase() === user.email.toLowerCase());
    list = list.filter(
      p => p.contactAgentId === user.id || p.ownerClientId === user.id || (linkedEmp && p.assignedEmployeeId === linkedEmp.id)
    );
  } else if (scope === 'own') {
    list = list.filter(p => p.ownerClientId === user.id || p.contactAgentId === user.id);
  }

  if (status && status !== 'all') {
    list = list.filter(p => p.status === status);
  }

  if (category && category !== 'all') {
    list = list.filter(p => matchesCategoryFilter(p, String(category)));
  }

  if (search) {
    const q = String(search).toLowerCase();
    list = list.filter(
      p =>
        p.title.toLowerCase().includes(q) ||
        p.refNumber.toLowerCase().includes(q) ||
        p.city.toLowerCase().includes(q) ||
        (p.ownerName && p.ownerName.toLowerCase().includes(q))
    );
  }

  res.json({
    properties: list,
    counts: {
      total: list.length,
      published: list.filter(p => p.status === 'published').length,
      pending_review: list.filter(p => p.status === 'pending_review').length,
      draft: list.filter(p => p.status === 'draft').length,
      paused: list.filter(p => p.status === 'paused').length,
      archived: list.filter(p => p.status === 'archived').length
    }
  });
});

// 7. ADMIN / AGENT: Create new property
router.post('/admin/create', authenticateToken, requirePermission('properties', 'create'), (req: AuthenticatedRequest, res: Response): void => {
  const user = req.user!;
  const p = req.body;

  if (!p.title || (!p.listingType && !p.category) || !p.price || !p.city || !p.country) {
    res.status(400).json({ error: 'Title, category, price, city, and country are required.' });
    return;
  }

  const newId = `prop-${Date.now()}`;
  const refNumber = p.refNumber || `REA-${new Date().getFullYear()}-${Math.floor(100 + Math.random() * 900)}`;
  const numericPrice = Number(p.price);
  const propCurrency = (p.currency || db.get().companySettings.defaultCurrency || 'USD').toUpperCase();

  const validUnits = (db.get().companySettings.measurementUnits || DEFAULT_MEASUREMENT_UNITS).map(u => u.id);
  const resolvedUnit = validUnits.includes(p.sizeUnit) ? p.sizeUnit : (validUnits[0] || 'sqm');

  let assignedEmployeeId = p.assignedEmployeeId ? String(p.assignedEmployeeId) : undefined;
  let assignedEmployeeName = p.assignedEmployeeName ? sanitizePlainText(p.assignedEmployeeName, 120) : undefined;
  let resolvedAgentId = p.contactAgentId || user.id;

  if (assignedEmployeeId) {
    const dataSnap = db.get();
    const emp = dataSnap.hrmEmployees.find(e => e.id === assignedEmployeeId || e.userId === assignedEmployeeId);
    if (emp) {
      assignedEmployeeId = emp.id;
      assignedEmployeeName = emp.fullName;
      if (!p.contactAgentId && emp.userId) resolvedAgentId = emp.userId;
    } else {
      const usr = dataSnap.users.find(u => u.id === assignedEmployeeId);
      if (usr) {
        assignedEmployeeName = usr.name;
        if (!p.contactAgentId) resolvedAgentId = usr.id;
      }
    }
  }

  const newProperty: Property = {
    id: newId,
    refNumber,
    title: sanitizePlainText(p.title, 200),
    slug: `${slugify(p.title)}-${refNumber.toLowerCase()}`,
    listingType: p.listingType || 'sale',
    category: p.category || 'residential',
    transactionType: p.transactionType || (p.listingType === 'rent' ? 'rent' : 'sale'),
    price: numericPrice,
    originalPrice: numericPrice,
    originalCurrency: propCurrency,
    rentPeriod: p.rentPeriod || undefined,
    currency: propCurrency,
    country: sanitizePlainText(p.country, 80),
    region: p.region ? sanitizePlainText(p.region, 80) : sanitizePlainText(p.city, 80),
    city: sanitizePlainText(p.city, 80),
    address: p.address ? sanitizePlainText(p.address, 250) : sanitizePlainText(p.city, 80),
    hideExactAddress: !!p.hideExactAddress,
    confidentialPinMode: sanitizeConfidentialPinMode(p.confidentialPinMode),
    approximateLocation: p.approximateLocation
      ? sanitizePlainText(p.approximateLocation, 160)
      : sanitizePlainText(`${p.city}, ${p.country}`, 160),
    coordinates: sanitizeOptionalCoordinates(p.coordinates),
    approximateCoordinates: p.approximateCoordinates
      ? sanitizeOptionalCoordinates(p.approximateCoordinates)
      : undefined,
    propertySize: Number(p.propertySize) || 0,
    landSize: p.landSize ? Number(p.landSize) : undefined,
    sizeUnit: resolvedUnit,
    bedrooms: Number(p.bedrooms) || 0,
    bathrooms: Number(p.bathrooms) || 0,
    parkingSpaces: Number(p.parkingSpaces) || 0,
    yearBuilt: p.yearBuilt ? Number(p.yearBuilt) : undefined,
    condition: p.condition || 'new',
    availabilityStatus: p.availabilityStatus || 'available',
    publicationDate: p.publicationDate || new Date().toISOString().split('T')[0],
    features: Array.isArray(p.features) ? p.features : [],
    specifications: p.specifications || {},
    status: p.status || 'draft',
    description: sanitizePlainText(p.description || '', 10000),
    contactAgentId: resolvedAgentId,
    assignedEmployeeId,
    assignedEmployeeName,
    inspectionSchedule: Array.isArray(p.inspectionSchedule) ? p.inspectionSchedule : [],
    images: Array.isArray(p.images) ? p.images : [],
    videos: Array.isArray(p.videos) ? p.videos : [],
    virtualTourUrl: p.virtualTourUrl ? sanitizePlainText(String(p.virtualTourUrl), 500) : undefined,
    floorPlans: Array.isArray(p.floorPlans) ? p.floorPlans : [],
    documents: Array.isArray(p.documents) ? p.documents : [],
    history: Array.isArray(p.history) && p.history.length > 0
      ? sanitizePropertyHistory(p.history, propCurrency)
      : [
          {
            id: `hist-${Date.now()}-init`,
            date: p.publicationDate || new Date().toISOString().split('T')[0],
            category: 'listing',
            title: 'Portfolio Listing Registered',
            description: `Initial ${p.transactionType || p.listingType || 'sale'} mandate recorded in ${p.city || 'portfolio'}.`,
            price: numericPrice,
            currency: propCurrency,
            source: user.name
          }
        ],
    featured: !!p.featured,
    viewsCount: 0,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  };

  db.update(d => {
    d.properties.unshift(newProperty);
  });

  db.logAudit(user.name, 'CREATE_PROPERTY', 'properties', `Created listing ${newProperty.refNumber}: ${newProperty.title}`, user.id);

  res.status(201).json({
    success: true,
    message: 'Property created successfully.',
    property: newProperty
  });
});

// 8. ADMIN / AGENT: Update property (enforces dataScope)
router.put('/admin/:id', authenticateToken, requirePermission('properties', 'update'), (req: AuthenticatedRequest, res: Response): void => {
  const { id } = req.params;
  const updates = req.body;
  const user = req.user!;
  const scope = getUserDataScope(user);

  const dataSnap = db.get();
  const existing = dataSnap.properties.find(p => p.id === id);
  if (!existing) {
    res.status(404).json({ error: 'Property not found' });
    return;
  }
  const linkedEmp = dataSnap.hrmEmployees.find(e => e.userId === user.id || e.email.toLowerCase() === user.email.toLowerCase());
  const isAssignedToUser =
    existing.contactAgentId === user.id ||
    existing.ownerClientId === user.id ||
    (linkedEmp && existing.assignedEmployeeId === linkedEmp.id);
  if ((scope === 'assigned' || scope === 'own') && !isAssignedToUser) {
    res.status(403).json({ error: 'Access scope violation: You may only edit properties assigned to you.' });
    return;
  }

  const previousPrice = existing.originalPrice ?? existing.price;
  let updated: Property | undefined;

  db.update(d => {
    const prop = d.properties.find(p => p.id === id);
    if (!prop) return;

    const safeUpdates: Record<string, any> = {};
    for (const [k, v] of Object.entries(updates || {})) {
      if (k !== '__proto__' && k !== 'constructor' && k !== 'prototype' && k !== 'id') {
        safeUpdates[k] = v;
      }
    }

    Object.assign(prop, safeUpdates);
    if (safeUpdates.address !== undefined) prop.address = sanitizePlainText(safeUpdates.address, 250);
    if (safeUpdates.approximateLocation !== undefined) {
      prop.approximateLocation = sanitizePlainText(safeUpdates.approximateLocation, 160);
    }
    if (safeUpdates.hideExactAddress !== undefined) prop.hideExactAddress = !!safeUpdates.hideExactAddress;
    if (safeUpdates.confidentialPinMode !== undefined) {
      prop.confidentialPinMode = sanitizeConfidentialPinMode(safeUpdates.confidentialPinMode, prop.confidentialPinMode);
    }
    if (safeUpdates.coordinates !== undefined) {
      const nextCoords = sanitizeOptionalCoordinates(
        safeUpdates.coordinates,
        safeUpdates.coordinates === null ? undefined : prop.coordinates
      );
      if (nextCoords) {
        prop.coordinates = nextCoords;
      } else {
        delete prop.coordinates;
      }
    }
    if (safeUpdates.approximateCoordinates !== undefined) {
      const nextApprox = sanitizeOptionalCoordinates(safeUpdates.approximateCoordinates, undefined);
      if (nextApprox) {
        prop.approximateCoordinates = nextApprox;
      } else {
        delete prop.approximateCoordinates;
      }
    }
    if (safeUpdates.seoTitle !== undefined) prop.seoTitle = sanitizePlainText(safeUpdates.seoTitle, 180);
    if (safeUpdates.seoDescription !== undefined) prop.seoDescription = sanitizePlainText(safeUpdates.seoDescription, 400);
    if (safeUpdates.seoKeywords !== undefined) prop.seoKeywords = sanitizePlainText(safeUpdates.seoKeywords, 300);
    if (safeUpdates.ogTitle !== undefined) prop.ogTitle = sanitizePlainText(safeUpdates.ogTitle, 180);
    if (safeUpdates.ogDescription !== undefined) prop.ogDescription = sanitizePlainText(safeUpdates.ogDescription, 400);
    if (safeUpdates.ogImage !== undefined) prop.ogImage = sanitizeSafeUrl(safeUpdates.ogImage);
    if (safeUpdates.ogType !== undefined) prop.ogType = sanitizePlainText(safeUpdates.ogType, 40);
    if (safeUpdates.canonicalUrl !== undefined) prop.canonicalUrl = sanitizeSafeUrl(safeUpdates.canonicalUrl);
    if (safeUpdates.history !== undefined) {
      prop.history = sanitizePropertyHistory(safeUpdates.history, prop.originalCurrency || prop.currency || 'USD');
    }
    if (safeUpdates.price !== undefined) {
      prop.price = Number(safeUpdates.price);
      prop.originalPrice = Number(safeUpdates.price);
    }
    if (safeUpdates.currency) {
      prop.currency = String(safeUpdates.currency).toUpperCase();
      prop.originalCurrency = prop.currency;
    }

    const updatedPrice = prop.originalPrice ?? prop.price;
    if (
      safeUpdates.price !== undefined &&
      Number.isFinite(updatedPrice) &&
      updatedPrice > 0 &&
      previousPrice > 0 &&
      updatedPrice !== previousPrice &&
      safeUpdates.history === undefined
    ) {
      const currentHistory = Array.isArray(prop.history) ? [...prop.history] : [];
      const diffPct = (((updatedPrice - previousPrice) / previousPrice) * 100).toFixed(1);
      const directionLabel = updatedPrice < previousPrice ? 'Price Reduction' : 'Valuation Revision';
      currentHistory.unshift({
        id: `hist-${Date.now()}-price`,
        date: new Date().toISOString().split('T')[0],
        category: 'price_adjustment',
        title: `${directionLabel} (${Number(diffPct) > 0 ? '+' : ''}${diffPct}%)`,
        description: `Asking price updated from ${(prop.originalCurrency || prop.currency || 'USD')} ${previousPrice.toLocaleString()} to ${updatedPrice.toLocaleString()}.`,
        price: updatedPrice,
        previousPrice,
        currency: prop.originalCurrency || prop.currency || 'USD',
        source: user.name
      });
      prop.history = currentHistory;
    }
    if ('assignedEmployeeId' in safeUpdates) {
      const empId = safeUpdates.assignedEmployeeId ? String(safeUpdates.assignedEmployeeId) : '';
      if (!empId) {
        prop.assignedEmployeeId = undefined;
        prop.assignedEmployeeName = undefined;
      } else {
        const emp = d.hrmEmployees.find(e => e.id === empId || e.userId === empId);
        if (emp) {
          prop.assignedEmployeeId = emp.id;
          prop.assignedEmployeeName = emp.fullName;
          if (emp.userId) prop.contactAgentId = emp.userId;
        } else {
          const usr = d.users.find(u => u.id === empId);
          if (usr) {
            prop.assignedEmployeeId = usr.id;
            prop.assignedEmployeeName = usr.name;
            prop.contactAgentId = usr.id;
          }
        }
      }
    }
    prop.updatedAt = new Date().toISOString();
    updated = prop;
  });

  if (updated) {
    const newPrice = updated.originalPrice ?? updated.price;
    if (newPrice > 0 && previousPrice > 0 && newPrice < previousPrice) {
      dispatchPriceDropAlerts(updated, previousPrice, newPrice).catch(err =>
        console.error('Admin listing price drop alert error:', err)
      );
    }
  }

  db.logAudit(user.name, 'UPDATE_PROPERTY', 'properties', `Updated listing ${updated!.refNumber}`, user.id);

  res.json({
    success: true,
    message: 'Property updated successfully.',
    property: updated
  });
});

// 9. ADMIN: Change property status (publish, pause, archive, approve, reject)
router.patch('/admin/:id/status', authenticateToken, requirePermission('properties', 'publish'), (req: AuthenticatedRequest, res: Response): void => {
  const { id } = req.params;
  const { status, rejectionReason } = req.body as { status: PropertyStatus; rejectionReason?: string };
  const user = req.user!;

  const validStatuses: PropertyStatus[] = ['draft', 'pending_review', 'published', 'paused', 'archived', 'rejected'];
  if (!validStatuses.includes(status)) {
    res.status(400).json({ error: `Invalid status. Must be one of: ${validStatuses.join(', ')}` });
    return;
  }

  let updated: Property | undefined;

  db.update(d => {
    const prop = d.properties.find(p => p.id === id);
    if (!prop) return;

    prop.status = status;
    if (status === 'published') {
      if (!prop.publicationDate) {
        prop.publicationDate = new Date().toISOString().split('T')[0];
      }
      const existingHistory = Array.isArray(prop.history) ? prop.history : [];
      if (!existingHistory.some(h => h.category === 'listing' && h.title.toLowerCase().includes('published'))) {
        prop.history = [
          {
            id: `hist-${Date.now()}-pub`,
            date: prop.publicationDate,
            category: 'listing',
            title: 'Public Market Launch',
            description: `Released to public portfolio at ${(prop.originalCurrency || prop.currency || 'USD')} ${(prop.originalPrice ?? prop.price).toLocaleString()}.`,
            price: prop.originalPrice ?? prop.price,
            currency: prop.originalCurrency || prop.currency || 'USD',
            source: user.name
          },
          ...existingHistory
        ];
      }
    }
    if (rejectionReason !== undefined) {
      prop.rejectionReason = sanitizePlainText(rejectionReason, 500);
    }
    prop.updatedAt = new Date().toISOString();
    updated = prop;

    if (prop.ownerClientId && (status === 'published' || status === 'rejected')) {
      d.notifications.unshift({
        id: `inapp-${Date.now()}`,
        userId: prop.ownerClientId,
        title: status === 'published' ? 'Your Property Listing Was Approved' : 'Property Listing Status Updated',
        message: status === 'published'
          ? `'${prop.title}' (${prop.refNumber}) is now published.`
          : `'${prop.title}' status changed to ${status}.`,
        category: 'property',
        link: '/client',
        isRead: false,
        createdAt: new Date().toISOString()
      });
    }
  });

  if (!updated) {
    res.status(404).json({ error: 'Property not found' });
    return;
  }

  db.logAudit(user.name, 'PROPERTY_STATUS_CHANGE', 'properties', `Changed status of ${updated.refNumber} to '${status}'`, user.id);

  res.json({
    success: true,
    message: `Property status updated to '${status}'.`,
    property: updated
  });
});

// 10. ADMIN: Duplicate property
router.post('/admin/:id/duplicate', authenticateToken, requirePermission('properties', 'create'), (req: AuthenticatedRequest, res: Response): void => {
  const { id } = req.params;
  const user = req.user!;
  const source = db.get().properties.find(p => p.id === id);

  if (!source) {
    res.status(404).json({ error: 'Source property not found' });
    return;
  }

  const newId = `prop-${Date.now()}`;
  const refNumber = `REA-COPY-${Math.floor(1000 + Math.random() * 9000)}`;

  const duplicated: Property = {
    ...JSON.parse(JSON.stringify(source)),
    id: newId,
    refNumber,
    title: `${source.title} (Copy)`,
    slug: `${slugify(source.title)}-copy-${refNumber.toLowerCase()}`,
    status: 'draft',
    viewsCount: 0,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  };

  db.update(d => {
    d.properties.unshift(duplicated);
  });

  db.logAudit(user.name, 'DUPLICATE_PROPERTY', 'properties', `Duplicated ${source.refNumber} into ${newId}`, user.id);

  res.json({
    success: true,
    message: 'Property duplicated successfully as draft.',
    property: duplicated
  });
});

// 11. ADMIN: Delete property (enforces dataScope)
router.delete('/admin/:id', authenticateToken, requirePermission('properties', 'delete'), (req: AuthenticatedRequest, res: Response): void => {
  const { id } = req.params;
  const user = req.user!;
  const scope = getUserDataScope(user);

  const existing = db.get().properties.find(p => p.id === id);
  if (!existing) {
    res.status(404).json({ error: 'Property not found' });
    return;
  }
  if ((scope === 'assigned' || scope === 'own') && existing.contactAgentId !== user.id && existing.ownerClientId !== user.id) {
    res.status(403).json({ error: 'Access scope violation: You may only delete your own assigned properties.' });
    return;
  }

  const deletedRef = existing.refNumber;
  db.update(d => {
    const idx = d.properties.findIndex(p => p.id === id);
    if (idx !== -1) d.properties.splice(idx, 1);
  });

  db.logAudit(user.name, 'DELETE_PROPERTY', 'properties', `Deleted property ${deletedRef}`, user.id);

  res.json({
    success: true,
    message: `Property ${deletedRef} was deleted permanently.`
  });
});

export default router;
