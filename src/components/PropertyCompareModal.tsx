import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  X,
  Scale,
  Check,
  Minus,
  MapPin,
  ArrowUpRight,
  Sparkles,
  Eye,
  Trash2
} from 'lucide-react';
import { useCompany } from '../context/CompanyContext.tsx';
import { getCategoryLabel, getTransactionLabel } from '../lib/propertyConstants.ts';
import type { Property, UnitSystem } from '../types/index.ts';

interface PropertyCompareModalProps {
  isOpen: boolean;
  properties: Property[];
  onClose: () => void;
  onRemoveProperty: (property: Property) => void;
  onClearAll: () => void;
  onNavigate: (path: string) => void;
}

const BUILTIN_SQM_FACTORS: Record<string, number> = {
  sqm: 1,
  sqft: 0.092903,
  acres: 4046.86,
  hectares: 10000
};

export const PropertyCompareModal: React.FC<PropertyCompareModalProps> = ({
  isOpen,
  properties,
  onClose,
  onRemoveProperty,
  onClearAll,
  onNavigate
}) => {
  const {
    currencies,
    selectedCurrency,
    selectedUnit,
    selectedLanguage,
    measurementUnits,
    propertyCategories,
    convertPrice,
    formatPrice,
    formatOriginalPrice,
    formatArea
  } = useCompany();

  const [differencesOnly, setDifferencesOnly] = useState(false);
  const [highlightDifferences, setHighlightDifferences] = useState(true);

  useEffect(() => {
    if (!isOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [isOpen, onClose]);

  const toSqm = (amount?: number, unit: UnitSystem = 'sqm'): number => {
    if (!amount || amount <= 0) return 0;
    const def = measurementUnits.find(u => u.id === unit);
    const factor = def?.toSqmFactor || BUILTIN_SQM_FACTORS[unit] || 1;
    return amount * factor;
  };

  const activeUnitDef = useMemo(
    () => measurementUnits.find(u => u.id === selectedUnit) || measurementUnits[0],
    [measurementUnits, selectedUnit]
  );
  const activeUnitShort = activeUnitDef?.short || selectedUnit;
  const activeUnitFactor = activeUnitDef?.toSqmFactor || BUILTIN_SQM_FACTORS[selectedUnit] || 1;

  const formatConvertedCurrencyOnly = (convertedAmount: number): string => {
    const def = currencies.find(c => c.code === selectedCurrency.toUpperCase());
    const symbol = def?.symbol || `${selectedCurrency} `;
    const locale = def?.locale || 'en-US';
    const decimals = def?.decimals ?? (Math.abs(convertedAmount) < 1000 ? 2 : 0);
    return `${symbol}${new Intl.NumberFormat(locale, {
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals
    }).format(convertedAmount)}`;
  };

  const metrics = useMemo(() => {
    return properties.map(p => {
      const origCurr = (p.originalCurrency || p.currency || 'USD').toUpperCase();
      const origAmt = p.originalPrice ?? p.price;
      const convertedPrice = convertPrice(origAmt, origCurr, selectedCurrency);
      const internalSqm = toSqm(p.propertySize, p.sizeUnit);
      const landSqm = toSqm(p.landSize, p.sizeUnit);
      const internalInSelectedUnit = internalSqm > 0 ? internalSqm / activeUnitFactor : 0;
      const pricePerUnit =
        convertedPrice > 0 && internalInSelectedUnit > 0
          ? convertedPrice / internalInSelectedUnit
          : 0;

      const normalizedFeatures = new Map<string, string>();
      (p.features || []).forEach(f => {
        const trimmed = (f || '').trim();
        if (trimmed) normalizedFeatures.set(trimmed.toLowerCase(), trimmed);
      });

      return {
        property: p,
        origCurr,
        origAmt,
        convertedPrice,
        internalSqm,
        landSqm,
        pricePerUnit,
        normalizedFeatures
      };
    });
  }, [properties, convertPrice, selectedCurrency, activeUnitFactor, measurementUnits]);

  const lowestConvertedPrice = useMemo(() => {
    const valid = metrics.map(m => m.convertedPrice).filter(v => v > 0);
    return valid.length > 0 ? Math.min(...valid) : 0;
  }, [metrics]);

  const lowestPricePerUnit = useMemo(() => {
    const valid = metrics.map(m => m.pricePerUnit).filter(v => v > 0);
    return valid.length > 0 ? Math.min(...valid) : 0;
  }, [metrics]);

  const maxInternalSqm = useMemo(() => {
    const valid = metrics.map(m => m.internalSqm).filter(v => v > 0);
    return valid.length > 0 ? Math.max(...valid) : 0;
  }, [metrics]);

  const maxLandSqm = useMemo(() => {
    const valid = metrics.map(m => m.landSqm).filter(v => v > 0);
    return valid.length > 0 ? Math.max(...valid) : 0;
  }, [metrics]);

  const maxBedrooms = useMemo(() => {
    const valid = properties.map(p => p.bedrooms || 0);
    return valid.length > 0 ? Math.max(...valid) : 0;
  }, [properties]);

  const maxBathrooms = useMemo(() => {
    const valid = properties.map(p => p.bathrooms || 0);
    return valid.length > 0 ? Math.max(...valid) : 0;
  }, [properties]);

  const newestYear = useMemo(() => {
    const valid = properties.map(p => p.yearBuilt || 0).filter(v => v > 0);
    return valid.length > 0 ? Math.max(...valid) : 0;
  }, [properties]);

  // Aggregate & classify features into Unique/Differentiating vs Shared across all selected properties
  const featureAnalysis = useMemo(() => {
    const catalog = new Map<string, { key: string; label: string; count: number; owners: string[] }>();
    metrics.forEach(({ property, normalizedFeatures }) => {
      normalizedFeatures.forEach((label, key) => {
        const existing = catalog.get(key);
        if (existing) {
          existing.count += 1;
          existing.owners.push(property.id);
        } else {
          catalog.set(key, { key, label, count: 1, owners: [property.id] });
        }
      });
    });

    const all = Array.from(catalog.values());
    const differentiating = all
      .filter(f => f.count < properties.length)
      .sort((a, b) => a.count - b.count || a.label.localeCompare(b.label));
    const shared = all
      .filter(f => f.count === properties.length && properties.length > 1)
      .sort((a, b) => a.label.localeCompare(b.label));

    const exclusiveByPropId: Record<string, string[]> = {};
    properties.forEach(p => {
      exclusiveByPropId[p.id] = all
        .filter(f => f.count === 1 && f.owners[0] === p.id)
        .map(f => f.label);
    });

    return { differentiating, shared, exclusiveByPropId, totalCount: all.length };
  }, [metrics, properties]);

  if (!isOpen || properties.length === 0) return null;

  const hasMixedTransactions =
    new Set(properties.map(p => (p.transactionType || p.listingType || 'sale').toLowerCase())).size > 1;

  const priceDiffers =
    properties.length > 1 && new Set(metrics.map(m => Math.round(m.convertedPrice))).size > 1;
  const pricePerUnitDiffers =
    properties.length > 1 && new Set(metrics.map(m => Math.round(m.pricePerUnit))).size > 1;
  const areaDiffers =
    properties.length > 1 && new Set(metrics.map(m => Math.round(m.internalSqm))).size > 1;
  const landDiffers =
    properties.length > 1 && new Set(metrics.map(m => Math.round(m.landSqm))).size > 1;

  interface SpecRowDef {
    id: string;
    label: string;
    differs: boolean;
    renderCell: (m: (typeof metrics)[number]) => React.ReactNode;
  }

  const specRows: SpecRowDef[] = [
    {
      id: 'category',
      label: 'Asset Class',
      differs:
        properties.length > 1 &&
        new Set(properties.map(p => getCategoryLabel(p.category, p.listingType, propertyCategories))).size > 1,
      renderCell: ({ property }) => (
        <span className="font-medium text-stone-800 dark:text-stone-200">
          {getCategoryLabel(property.category, property.listingType, propertyCategories)}
        </span>
      )
    },
    {
      id: 'transaction',
      label: 'Transaction Type',
      differs: hasMixedTransactions,
      renderCell: ({ property }) => (
        <span className="font-medium text-stone-800 dark:text-stone-200">
          {getTransactionLabel(property.transactionType, property.listingType)}
        </span>
      )
    },
    {
      id: 'bedrooms',
      label: 'Bedrooms',
      differs: properties.length > 1 && new Set(properties.map(p => p.bedrooms)).size > 1,
      renderCell: ({ property }) => {
        const isTop = properties.length > 1 && property.bedrooms === maxBedrooms && maxBedrooms > 0;
        return (
          <div className="flex items-center gap-2 tabular-nums">
            <span className={`font-semibold ${isTop && highlightDifferences ? 'text-amber-700 dark:text-amber-400' : ''}`}>
              {property.bedrooms}
            </span>
            {isTop && highlightDifferences && (
              <span className="text-[10px] font-semibold uppercase tracking-wider text-amber-700 dark:text-amber-400">
                Most
              </span>
            )}
          </div>
        );
      }
    },
    {
      id: 'bathrooms',
      label: 'Bathrooms',
      differs: properties.length > 1 && new Set(properties.map(p => p.bathrooms)).size > 1,
      renderCell: ({ property }) => {
        const isTop = properties.length > 1 && property.bathrooms === maxBathrooms && maxBathrooms > 0;
        return (
          <div className="flex items-center gap-2 tabular-nums">
            <span className={`font-semibold ${isTop && highlightDifferences ? 'text-amber-700 dark:text-amber-400' : ''}`}>
              {property.bathrooms}
            </span>
            {isTop && highlightDifferences && (
              <span className="text-[10px] font-semibold uppercase tracking-wider text-amber-700 dark:text-amber-400">
                Most
              </span>
            )}
          </div>
        );
      }
    },
    {
      id: 'parking',
      label: 'Parking Bays',
      differs: properties.length > 1 && new Set(properties.map(p => p.parkingSpaces)).size > 1,
      renderCell: ({ property }) => <span className="tabular-nums">{property.parkingSpaces || 0}</span>
    },
    {
      id: 'yearBuilt',
      label: 'Year Built',
      differs: properties.length > 1 && new Set(properties.map(p => p.yearBuilt || 0)).size > 1,
      renderCell: ({ property }) => {
        const isNewest = properties.length > 1 && property.yearBuilt === newestYear && newestYear > 0;
        return (
          <div className="flex items-center gap-2 tabular-nums">
            <span>{property.yearBuilt || '—'}</span>
            {isNewest && highlightDifferences && (
              <span className="text-[10px] font-semibold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                Newest
              </span>
            )}
          </div>
        );
      }
    },
    {
      id: 'condition',
      label: 'Condition',
      differs: properties.length > 1 && new Set(properties.map(p => p.condition)).size > 1,
      renderCell: ({ property }) => (
        <span className="capitalize">{(property.condition || 'excellent').replace('_', ' ')}</span>
      )
    },
    {
      id: 'availability',
      label: 'Availability',
      differs:
        properties.length > 1 &&
        new Set(properties.map(p => p.availabilityStatus || 'available')).size > 1,
      renderCell: ({ property }) => (
        <span className="capitalize">{(property.availabilityStatus || 'available').replace('_', ' ')}</span>
      )
    },
    {
      id: 'addressPrivacy',
      label: 'Address Disclosure',
      differs: properties.length > 1 && new Set(properties.map(p => !!p.hideExactAddress)).size > 1,
      renderCell: ({ property }) => (
        <span className="text-stone-600 dark:text-stone-400">
          {property.hideExactAddress ? 'Discreet (Private Location)' : 'Exact Street Disclosed'}
        </span>
      )
    }
  ];

  const visibleSpecRows = differencesOnly ? specRows.filter(r => r.differs) : specRows;

  return createPortal(
    <div
      className="fixed inset-0 z-[200] bg-black/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5 overflow-y-auto"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-white dark:bg-stone-950 rounded-2xl border border-stone-200 dark:border-stone-800 w-full max-w-6xl shadow-2xl flex flex-col max-h-[92vh] overflow-hidden text-stone-900 dark:text-stone-100"
      >
        {/* Header Toolbar */}
        <div className="px-5 sm:px-6 py-4 border-b border-stone-200 dark:border-stone-800 bg-stone-50 dark:bg-stone-900 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-amber-700 dark:text-amber-400 shrink-0">
              <Scale className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-serif text-lg sm:text-xl font-bold tracking-tight">
                Side-by-Side Portfolio Comparison
              </h3>
              <p className="text-xs text-stone-500 dark:text-stone-400 tabular-nums">
                Comparing {properties.length} {properties.length === 1 ? 'residence' : 'residences'} · Values normalized to {selectedCurrency} & {activeUnitShort}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {properties.length > 1 && (
              <>
                <button
                  type="button"
                  onClick={() => setHighlightDifferences(prev => !prev)}
                  className={`px-3 py-1.5 rounded-lg border text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                    highlightDifferences
                      ? 'bg-amber-600/15 border-amber-500/40 text-amber-800 dark:text-amber-300'
                      : 'bg-white dark:bg-stone-950 border-stone-200 dark:border-stone-800 text-stone-600 dark:text-stone-400'
                  }`}
                >
                  Highlight Differences
                </button>
                <button
                  type="button"
                  onClick={() => setDifferencesOnly(prev => !prev)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                    differencesOnly
                      ? 'bg-stone-900 text-amber-300 dark:bg-amber-600 dark:text-stone-950 border-stone-900 dark:border-amber-500'
                      : 'bg-white dark:bg-stone-950 border-stone-200 dark:border-stone-800 text-stone-600 dark:text-stone-400'
                  }`}
                >
                  <Eye className="w-3.5 h-3.5" />
                  <span>Differences Only</span>
                </button>
              </>
            )}

            <button
              type="button"
              onClick={() => {
                onClearAll();
                onClose();
              }}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-stone-200 dark:border-stone-800 text-xs font-medium text-stone-500 hover:text-red-600 dark:text-stone-400 dark:hover:text-red-400 whitespace-nowrap cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Clear</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-lg text-stone-500 hover:text-stone-900 dark:text-stone-400 dark:hover:text-white hover:bg-stone-200/70 dark:hover:bg-stone-800 cursor-pointer"
              aria-label="Close comparison"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Single Property Prompt */}
        {properties.length === 1 && (
          <div className="px-6 py-3 bg-amber-50 dark:bg-amber-950/30 border-b border-amber-200/70 dark:border-amber-900/50 text-xs text-amber-800 dark:text-amber-300 flex items-center justify-between gap-3">
            <span>Select at least one more property (up to 4 total) from the catalog to unlock price delta and difference highlighting.</span>
            <button
              type="button"
              onClick={onClose}
              className="font-semibold underline whitespace-nowrap cursor-pointer"
            >
              Add More Listings
            </button>
          </div>
        )}

        {/* Comparative Matrix Scroll Region */}
        <div className="overflow-auto flex-1">
          <table className="w-full text-xs text-left border-collapse min-w-[700px]">
            {/* Sticky Property Cards Header */}
            <thead className="sticky top-0 z-20 bg-white dark:bg-stone-950 shadow-sm">
              <tr className="border-b border-stone-200 dark:border-stone-800 align-top">
                <th className="p-4 w-44 text-[11px] font-semibold uppercase tracking-wider text-stone-500 dark:text-stone-400 align-bottom bg-stone-50/90 dark:bg-stone-900/90">
                  Property Overview
                </th>
                {metrics.map(({ property }) => {
                  const mainImg =
                    property.images?.find(i => i.isMain)?.url || property.images?.[0]?.url || '';
                  return (
                    <th key={property.id} className="p-4 min-w-[215px] font-normal border-l border-stone-200 dark:border-stone-800">
                      <div className="space-y-2.5">
                        <div className="relative aspect-[16/10] rounded-xl overflow-hidden bg-stone-900 border border-stone-200 dark:border-stone-800 group">
                          {mainImg ? (
                            <img
                              src={mainImg}
                              alt={property.title}
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                            />
                          ) : (
                            <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-stone-800 to-stone-950 text-stone-400 text-[11px] px-3 text-center">
                              {property.title}
                            </div>
                          )}
                          <button
                            type="button"
                            onClick={() => onRemoveProperty(property)}
                            className="absolute top-2 right-2 w-7 h-7 rounded-lg bg-black/70 hover:bg-red-600 text-white flex items-center justify-center transition-colors cursor-pointer"
                            title="Remove from comparison"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        <div>
                          <div className="flex items-center justify-between gap-2 text-[10px] font-mono text-stone-500 dark:text-stone-400 uppercase">
                            <span>{property.refNumber}</span>
                            <span>{getTransactionLabel(property.transactionType, property.listingType)}</span>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              onClose();
                              onNavigate(`/properties/${property.slug || property.id}`);
                            }}
                            className="mt-0.5 font-serif text-sm font-bold text-left text-stone-900 dark:text-white hover:text-amber-600 dark:hover:text-amber-400 inline-flex items-start gap-1 cursor-pointer leading-snug"
                          >
                            <span className="line-clamp-2">{property.title}</span>
                            <ArrowUpRight className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                          </button>
                          <p className="mt-1 text-[11px] text-stone-500 dark:text-stone-400 flex items-center gap-1">
                            <MapPin className="w-3 h-3 text-amber-600 dark:text-amber-400 shrink-0" />
                            <span className="truncate">{property.city}, {property.country}</span>
                          </p>
                        </div>
                      </div>
                    </th>
                  );
                })}
              </tr>
            </thead>

            <tbody className="divide-y divide-stone-100 dark:divide-stone-800/80">
              {/* SECTION 1: PRICE & VALUATION */}
              <tr className="bg-stone-100/80 dark:bg-stone-900/80">
                <td
                  colSpan={properties.length + 1}
                  className="px-4 py-2 text-[10px] font-bold uppercase tracking-[0.18em] text-amber-700 dark:text-amber-400"
                >
                  Valuation & Price Comparison ({selectedCurrency})
                </td>
              </tr>

              {/* Converted Price Row */}
              <tr className={highlightDifferences && priceDiffers ? 'bg-amber-500/[0.04]' : ''}>
                <td className="p-3.5 font-semibold text-stone-600 dark:text-stone-300 bg-stone-50/70 dark:bg-stone-900/40">
                  <div>Asking Price</div>
                  {priceDiffers && highlightDifferences && (
                    <span className="text-[10px] font-normal text-amber-700 dark:text-amber-400">
                      {hasMixedTransactions ? 'Mixed sale/rent' : 'Variance vs lowest'}
                    </span>
                  )}
                </td>
                {metrics.map(m => {
                  const isLowest =
                    properties.length > 1 &&
                    !hasMixedTransactions &&
                    lowestConvertedPrice > 0 &&
                    Math.abs(m.convertedPrice - lowestConvertedPrice) < 1;
                  const delta = m.convertedPrice - lowestConvertedPrice;
                  const deltaPct =
                    lowestConvertedPrice > 0 ? (delta / lowestConvertedPrice) * 100 : 0;
                  const showNative = m.origCurr !== selectedCurrency.toUpperCase();

                  return (
                    <td
                      key={m.property.id}
                      className="p-3.5 border-l border-stone-200 dark:border-stone-800 tabular-nums align-top"
                    >
                      <div className="font-serif text-base font-bold text-stone-900 dark:text-white">
                        {formatPrice(m.origAmt, m.property.rentPeriod, m.origCurr)}
                      </div>
                      {showNative && (
                        <div className="text-[11px] font-mono text-stone-500 dark:text-stone-400 mt-0.5">
                          Orig: {formatOriginalPrice(m.origAmt, m.origCurr, m.property.rentPeriod)}
                        </div>
                      )}
                      {properties.length > 1 && !hasMixedTransactions && highlightDifferences && (
                        <div className="mt-1">
                          {isLowest ? (
                            <span className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                              Lowest Price Baseline
                            </span>
                          ) : delta > 0 ? (
                            <span className="text-[11px] font-medium text-amber-700 dark:text-amber-400">
                              +{formatConvertedCurrencyOnly(delta)} ({deltaPct.toFixed(1)}% higher)
                            </span>
                          ) : null}
                        </div>
                      )}
                    </td>
                  );
                })}
              </tr>

              {/* Price per Selected Area Unit Row */}
              {(!differencesOnly || pricePerUnitDiffers) && (
                <tr className={highlightDifferences && pricePerUnitDiffers ? 'bg-amber-500/[0.04]' : ''}>
                  <td className="p-3.5 font-semibold text-stone-600 dark:text-stone-300 bg-stone-50/70 dark:bg-stone-900/40">
                    Price per {activeUnitShort}
                  </td>
                  {metrics.map(m => {
                    const isBestRatio =
                      properties.length > 1 &&
                      !hasMixedTransactions &&
                      lowestPricePerUnit > 0 &&
                      m.pricePerUnit > 0 &&
                      Math.abs(m.pricePerUnit - lowestPricePerUnit) < 0.5;
                    return (
                      <td
                        key={m.property.id}
                        className="p-3.5 border-l border-stone-200 dark:border-stone-800 tabular-nums"
                      >
                        {m.pricePerUnit > 0 ? (
                          <div className="flex flex-wrap items-baseline gap-2">
                            <span className="font-semibold text-stone-900 dark:text-stone-100">
                              {formatConvertedCurrencyOnly(m.pricePerUnit)} / {activeUnitShort}
                            </span>
                            {isBestRatio && highlightDifferences && (
                              <span className="text-[10px] font-semibold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                                Best Ratio
                              </span>
                            )}
                          </div>
                        ) : (
                          <span className="text-stone-400">—</span>
                        )}
                      </td>
                    );
                  })}
                </tr>
              )}

              {/* SECTION 2: AREA & ARCHITECTURAL SCALE */}
              <tr className="bg-stone-100/80 dark:bg-stone-900/80">
                <td
                  colSpan={properties.length + 1}
                  className="px-4 py-2 text-[10px] font-bold uppercase tracking-[0.18em] text-amber-700 dark:text-amber-400"
                >
                  Area & Architectural Specifications
                </td>
              </tr>

              {/* Internal Area Normalized Comparison */}
              {(!differencesOnly || areaDiffers) && (
                <tr className={highlightDifferences && areaDiffers ? 'bg-amber-500/[0.04]' : ''}>
                  <td className="p-3.5 font-semibold text-stone-600 dark:text-stone-300 bg-stone-50/70 dark:bg-stone-900/40">
                    <div>Internal Area</div>
                    <span className="text-[10px] font-normal text-stone-500 dark:text-stone-400">
                      Normalized scale
                    </span>
                  </td>
                  {metrics.map(m => {
                    const pct = maxInternalSqm > 0 ? Math.min(100, (m.internalSqm / maxInternalSqm) * 100) : 0;
                    const isLargest =
                      properties.length > 1 &&
                      maxInternalSqm > 0 &&
                      Math.abs(m.internalSqm - maxInternalSqm) < 0.5;
                    const areaDiffPct =
                      maxInternalSqm > 0 && m.internalSqm > 0
                        ? ((maxInternalSqm - m.internalSqm) / maxInternalSqm) * 100
                        : 0;
                    return (
                      <td
                        key={m.property.id}
                        className="p-3.5 border-l border-stone-200 dark:border-stone-800 tabular-nums"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-stone-900 dark:text-white">
                            {m.property.propertySize
                              ? formatArea(m.property.propertySize, m.property.sizeUnit)
                              : '—'}
                          </span>
                          {isLargest && highlightDifferences && (
                            <span className="text-[10px] font-semibold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                              Largest
                            </span>
                          )}
                        </div>
                        {m.internalSqm > 0 && maxInternalSqm > 0 && (
                          <div className="mt-1.5 space-y-1">
                            <div className="h-1.5 w-full rounded-full bg-stone-200 dark:bg-stone-800 overflow-hidden">
                              <div
                                className={`h-full rounded-full ${
                                  isLargest ? 'bg-emerald-500' : 'bg-amber-500'
                                }`}
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                            {!isLargest && areaDiffPct > 0.5 && highlightDifferences && (
                              <div className="text-[10px] text-stone-500 dark:text-stone-400">
                                {areaDiffPct.toFixed(0)}% smaller than largest
                              </div>
                            )}
                          </div>
                        )}
                      </td>
                    );
                  })}
                </tr>
              )}

              {/* Land / Plot Area */}
              {(!differencesOnly || landDiffers) && (
                <tr className={highlightDifferences && landDiffers ? 'bg-amber-500/[0.04]' : ''}>
                  <td className="p-3.5 font-semibold text-stone-600 dark:text-stone-300 bg-stone-50/70 dark:bg-stone-900/40">
                    Land / Plot Size
                  </td>
                  {metrics.map(m => {
                    const isLargestPlot =
                      properties.length > 1 &&
                      maxLandSqm > 0 &&
                      Math.abs(m.landSqm - maxLandSqm) < 0.5;
                    return (
                      <td
                        key={m.property.id}
                        className="p-3.5 border-l border-stone-200 dark:border-stone-800 tabular-nums"
                      >
                        {m.property.landSize ? (
                          <div className="flex items-center gap-2">
                            <span className="font-semibold">
                              {formatArea(m.property.landSize, m.property.sizeUnit)}
                            </span>
                            {isLargestPlot && highlightDifferences && (
                              <span className="text-[10px] font-semibold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                                Largest Plot
                              </span>
                            )}
                          </div>
                        ) : (
                          <span className="text-stone-400">—</span>
                        )}
                      </td>
                    );
                  })}
                </tr>
              )}

              {/* Remaining Architectural Spec Rows */}
              {visibleSpecRows.map(row => (
                <tr
                  key={row.id}
                  className={highlightDifferences && row.differs ? 'bg-amber-500/[0.04]' : ''}
                >
                  <td className="p-3.5 font-semibold text-stone-600 dark:text-stone-300 bg-stone-50/70 dark:bg-stone-900/40">
                    <div className="flex items-center justify-between gap-2">
                      <span>{row.label}</span>
                      {highlightDifferences && row.differs && (
                        <span className="w-1.5 h-1.5 rounded-full bg-amber-500 shrink-0" title="Differs across selections" />
                      )}
                    </div>
                  </td>
                  {metrics.map(m => (
                    <td
                      key={m.property.id}
                      className="p-3.5 border-l border-stone-200 dark:border-stone-800"
                    >
                      {row.renderCell(m)}
                    </td>
                  ))}
                </tr>
              ))}

              {/* SECTION 3: UNIQUE & SHARED FEATURES */}
              <tr className="bg-stone-100/80 dark:bg-stone-900/80">
                <td
                  colSpan={properties.length + 1}
                  className="px-4 py-2 text-[10px] font-bold uppercase tracking-[0.18em] text-amber-700 dark:text-amber-400"
                >
                  Unique & Shared Amenities ({featureAnalysis.totalCount} total)
                </td>
              </tr>

              {/* Standout Exclusive Features Summary Row */}
              {properties.length > 1 && (
                <tr className="bg-amber-500/[0.05]">
                  <td className="p-3.5 font-semibold text-amber-800 dark:text-amber-300 bg-stone-50/70 dark:bg-stone-900/40 align-top">
                    <div className="inline-flex items-center gap-1.5">
                      <Sparkles className="w-3.5 h-3.5 shrink-0" />
                      <span>Exclusive to Residence</span>
                    </div>
                  </td>
                  {properties.map(p => {
                    const exclusives = featureAnalysis.exclusiveByPropId[p.id] || [];
                    return (
                      <td
                        key={p.id}
                        className="p-3.5 border-l border-stone-200 dark:border-stone-800 align-top"
                      >
                        {exclusives.length > 0 ? (
                          <ul className="space-y-1 text-[11px] text-stone-800 dark:text-stone-200">
                            {exclusives.map(item => (
                              <li key={item} className="flex items-start gap-1.5">
                                <span className="text-amber-600 dark:text-amber-400 font-bold">·</span>
                                <span>{item}</span>
                              </li>
                            ))}
                          </ul>
                        ) : (
                          <span className="text-[11px] text-stone-400">
                            No exclusive features vs. other selections
                          </span>
                        )}
                      </td>
                    );
                  })}
                </tr>
              )}

              {/* Individual Differentiating Feature Rows */}
              {featureAnalysis.differentiating.map(feat => (
                <tr key={feat.key} className={highlightDifferences ? 'bg-amber-500/[0.03]' : ''}>
                  <td className="p-3 px-3.5 text-stone-700 dark:text-stone-200 bg-stone-50/70 dark:bg-stone-900/40 font-medium">
                    <div className="flex items-center justify-between gap-2">
                      <span>{feat.label}</span>
                      {feat.count === 1 && properties.length > 1 && (
                        <span className="text-[10px] font-semibold uppercase tracking-wider text-amber-700 dark:text-amber-400 shrink-0">
                          Unique
                        </span>
                      )}
                    </div>
                  </td>
                  {metrics.map(m => {
                    const hasFeature = m.normalizedFeatures.has(feat.key);
                    return (
                      <td
                        key={m.property.id}
                        className="p-3 px-3.5 border-l border-stone-200 dark:border-stone-800"
                      >
                        {hasFeature ? (
                          <span className="inline-flex items-center gap-1.5 text-emerald-700 dark:text-emerald-400 font-semibold">
                            <Check className="w-3.5 h-3.5" />
                            <span>Included</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-stone-400 dark:text-stone-600">
                            <Minus className="w-3.5 h-3.5" />
                            <span>—</span>
                          </span>
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}

              {/* Shared Features (Hidden when Differences Only is active) */}
              {!differencesOnly &&
                featureAnalysis.shared.map(feat => (
                  <tr key={feat.key}>
                    <td className="p-3 px-3.5 text-stone-500 dark:text-stone-400 bg-stone-50/70 dark:bg-stone-900/40">
                      <div className="flex items-center justify-between gap-2">
                        <span>{feat.label}</span>
                        <span className="text-[10px] text-stone-400">Shared</span>
                      </div>
                    </td>
                    {metrics.map(m => (
                      <td
                        key={m.property.id}
                        className="p-3 px-3.5 border-l border-stone-200 dark:border-stone-800 text-stone-500 dark:text-stone-400"
                      >
                        <span className="inline-flex items-center gap-1.5">
                          <Check className="w-3.5 h-3.5 text-stone-400" />
                          <span>Included</span>
                        </span>
                      </td>
                    ))}
                  </tr>
                ))}

              {featureAnalysis.totalCount === 0 && (
                <tr>
                  <td
                    colSpan={properties.length + 1}
                    className="p-4 text-center text-xs text-stone-500 dark:text-stone-400"
                  >
                    No tagged amenities recorded on these listings yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Footer Summary */}
        <div className="px-5 sm:px-6 py-3 border-t border-stone-200 dark:border-stone-800 bg-stone-50 dark:bg-stone-900 flex flex-wrap items-center justify-between gap-2 text-[11px] text-stone-500 dark:text-stone-400 shrink-0">
          <span>
            {selectedLanguage === 'en'
              ? 'Prices and dimensions are dynamically converted to your active display preferences.'
              : 'Dynamic currency and area conversions active.'}
          </span>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 rounded-lg bg-stone-900 text-amber-300 dark:bg-amber-600 dark:text-stone-950 font-semibold text-xs cursor-pointer"
          >
            Done Comparing
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
};
