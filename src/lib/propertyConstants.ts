import type {
  PropertyCategory,
  TransactionType,
  UnitSystem,
  DynamicPropertyCategory,
  DynamicMeasurementUnit
} from '../types/index.ts';

export const PROPERTY_CATEGORIES: Array<{
  id: PropertyCategory | 'all' | string;
  label: string;
  shortLabel: string;
  description: string;
}> = [
  { id: 'all', label: 'All Categories', shortLabel: 'All', description: 'Complete global portfolio' },
  { id: 'residential', label: 'Residential Properties', shortLabel: 'Residential', description: 'Primary residences and family estates' },
  { id: 'commercial', label: 'Commercial Properties', shortLabel: 'Commercial', description: 'Institutional buildings and mixed-use towers' },
  { id: 'apartment', label: 'Apartments & Flats', shortLabel: 'Apartments', description: 'Urban penthouses, lofts, and city residences' },
  { id: 'house_villa', label: 'Houses & Villas', shortLabel: 'Houses & Villas', description: 'Detached architectural villas and coastal manors' },
  { id: 'land_plot', label: 'Land & Plots', shortLabel: 'Land & Plots', description: 'Vineyards, islands, and development parcels' },
  { id: 'rental', label: 'Rental Properties', shortLabel: 'Rentals', description: 'Executive residences and seasonal leases' },
  { id: 'luxury', label: 'Luxury Properties', shortLabel: 'Luxury', description: 'Ultra-prime trophy estates and penthouses' },
  { id: 'office_retail', label: 'Offices & Retail', shortLabel: 'Offices & Retail', description: 'Grade-A corporate suites and flagship retail' },
  { id: 'industrial', label: 'Industrial Properties', shortLabel: 'Industrial', description: 'Logistics hubs, warehouses, and tech parks' },
  { id: 'international_investment', label: 'International Investment', shortLabel: 'Intl Investment', description: 'Cross-border yield and residency portfolios' }
];

export const TRANSACTION_TYPES: Array<{ id: TransactionType; label: string }> = [
  { id: 'sale', label: 'For Sale' },
  { id: 'rent', label: 'For Rent' },
  { id: 'lease', label: 'Commercial Lease' },
  { id: 'auction', label: 'Private Auction' },
  { id: 'investment', label: 'Investment Mandate' }
];

export const UNIT_SYSTEMS: Array<DynamicMeasurementUnit> = [
  { id: 'sqm', label: 'Square Metres (m²)', short: 'm²', toSqmFactor: 1 },
  { id: 'sqft', label: 'Square Feet (sq ft)', short: 'sq ft', toSqmFactor: 0.092903 },
  { id: 'acres', label: 'Acres', short: 'acres', toSqmFactor: 4046.86 },
  { id: 'hectares', label: 'Hectares (ha)', short: 'ha', toSqmFactor: 10000 }
];

export function getCategoryLabel(
  category?: string,
  fallbackListingType?: string,
  customCategories?: DynamicPropertyCategory[]
): string {
  const key = category || fallbackListingType || 'residential';
  if (customCategories && customCategories.length > 0) {
    const dyn = customCategories.find(c => c.id === key);
    if (dyn) return dyn.shortLabel || dyn.label;
  }
  const match = PROPERTY_CATEGORIES.find(c => c.id === key);
  if (match) return match.shortLabel;
  const legacyMap: Record<string, string> = {
    sale: 'For Sale',
    rent: 'Rental',
    land: 'Land & Plots',
    commercial: 'Commercial',
    other: 'Exclusive'
  };
  return legacyMap[key] || key.replace(/_/g, ' ');
}

export function getTransactionLabel(tx?: string, fallbackListingType?: string): string {
  const key = (tx || fallbackListingType || 'sale').toLowerCase();
  const match = TRANSACTION_TYPES.find(t => t.id === key);
  if (match) return match.label;
  if (key === 'land' || key === 'commercial') return 'For Sale';
  return key.charAt(0).toUpperCase() + key.slice(1);
}
