import React, { useState, useEffect, useRef, useMemo } from 'react';
import { SlidersHorizontal, RotateCcw, DollarSign, Maximize2, Calendar, CheckSquare } from 'lucide-react';
import { useCompany } from '../context/CompanyContext.tsx';

export interface SidebarFilterValues {
  minPrice: string;
  maxPrice: string;
  minSqft: string;
  maxSqft: string;
  minYear: string;
  maxYear: string;
  amenities: string[];
}

interface PropertyFilterSidebarProps {
  values: SidebarFilterValues;
  onChange: (updated: SidebarFilterValues) => void;
  onResetAll: () => void;
}

const SQFT_MIN = 0;
const SQFT_MAX = 60000;
const SQFT_STEP = 250;

const YEAR_MIN = 1950;
const YEAR_MAX = 2026;

const AMENITY_GROUPS = [
  {
    title: 'Exterior & Grounds',
    items: [
      { id: 'pool', label: 'Swimming Pool' },
      { id: 'garage', label: 'Garage & Private Parking' },
      { id: 'waterfront', label: 'Waterfront & Ocean Views' },
      { id: 'garden_terrace', label: 'Garden, Courtyard & Terrace' }
    ]
  },
  {
    title: 'Interior & Lifestyle',
    items: [
      { id: 'gym_spa', label: 'Wellness Spa, Sauna & Gym' },
      { id: 'wine_cellar', label: 'Wine Cellar & Tasting Room' },
      { id: 'elevator', label: 'Private / High-Speed Elevator' }
    ]
  },
  {
    title: 'Technology & Security',
    items: [
      { id: 'smart_home', label: 'Smart Home & Solar Power' },
      { id: 'security', label: '24/7 Concierge & Security' }
    ]
  }
];

interface DualRangeSliderProps {
  min: number;
  max: number;
  step: number;
  valueMin: number;
  valueMax: number;
  onChange: (nextMin: number, nextMax: number) => void;
  ariaLabelMin: string;
  ariaLabelMax: string;
}

const DualRangeSlider: React.FC<DualRangeSliderProps> = ({
  min,
  max,
  step,
  valueMin,
  valueMax,
  onChange,
  ariaLabelMin,
  ariaLabelMax
}) => {
  const safeSpan = Math.max(1, max - min);
  const clampedMin = Math.max(min, Math.min(valueMin, max));
  const clampedMax = Math.min(max, Math.max(valueMax, clampedMin));
  const leftPercent = ((clampedMin - min) / safeSpan) * 100;
  const rightPercent = 100 - ((clampedMax - min) / safeSpan) * 100;

  return (
    <div className="relative h-6 flex items-center select-none">
      {/* Base Track */}
      <div className="w-full h-1.5 rounded-full bg-stone-200 dark:bg-stone-800 relative overflow-hidden">
        <div
          className="absolute top-0 bottom-0 bg-amber-600 dark:bg-amber-500 rounded-full"
          style={{
            left: `${leftPercent}%`,
            right: `${rightPercent}%`
          }}
        />
      </div>

      {/* Min Thumb */}
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={clampedMin}
        aria-label={ariaLabelMin}
        onChange={(e) => {
          const next = Math.min(Number(e.target.value), clampedMax);
          onChange(next, clampedMax);
        }}
        className="dual-range-input absolute inset-0 w-full h-full m-0 z-20"
      />

      {/* Max Thumb */}
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={clampedMax}
        aria-label={ariaLabelMax}
        onChange={(e) => {
          const next = Math.max(Number(e.target.value), clampedMin);
          onChange(clampedMin, next);
        }}
        className="dual-range-input absolute inset-0 w-full h-full m-0 z-30"
      />
    </div>
  );
};

