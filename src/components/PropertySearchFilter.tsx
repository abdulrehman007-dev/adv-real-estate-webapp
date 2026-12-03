import React, { useState, useEffect, useRef } from 'react';
import { Search, SlidersHorizontal, RotateCcw, ChevronDown, ChevronUp, Clock, X } from 'lucide-react';
import { TRANSACTION_TYPES } from '../lib/propertyConstants.ts';
import { useCompany } from '../context/CompanyContext.tsx';

export const RECENT_SEARCHES_KEY = 'rea_recent_searches';
const MAX_RECENT_SEARCHES = 5;

export interface SearchFilterValues {
  search: string;
  category: string;
  transactionType: string;
  country: string;
  minPrice: string;
  maxPrice: string;
  bedrooms: string;
  bathrooms: string;
  minSize: string;
  condition: string;
  sort: string;
}

export interface RecentSearchEntry {
  id: string;
  label: string;
  values: Partial<SearchFilterValues>;
  timestamp: number;
}

function loadRecentSearches(): RecentSearchEntry[] {
  try {
    const raw = localStorage.getItem(RECENT_SEARCHES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item): item is RecentSearchEntry => !!item && typeof item.label === 'string' && item.label.trim().length > 0)
      .slice(0, MAX_RECENT_SEARCHES);
  } catch {
    return [];
  }
}

function persistRecentSearches(entries: RecentSearchEntry[]): void {
  try {
    localStorage.setItem(RECENT_SEARCHES_KEY, JSON.stringify(entries.slice(0, MAX_RECENT_SEARCHES)));
  } catch {
    // ignore storage quota errors
  }
}

interface PropertySearchFilterProps {
  initialValues?: Partial<SearchFilterValues>;
  onFilterChange: (values: SearchFilterValues) => void;
  onSearchSubmit?: (values: SearchFilterValues) => void;
  onResetAll?: () => void;
  showSearchButton?: boolean;
  countries?: string[];
}

const DEFAULT_VALUES: SearchFilterValues = {
  search: '',
  category: 'all',
  transactionType: 'all',
  country: 'all',
  minPrice: '',
  maxPrice: '',
  bedrooms: 'all',
  bathrooms: 'all',
  minSize: '',
  condition: 'all',
  sort: 'newest'
};

export const PropertySearchFilter: React.FC<PropertySearchFilterProps> = ({
  initialValues,
  onFilterChange,
  onSearchSubmit,
  onResetAll,
  showSearchButton = false,
  countries = ['Australia', 'United Kingdom', 'United States', 'United Arab Emirates', 'Switzerland']
}) => {
  const [values, setValues] = useState<SearchFilterValues>({
    search: initialValues?.search || '',
    category: initialValues?.category || 'all',
    transactionType: initialValues?.transactionType || 'all',
    country: initialValues?.country || 'all',
    minPrice: initialValues?.minPrice || '',
    maxPrice: initialValues?.maxPrice || '',
    bedrooms: initialValues?.bedrooms || 'all',
    bathrooms: initialValues?.bathrooms || 'all',
    minSize: initialValues?.minSize || '',
    condition: initialValues?.condition || 'all',
    sort: initialValues?.sort || 'newest'
  });

  const [recentSearches, setRecentSearches] = useState<RecentSearchEntry[]>(loadRecentSearches);
  const { propertyCategories, selectedCurrency, t } = useCompany();
  const categoryOptions = [
    { id: 'all', label: t('common.anyCategory', 'All Categories'), shortLabel: t('common.anyCategory', 'All'), description: 'Complete global portfolio' },
    ...propertyCategories
  ];
  const [expanded, setExpanded] = useState(false);
  const searchSaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Sync external initialValues updates (e.g. when resetting all filters from sidebar or empty state)
  useEffect(() => {
    if (!initialValues) return;
    setValues({
      search: initialValues.search || '',
      category: initialValues.category || 'all',
      transactionType: initialValues.transactionType || 'all',
      country: initialValues.country || 'all',
      minPrice: initialValues.minPrice || '',
      maxPrice: initialValues.maxPrice || '',
      bedrooms: initialValues.bedrooms || 'all',
      bathrooms: initialValues.bathrooms || 'all',
      minSize: initialValues.minSize || '',
      condition: initialValues.condition || 'all',
      sort: initialValues.sort || 'newest'
    });
  }, [
    initialValues?.search,
    initialValues?.category,
    initialValues?.transactionType,
    initialValues?.country,
    initialValues?.minPrice,
    initialValues?.maxPrice,
    initialValues?.bedrooms,
    initialValues?.bathrooms,
    initialValues?.minSize,
    initialValues?.condition,
    initialValues?.sort
  ]);

  useEffect(() => {
    return () => {
      if (searchSaveTimerRef.current) clearTimeout(searchSaveTimerRef.current);
    };
  }, []);

  const buildSearchLabel = (vals: SearchFilterValues): string => {
    const keyword = vals.search.trim();
    if (keyword) return keyword.slice(0, 48);

    const parts: string[] = [];
    if (vals.category && vals.category !== 'all') {
      const catObj = categoryOptions.find(c => c.id === vals.category);
      parts.push(catObj?.shortLabel || catObj?.label || vals.category);
    }
    if (vals.transactionType && vals.transactionType !== 'all') {
      const txObj = TRANSACTION_TYPES.find(tx => tx.id === vals.transactionType);
      if (txObj) parts.push(txObj.label);
    }
    if (vals.country && vals.country !== 'all') {
      parts.push(vals.country);
    }
    if (vals.bedrooms && vals.bedrooms !== 'all') {
      parts.push(`${vals.bedrooms}+ Beds`);
    }
    return parts.join(' · ').slice(0, 60);
  };

  const recordRecentSearch = (vals: SearchFilterValues, allowFilterOnly = false) => {
    const hasKeyword = vals.search.trim().length >= 2;
    if (!hasKeyword && !allowFilterOnly) return;

    const label = buildSearchLabel(vals);
    if (!label) return;

    const snapshot: Partial<SearchFilterValues> = {
      search: vals.search.trim(),
      category: vals.category,
      transactionType: vals.transactionType,
      country: vals.country,
      minPrice: vals.minPrice,
      maxPrice: vals.maxPrice,
      bedrooms: vals.bedrooms,
      bathrooms: vals.bathrooms,
      minSize: vals.minSize,
      condition: vals.condition,
      sort: vals.sort
    };

    setRecentSearches(prev => {
      const normalizedLabel = label.toLowerCase();
      const filtered = prev.filter(item => item.label.toLowerCase() !== normalizedLabel);
      const next: RecentSearchEntry[] = [
        {
          id: `rs-${Date.now()}`,
          label,
          values: snapshot,
          timestamp: Date.now()
        },
        ...filtered
      ].slice(0, MAX_RECENT_SEARCHES);
      persistRecentSearches(next);
      return next;
    });
  };

  const handleChange = (field: keyof SearchFilterValues, val: string) => {
    const updated = { ...values, [field]: val };
    setValues(updated);

    if (field === 'search') {
      if (searchSaveTimerRef.current) clearTimeout(searchSaveTimerRef.current);
      if (val.trim().length >= 2) {
        searchSaveTimerRef.current = setTimeout(() => {
          recordRecentSearch(updated, false);
        }, 1200);
      }
    }

    if (!onSearchSubmit) {
      onFilterChange(updated);
    }
  };

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (searchSaveTimerRef.current) clearTimeout(searchSaveTimerRef.current);
    recordRecentSearch(values, true);
    if (onSearchSubmit) {
      onSearchSubmit(values);
    } else {
      onFilterChange(values);
    }
  };

  const handleApplyRecentSearch = (entry: RecentSearchEntry) => {
    if (searchSaveTimerRef.current) clearTimeout(searchSaveTimerRef.current);
    const restored: SearchFilterValues = {
      ...DEFAULT_VALUES,
      ...entry.values,
      search: entry.values.search ?? (entry.label || '')
    };
    setValues(restored);
    recordRecentSearch(restored, true);
    if (onSearchSubmit) {
      onSearchSubmit(restored);
    } else {
      onFilterChange(restored);
    }
  };

  const handleRemoveRecentSearch = (id: string) => {
    setRecentSearches(prev => {
      const next = prev.filter(item => item.id !== id);
      persistRecentSearches(next);
      return next;
    });
  };

  const handleClearRecentSearches = () => {
    setRecentSearches([]);
    persistRecentSearches([]);
  };

  const handleReset = () => {
    if (searchSaveTimerRef.current) clearTimeout(searchSaveTimerRef.current);
    setValues(DEFAULT_VALUES);
    if (onResetAll) {
      onResetAll();
    } else if (!onSearchSubmit) {
      onFilterChange(DEFAULT_VALUES);
    }
  };

  return (
    <form
      onSubmit={handleFormSubmit}
      className="bg-white dark:bg-stone-900 rounded-2xl shadow-xl border border-stone-200/90 dark:border-stone-800 p-5 sm:p-7 space-y-5 w-full max-w-full overflow-hidden"
    >
      {/* Interactive Category Filter Bar (Dynamic Categories) */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-2 border-b border-stone-100 dark:border-stone-800 scrollbar-none">
        {categoryOptions.map((cat) => (
          <button
            key={cat.id}
            type="button"
            onClick={() => handleChange('category', cat.id)}
            className={`px-3.5 py-2 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-all duration-200 cursor-pointer ${
              values.category === cat.id
                ? 'bg-stone-900 text-amber-300 dark:bg-amber-500 dark:text-stone-950 shadow-sm'
                : 'bg-stone-100 dark:bg-stone-800 text-stone-600 dark:text-stone-300 hover:bg-stone-200 dark:hover:bg-stone-700'
            }`}
          >
            {cat.shortLabel || cat.label}
          </button>
        ))}
      </div>

      {/* Primary Search Inputs Grid */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
        <div className="md:col-span-5 relative">
          <label className="block text-[11px] font-semibold uppercase tracking-wider text-stone-500 dark:text-stone-400 mb-1.5">
            {t('common.search', 'Search Keywords or Reference')}
          </label>
          <div className="relative">
            <Search className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={values.search}
              onChange={(e) => handleChange('search', e.target.value)}
              onBlur={() => {
                if (values.search.trim().length >= 2) {
                  recordRecentSearch(values, false);
                }
              }}
              placeholder={t('common.locationKeyword', 'City, villa, penthouse, reference number...')}
              className="w-full pl-10 pr-4 py-2.5 bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-lg text-sm focus:outline-none focus:border-amber-600 text-stone-900 dark:text-stone-100 transition-colors"
            />
          </div>
        </div>

        <div className="md:col-span-2">
          <label className="block text-[11px] font-semibold uppercase tracking-wider text-stone-500 dark:text-stone-400 mb-1.5">
            {t('common.anyTransaction', 'Transaction')}
          </label>
          <select
            value={values.transactionType}
            onChange={(e) => handleChange('transactionType', e.target.value)}
            className="w-full px-3 py-2.5 bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-lg text-sm focus:outline-none focus:border-amber-600 text-stone-900 dark:text-stone-100 cursor-pointer"
          >
            <option value="all">{t('common.anyTransaction', 'All Types')}</option>
            {TRANSACTION_TYPES.map(tx => (
              <option key={tx.id} value={tx.id}>{tx.label}</option>
            ))}
          </select>
        </div>

        <div className="md:col-span-3">
          <label className="block text-[11px] font-semibold uppercase tracking-wider text-stone-500 dark:text-stone-400 mb-1.5">
            Country / Region
          </label>
          <select
            value={values.country}
            onChange={(e) => handleChange('country', e.target.value)}
            className="w-full px-3 py-2.5 bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-lg text-sm focus:outline-none focus:border-amber-600 text-stone-900 dark:text-stone-100 cursor-pointer"
          >
            <option value="all">Worldwide (All Countries)</option>
            {countries.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
        </div>

        <div className="md:col-span-2">
          <label className="block text-[11px] font-semibold uppercase tracking-wider text-stone-500 dark:text-stone-400 mb-1.5">
            Sort By
          </label>
          <select
            value={values.sort}
            onChange={(e) => handleChange('sort', e.target.value)}
            className="w-full px-3 py-2.5 bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-lg text-sm focus:outline-none focus:border-amber-600 text-stone-900 dark:text-stone-100 cursor-pointer"
          >
            <option value="newest">Newest</option>
            <option value="price_asc">Price: Low to High</option>
            <option value="price_desc">Price: High to Low</option>
            <option value="views">Most Viewed</option>
          </select>
        </div>
      </div>

      {/* Recent Searches Clickable Tags (Last 5 stored in localStorage) */}
      {recentSearches.length > 0 && (
        <div
          aria-label="Recent Searches"
          className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-stone-100 dark:border-stone-800/80"
        >
          <div className="flex flex-wrap items-center gap-1.5 pt-2">
            <span className="inline-flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider text-stone-500 dark:text-stone-400 mr-1 whitespace-nowrap">
              <Clock className="w-3 h-3 text-amber-600 dark:text-amber-400" />
              <span>Recent Searches:</span>
            </span>

            {recentSearches.map(entry => (
              <div
                key={entry.id}
                className="inline-flex items-center rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800/80 hover:border-amber-500 dark:hover:border-amber-500 transition-colors overflow-hidden"
              >
                <button
                  type="button"
                  onClick={() => handleApplyRecentSearch(entry)}
                  title={`Apply search: ${entry.label}`}
                  className="px-2.5 py-1 text-xs font-medium text-stone-700 dark:text-stone-200 hover:text-amber-700 dark:hover:text-amber-300 cursor-pointer whitespace-nowrap shrink-0"
                >
                  {entry.label}
                </button>
                <button
                  type="button"
                  onClick={() => handleRemoveRecentSearch(entry.id)}
                  aria-label={`Remove recent search ${entry.label}`}
                  className="pr-2 pl-1 py-1 text-stone-400 hover:text-red-600 dark:hover:text-red-400 cursor-pointer transition-colors"
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
            ))}
          </div>

          <button
            type="button"
            onClick={handleClearRecentSearches}
            className="text-[11px] text-stone-400 hover:text-stone-700 dark:hover:text-stone-200 underline cursor-pointer pt-2 whitespace-nowrap shrink-0"
          >
            Clear History
          </button>
        </div>
      )}

      {/* Expandable Secondary Filters */}
      {expanded && (
        <div className="pt-4 border-t border-stone-100 dark:border-stone-800 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4 animate-fade-in">
          <div>
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-stone-500 dark:text-stone-400 mb-1">
              {t('common.minPrice', `Min Price (${selectedCurrency})`)} ({selectedCurrency})
            </label>
            <input
              type="number"
              value={values.minPrice}
              onChange={(e) => handleChange('minPrice', e.target.value)}
              placeholder={`e.g. 500000 ${selectedCurrency}`}
              className="w-full px-3 py-2 bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-lg text-xs text-stone-900 dark:text-stone-100 focus:outline-none focus:border-amber-600 tabular-nums"
            />
          </div>

          <div>
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-stone-500 dark:text-stone-400 mb-1">
              {t('common.maxPrice', `Max Price (${selectedCurrency})`)} ({selectedCurrency})
            </label>
            <input
              type="number"
              value={values.maxPrice}
              onChange={(e) => handleChange('maxPrice', e.target.value)}
              placeholder={`e.g. 20000000 ${selectedCurrency}`}
              className="w-full px-3 py-2 bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-lg text-xs text-stone-900 dark:text-stone-100 focus:outline-none focus:border-amber-600 tabular-nums"
            />
          </div>

          <div>
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-stone-500 dark:text-stone-400 mb-1">
              {t('common.bedrooms', 'Bedrooms')}
            </label>
            <select
              value={values.bedrooms}
              onChange={(e) => handleChange('bedrooms', e.target.value)}
              className="w-full px-3 py-2 bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-lg text-xs text-stone-900 dark:text-stone-100 focus:outline-none focus:border-amber-600 cursor-pointer"
            >
              <option value="all">Any</option>
              <option value="1">1+ {t('common.beds', 'Beds')}</option>
              <option value="2">2+ {t('common.beds', 'Beds')}</option>
              <option value="3">3+ {t('common.beds', 'Beds')}</option>
              <option value="4">4+ {t('common.beds', 'Beds')}</option>
              <option value="5">5+ {t('common.beds', 'Beds')}</option>
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-stone-500 dark:text-stone-400 mb-1">
              {t('common.bathrooms', 'Bathrooms')}
            </label>
            <select
              value={values.bathrooms}
              onChange={(e) => handleChange('bathrooms', e.target.value)}
              className="w-full px-3 py-2 bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-lg text-xs text-stone-900 dark:text-stone-100 focus:outline-none focus:border-amber-600 cursor-pointer"
            >
              <option value="all">Any</option>
              <option value="2">2+ {t('common.baths', 'Baths')}</option>
              <option value="3">3+ {t('common.baths', 'Baths')}</option>
              <option value="4">4+ {t('common.baths', 'Baths')}</option>
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-stone-500 dark:text-stone-400 mb-1">
              Condition
            </label>
            <select
              value={values.condition}
              onChange={(e) => handleChange('condition', e.target.value)}
              className="w-full px-3 py-2 bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-lg text-xs text-stone-900 dark:text-stone-100 focus:outline-none focus:border-amber-600 cursor-pointer"
            >
              <option value="all">All Conditions</option>
              <option value="new">Brand New</option>
              <option value="excellent">Excellent</option>
              <option value="renovated">Restored / Renovated</option>
              <option value="under_construction">Under Construction</option>
            </select>
          </div>
        </div>
      )}

      {/* Filter Bottom Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
        <button
          type="button"
          onClick={() => setExpanded(!expanded)}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-stone-600 dark:text-stone-300 hover:text-stone-900 dark:hover:text-white transition-colors cursor-pointer"
        >
          <SlidersHorizontal className="w-3.5 h-3.5 text-amber-600" />
          <span>{expanded ? 'Fewer Filters' : t('common.filters', 'More Filters (Price, Beds, Condition)')}</span>
          {expanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
        </button>

        <div className="flex items-center gap-3 ml-auto">
          <button
            type="button"
            onClick={handleReset}
            className="inline-flex items-center gap-1 text-xs text-stone-500 hover:text-stone-800 dark:hover:text-white transition-colors cursor-pointer"
          >
            <RotateCcw className="w-3 h-3" />
            <span>{t('common.resetFilters', 'Reset Filters')}</span>
          </button>

          {showSearchButton && (
            <button
              type="submit"
              className="btn-luxury inline-flex items-center gap-2 bg-stone-900 hover:bg-stone-800 dark:bg-amber-600 dark:hover:bg-amber-500 text-amber-300 dark:text-stone-950 px-5 py-2.5 rounded-xl text-xs font-bold uppercase tracking-wider cursor-pointer shadow-md"
            >
              <Search className="w-3.5 h-3.5" />
              <span>{t('common.searchProperties', 'Search Portfolio')}</span>
            </button>
          )}
        </div>
      </div>
    </form>
  );
};