export const PropertyFilterSidebar: React.FC<PropertyFilterSidebarProps> = ({
  values,
  onChange,
  onResetAll
}) => {
  const { selectedCurrency, currencies, convertPrice, selectedUnit } = useCompany();

  // Compute currency-adjusted price ceiling (~$35M USD equivalent, cleanly rounded)
  const { priceMaxBound, priceStep, currencySymbol } = useMemo(() => {
    const rawConverted = convertPrice(35000000, 'USD', selectedCurrency);
    let unitStep = 500000;
    if (rawConverted > 500000000) unitStep = 25000000;
    else if (rawConverted > 100000000) unitStep = 5000000;
    else if (rawConverted > 20000000) unitStep = 1000000;

    const bound = Math.max(unitStep * 10, Math.ceil(rawConverted / unitStep) * unitStep);
    const step = Math.max(1000, Math.round(bound / 140 / 1000) * 1000);
    const def = currencies.find(c => c.code === selectedCurrency);
    return {
      priceMaxBound: bound,
      priceStep: step,
      currencySymbol: def?.symbol || `${selectedCurrency} `
    };
  }, [selectedCurrency, currencies, convertPrice]);

  const [priceDraft, setPriceDraft] = useState<[number, number]>(() => [
    values.minPrice ? Number(values.minPrice) : 0,
    values.maxPrice ? Math.min(Number(values.maxPrice), priceMaxBound) : priceMaxBound
  ]);

  const [sqftDraft, setSqftDraft] = useState<[number, number]>(() => [
    values.minSqft ? Number(values.minSqft) : SQFT_MIN,
    values.maxSqft ? Math.min(Number(values.maxSqft), SQFT_MAX) : SQFT_MAX
  ]);

  const [yearDraft, setYearDraft] = useState<[number, number]>(() => [
    values.minYear ? Number(values.minYear) : YEAR_MIN,
    values.maxYear ? Math.min(Number(values.maxYear), YEAR_MAX) : YEAR_MAX
  ]);

  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Sync external reset / URL / currency changes into local slider draft state
  useEffect(() => {
    setPriceDraft([
      values.minPrice ? Math.max(0, Number(values.minPrice)) : 0,
      values.maxPrice ? Math.min(Number(values.maxPrice), priceMaxBound) : priceMaxBound
    ]);
  }, [values.minPrice, values.maxPrice, priceMaxBound]);

  useEffect(() => {
    setSqftDraft([
      values.minSqft ? Math.max(SQFT_MIN, Number(values.minSqft)) : SQFT_MIN,
      values.maxSqft ? Math.min(SQFT_MAX, Number(values.maxSqft)) : SQFT_MAX
    ]);
  }, [values.minSqft, values.maxSqft]);

  useEffect(() => {
    setYearDraft([
      values.minYear ? Math.max(YEAR_MIN, Number(values.minYear)) : YEAR_MIN,
      values.maxYear ? Math.min(YEAR_MAX, Number(values.maxYear)) : YEAR_MAX
    ]);
  }, [values.minYear, values.maxYear]);

  useEffect(() => {
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, []);

  const scheduleEmit = (next: SidebarFilterValues) => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => {
      onChange(next);
    }, 180);
  };

  const formatCompactCurrency = (amount: number, isMaxCeiling = false): string => {
    if (amount === 0) return `${currencySymbol.trim()}0`;
    try {
      const formatted = new Intl.NumberFormat('en-US', {
        notation: amount >= 10000 ? 'compact' : 'standard',
        maximumFractionDigits: amount >= 1000000 ? 1 : 0
      }).format(amount);
      return `${currencySymbol.trim()} ${formatted}${isMaxCeiling ? '+' : ''}`.replace(/^([^\w\d])\s+/, '$1');
    } catch {
      return `${currencySymbol}${amount.toLocaleString()}${isMaxCeiling ? '+' : ''}`;
    }
  };

  const handlePriceSlider = (nextMin: number, nextMax: number) => {
    setPriceDraft([nextMin, nextMax]);
    scheduleEmit({
      ...values,
      minPrice: nextMin > 0 ? String(nextMin) : '',
      maxPrice: nextMax < priceMaxBound ? String(nextMax) : ''
    });
  };

  const handleSqftSlider = (nextMin: number, nextMax: number) => {
    setSqftDraft([nextMin, nextMax]);
    scheduleEmit({
      ...values,
      minSqft: nextMin > SQFT_MIN ? String(nextMin) : '',
      maxSqft: nextMax < SQFT_MAX ? String(nextMax) : ''
    });
  };

  const handleYearSlider = (nextMin: number, nextMax: number) => {
    setYearDraft([nextMin, nextMax]);
    scheduleEmit({
      ...values,
      minYear: nextMin > YEAR_MIN ? String(nextMin) : '',
      maxYear: nextMax < YEAR_MAX ? String(nextMax) : ''
    });
  };

  const handleToggleAmenity = (id: string) => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    const exists = values.amenities.includes(id);
    const updatedAmenities = exists
      ? values.amenities.filter(a => a !== id)
      : [...values.amenities, id];
    onChange({
      ...values,
      amenities: updatedAmenities
    });
  };

  const activeCount =
    (values.minPrice || values.maxPrice ? 1 : 0) +
    (values.minSqft || values.maxSqft ? 1 : 0) +
    (values.minYear || values.maxYear ? 1 : 0) +
    values.amenities.length;

  return (
    <aside
      aria-label="Property Filter Sidebar"
      className="bg-white dark:bg-stone-900 rounded-2xl border border-stone-200/90 dark:border-stone-800 shadow-sm p-5 sm:p-6 space-y-6"
    >
      {/* Sidebar Header */}
      <div className="flex items-center justify-between gap-2 pb-4 border-b border-stone-100 dark:border-stone-800">
        <div className="flex items-center gap-2 min-w-0">
          <SlidersHorizontal className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
          <h2 className="font-serif text-base font-bold text-stone-900 dark:text-white truncate">
            Refine Search
          </h2>
          {activeCount > 0 && (
            <span className="text-[11px] font-mono font-semibold text-amber-700 dark:text-amber-400 tabular-nums shrink-0">
              · {activeCount} active
            </span>
          )}
        </div>

        {activeCount > 0 && (
          <button
            type="button"
            onClick={onResetAll}
            className="inline-flex items-center gap-1 text-xs font-semibold text-stone-500 hover:text-amber-700 dark:text-stone-400 dark:hover:text-amber-400 cursor-pointer whitespace-nowrap shrink-0 transition-colors"
          >
            <RotateCcw className="w-3 h-3" />
            <span>Reset</span>
          </button>
        )}
      </div>

      {/* 1. Price Range Slider */}
      <div className="space-y-3 pb-5 border-b border-stone-100 dark:border-stone-800">
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-stone-700 dark:text-stone-200">
            <DollarSign className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
            <span>Price Range ({selectedCurrency})</span>
          </span>
          {(priceDraft[0] > 0 || priceDraft[1] < priceMaxBound) && (
            <button
              type="button"
              onClick={() => handlePriceSlider(0, priceMaxBound)}
              className="text-[11px] text-stone-400 hover:text-amber-600 cursor-pointer"
            >
              Clear
            </button>
          )}
        </div>

        <div className="flex items-center justify-between text-xs font-mono font-semibold text-stone-900 dark:text-amber-300 tabular-nums">
          <span>{formatCompactCurrency(priceDraft[0])}</span>
          <span className="text-stone-400">–</span>
          <span>{formatCompactCurrency(priceDraft[1], priceDraft[1] >= priceMaxBound)}</span>
        </div>

        <DualRangeSlider
          min={0}
          max={priceMaxBound}
          step={priceStep}
          valueMin={priceDraft[0]}
          valueMax={priceDraft[1]}
          onChange={handlePriceSlider}
          ariaLabelMin="Minimum price"
          ariaLabelMax="Maximum price"
        />

        <div className="grid grid-cols-2 gap-2 pt-1">
          <div>
            <label className="block text-[10px] font-medium text-stone-500 dark:text-stone-400 mb-1">
              Min ({selectedCurrency})
            </label>
            <input
              type="number"
              min={0}
              max={priceDraft[1]}
              value={priceDraft[0] || ''}
              placeholder="0"
              onChange={(e) => {
                const n = Math.max(0, Math.min(Number(e.target.value) || 0, priceDraft[1]));
                handlePriceSlider(n, priceDraft[1]);
              }}
              className="w-full px-2.5 py-1.5 bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-lg text-xs text-stone-900 dark:text-stone-100 tabular-nums focus:outline-none focus:border-amber-600"
            />
          </div>
          <div>
            <label className="block text-[10px] font-medium text-stone-500 dark:text-stone-400 mb-1">
              Max ({selectedCurrency})
            </label>
            <input
              type="number"
              min={priceDraft[0]}
              max={priceMaxBound}
              value={priceDraft[1] >= priceMaxBound ? '' : priceDraft[1]}
              placeholder="Any"
              onChange={(e) => {
                const raw = e.target.value === '' ? priceMaxBound : Number(e.target.value);
                const n = Math.min(priceMaxBound, Math.max(priceDraft[0], raw || priceMaxBound));
                handlePriceSlider(priceDraft[0], n);
              }}
              className="w-full px-2.5 py-1.5 bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-lg text-xs text-stone-900 dark:text-stone-100 tabular-nums focus:outline-none focus:border-amber-600"
            />
          </div>
        </div>
      </div>

      {/* 2. Square Footage Slider */}
      <div className="space-y-3 pb-5 border-b border-stone-100 dark:border-stone-800">
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-stone-700 dark:text-stone-200">
            <Maximize2 className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
            <span>Square Footage</span>
          </span>
          {(sqftDraft[0] > SQFT_MIN || sqftDraft[1] < SQFT_MAX) && (
            <button
              type="button"
              onClick={() => handleSqftSlider(SQFT_MIN, SQFT_MAX)}
              className="text-[11px] text-stone-400 hover:text-amber-600 cursor-pointer"
            >
              Clear
            </button>
          )}
        </div>

        <div className="flex items-center justify-between text-xs font-mono font-semibold text-stone-900 dark:text-amber-300 tabular-nums">
          <span>{sqftDraft[0].toLocaleString()} sq ft</span>
          <span className="text-stone-400">–</span>
          <span>{sqftDraft[1] >= SQFT_MAX ? `${SQFT_MAX.toLocaleString()}+ sq ft` : `${sqftDraft[1].toLocaleString()} sq ft`}</span>
        </div>

        <DualRangeSlider
          min={SQFT_MIN}
          max={SQFT_MAX}
          step={SQFT_STEP}
          valueMin={sqftDraft[0]}
          valueMax={sqftDraft[1]}
          onChange={handleSqftSlider}
          ariaLabelMin="Minimum square footage"
          ariaLabelMax="Maximum square footage"
        />

        {selectedUnit === 'sqm' && (sqftDraft[0] > SQFT_MIN || sqftDraft[1] < SQFT_MAX) && (
          <p className="text-[11px] text-stone-500 dark:text-stone-400 font-mono tabular-nums">
            ≈ {Math.round(sqftDraft[0] / 10.7639).toLocaleString()} – {Math.round(sqftDraft[1] / 10.7639).toLocaleString()} m²
          </p>
        )}

        <div className="grid grid-cols-2 gap-2 pt-1">
          <div>
            <label className="block text-[10px] font-medium text-stone-500 dark:text-stone-400 mb-1">
              Min (sq ft)
            </label>
            <input
              type="number"
              min={SQFT_MIN}
              max={sqftDraft[1]}
              step={SQFT_STEP}
              value={sqftDraft[0] || ''}
              placeholder="0"
              onChange={(e) => {
                const n = Math.max(SQFT_MIN, Math.min(Number(e.target.value) || 0, sqftDraft[1]));
                handleSqftSlider(n, sqftDraft[1]);
              }}
              className="w-full px-2.5 py-1.5 bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-lg text-xs text-stone-900 dark:text-stone-100 tabular-nums focus:outline-none focus:border-amber-600"
            />
          </div>
          <div>
            <label className="block text-[10px] font-medium text-stone-500 dark:text-stone-400 mb-1">
              Max (sq ft)
            </label>
            <input
              type="number"
              min={sqftDraft[0]}
              max={SQFT_MAX}
              step={SQFT_STEP}
              value={sqftDraft[1] >= SQFT_MAX ? '' : sqftDraft[1]}
              placeholder="Any"
              onChange={(e) => {
                const raw = e.target.value === '' ? SQFT_MAX : Number(e.target.value);
                const n = Math.min(SQFT_MAX, Math.max(sqftDraft[0], raw || SQFT_MAX));
                handleSqftSlider(sqftDraft[0], n);
              }}
              className="w-full px-2.5 py-1.5 bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-lg text-xs text-stone-900 dark:text-stone-100 tabular-nums focus:outline-none focus:border-amber-600"
            />
          </div>
        </div>
      </div>

      {/* 3. Year Built Slider */}
      <div className="space-y-3 pb-5 border-b border-stone-100 dark:border-stone-800">
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-stone-700 dark:text-stone-200">
            <Calendar className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
            <span>Year Built</span>
          </span>
          {(yearDraft[0] > YEAR_MIN || yearDraft[1] < YEAR_MAX) && (
            <button
              type="button"
              onClick={() => handleYearSlider(YEAR_MIN, YEAR_MAX)}
              className="text-[11px] text-stone-400 hover:text-amber-600 cursor-pointer"
            >
              Clear
            </button>
          )}
        </div>

        <div className="flex items-center justify-between text-xs font-mono font-semibold text-stone-900 dark:text-amber-300 tabular-nums">
          {yearDraft[0] === YEAR_MIN && yearDraft[1] === YEAR_MAX ? (
            <span className="text-stone-500 dark:text-stone-400 font-sans font-medium">Any Construction Year</span>
          ) : (
            <>
              <span>{yearDraft[0]}</span>
              <span className="text-stone-400">–</span>
              <span>{yearDraft[1]}</span>
            </>
          )}
        </div>

        <DualRangeSlider
          min={YEAR_MIN}
          max={YEAR_MAX}
          step={1}
          valueMin={yearDraft[0]}
          valueMax={yearDraft[1]}
          onChange={handleYearSlider}
          ariaLabelMin="Minimum year built"
          ariaLabelMax="Maximum year built"
        />

        <div className="flex items-center justify-between text-[10px] font-mono text-stone-400 tabular-nums">
          <span>{YEAR_MIN}</span>
          <span>1990</span>
          <span>{YEAR_MAX}</span>
        </div>
      </div>

      {/* 4. Amenities Checkbox Groups */}
      <div className="space-y-5">
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-stone-700 dark:text-stone-200">
            <CheckSquare className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
            <span>Amenities</span>
          </span>
          {values.amenities.length > 0 && (
            <button
              type="button"
              onClick={() => onChange({ ...values, amenities: [] })}
              className="text-[11px] text-stone-400 hover:text-amber-600 cursor-pointer"
            >
              Clear ({values.amenities.length})
            </button>
          )}
        </div>

        <div className="space-y-4">
          {AMENITY_GROUPS.map((group, idx) => (
            <div
              key={group.title}
              className={idx > 0 ? 'pt-3 border-t border-stone-100 dark:border-stone-800/80 space-y-2' : 'space-y-2'}
            >
              <p className="text-[11px] font-semibold uppercase tracking-wider text-stone-500 dark:text-stone-400">
                {group.title}
              </p>
              <div className="space-y-1.5">
                {group.items.map(item => {
                  const checked = values.amenities.includes(item.id);
                  return (
                    <label
                      key={item.id}
                      className={`flex items-center gap-2.5 px-2 py-1.5 rounded-lg text-xs transition-colors cursor-pointer select-none ${
                        checked
                          ? 'bg-amber-50 dark:bg-amber-950/35 text-stone-950 dark:text-amber-200 font-semibold'
                          : 'text-stone-700 dark:text-stone-300 hover:bg-stone-50 dark:hover:bg-stone-800/60'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => handleToggleAmenity(item.id)}
                        className="w-4 h-4 rounded border-stone-300 dark:border-stone-600 accent-amber-600 dark:accent-amber-500 cursor-pointer shrink-0"
                      />
                      <span className="leading-snug">{item.label}</span>
                    </label>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Full Reset Action */}
      <div className="pt-2 border-t border-stone-100 dark:border-stone-800">
        <button
          type="button"
          onClick={onResetAll}
          className="w-full py-2.5 px-4 rounded-xl border border-stone-200 dark:border-stone-700 hover:border-amber-500 bg-stone-50 dark:bg-stone-800/60 hover:bg-stone-100 dark:hover:bg-stone-800 text-xs font-semibold text-stone-700 dark:text-stone-200 transition-colors cursor-pointer flex items-center justify-center gap-1.5 whitespace-nowrap"
        >
          <RotateCcw className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
          <span>Reset All Filters</span>
        </button>
      </div>
    </aside>
  );
};
