import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { LayoutGrid, Map as MapIcon, AlertCircle, RefreshCw, Scale, X, SlidersHorizontal } from 'lucide-react';
import { PropertyCard } from '../components/PropertyCard.tsx';
import { PropertySearchFilter } from '../components/PropertySearchFilter.tsx';
import { PropertyFilterSidebar, type SidebarFilterValues } from '../components/PropertyFilterSidebar.tsx';
import { PropertyMap } from '../components/PropertyMap.tsx';
import { PropertyCompareModal } from '../components/PropertyCompareModal.tsx';
import { api } from '../lib/api.ts';
import { useCompany } from '../context/CompanyContext.tsx';
import type { Property, DynamicPageCustomConfig } from '../types/index.ts';

interface PropertiesPageProps {
  navigate: (path: string) => void;
  initialCategory?: string;
  pageCustomConfig?: DynamicPageCustomConfig;
}

export const PropertiesPage: React.FC<PropertiesPageProps> = ({ navigate, initialCategory, pageCustomConfig }) => {
  const { settings, formatPrice, selectedCurrency, t, selectedLanguage } = useCompany();
  const tx = (customVal: string | undefined, key: string, fallback: string) =>
    selectedLanguage !== 'en' ? t(key, customVal || fallback) : (customVal || t(key, fallback));

  const [properties, setProperties] = useState<Property[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [viewMode, setViewMode] = useState<'grid' | 'map'>('grid');

  // Side-by-side Property Comparison & Mobile Filter Drawer
  const [compareList, setCompareList] = useState<Property[]>([]);
  const [compareModalOpen, setCompareModalOpen] = useState(false);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);

  const [filterParams, setFilterParams] = useState<Record<string, string>>(() => {
    const sp = new URLSearchParams(window.location.search);
    const params: Record<string, string> = { page: '1', limit: '12' };
    if (initialCategory) params.category = initialCategory;
    [
      'search',
      'category',
      'transactionType',
      'country',
      'minPrice',
      'maxPrice',
      'priceCurrency',
      'bedrooms',
      'bathrooms',
      'minSize',
      'minSqft',
      'maxSqft',
      'minYear',
      'maxYear',
      'amenities',
      'condition',
      'sort'
    ].forEach(k => {
      const v = sp.get(k);
      if (v) params[k] = v;
    });
    return params;
  });

  const fetchProperties = async (params: Record<string, string>) => {
    setLoading(true);
    try {
      const res = await api.getProperties(params);
      setProperties(res.properties);
      setTotal(res.total);
      setPage(res.page);
      setTotalPages(res.totalPages);
    } catch (err) {
      console.error('Failed to load properties:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchProperties(filterParams);
  }, [filterParams]);

  const handleFilterChange = (vals: any) => {
    setFilterParams(prev => {
      const updated: Record<string, string> = { page: '1', limit: '12' };
      if (vals.search) updated.search = vals.search;
      if (vals.category && vals.category !== 'all') updated.category = vals.category;
      if (vals.transactionType && vals.transactionType !== 'all') updated.transactionType = vals.transactionType;
      if (vals.country && vals.country !== 'all') updated.country = vals.country;
      if (vals.minPrice) updated.minPrice = vals.minPrice;
      if (vals.maxPrice) updated.maxPrice = vals.maxPrice;
      if (vals.minPrice || vals.maxPrice) updated.priceCurrency = selectedCurrency;
      if (vals.bedrooms && vals.bedrooms !== 'all') updated.bedrooms = vals.bedrooms;
      if (vals.bathrooms && vals.bathrooms !== 'all') updated.bathrooms = vals.bathrooms;
      if (vals.minSize) updated.minSize = vals.minSize;
      if (vals.condition && vals.condition !== 'all') updated.condition = vals.condition;
      if (vals.sort) updated.sort = vals.sort;

      // Preserve active sidebar range/amenity filters
      if (prev.minSqft) updated.minSqft = prev.minSqft;
      if (prev.maxSqft) updated.maxSqft = prev.maxSqft;
      if (prev.minYear) updated.minYear = prev.minYear;
      if (prev.maxYear) updated.maxYear = prev.maxYear;
      if (prev.amenities) updated.amenities = prev.amenities;
      return updated;
    });
  };

  const handleSidebarChange = (sideVals: SidebarFilterValues) => {
    setFilterParams(prev => {
      const updated: Record<string, string> = { ...prev, page: '1', limit: '12' };
      delete updated.minPrice;
      delete updated.maxPrice;
      delete updated.priceCurrency;
      delete updated.minSqft;
      delete updated.maxSqft;
      delete updated.minYear;
      delete updated.maxYear;
      delete updated.amenities;

      if (sideVals.minPrice) updated.minPrice = sideVals.minPrice;
      if (sideVals.maxPrice) updated.maxPrice = sideVals.maxPrice;
      if (sideVals.minPrice || sideVals.maxPrice) updated.priceCurrency = selectedCurrency;
      if (sideVals.minSqft) updated.minSqft = sideVals.minSqft;
      if (sideVals.maxSqft) updated.maxSqft = sideVals.maxSqft;
      if (sideVals.minYear) updated.minYear = sideVals.minYear;
      if (sideVals.maxYear) updated.maxYear = sideVals.maxYear;
      if (sideVals.amenities.length > 0) updated.amenities = sideVals.amenities.join(',');
      return updated;
    });
  };

  const handleResetAllFilters = () => {
    setFilterParams({ page: '1', limit: '12' });
  };

  const sidebarValues: SidebarFilterValues = {
    minPrice: filterParams.minPrice || '',
    maxPrice: filterParams.maxPrice || '',
    minSqft: filterParams.minSqft || '',
    maxSqft: filterParams.maxSqft || '',
    minYear: filterParams.minYear || '',
    maxYear: filterParams.maxYear || '',
    amenities: filterParams.amenities ? filterParams.amenities.split(',').filter(Boolean) : []
  };

  const activeSidebarCount =
    (sidebarValues.minPrice || sidebarValues.maxPrice ? 1 : 0) +
    (sidebarValues.minSqft || sidebarValues.maxSqft ? 1 : 0) +
    (sidebarValues.minYear || sidebarValues.maxYear ? 1 : 0) +
    sidebarValues.amenities.length;

  const handlePageChange = (newPage: number) => {
    setFilterParams({ ...filterParams, page: String(newPage) });
    window.scrollTo({ top: 200, behavior: 'smooth' });
  };

  const handleToggleCompare = (prop: Property) => {
    setCompareList(prev => {
      if (prev.some(p => p.id === prop.id)) {
        return prev.filter(p => p.id !== prop.id);
      }
      if (prev.length >= 4) {
        return [...prev.slice(1), prop];
      }
      return [...prev, prop];
    });
  };

  return (
    <div className="min-h-screen bg-stone-50 dark:bg-stone-950 text-stone-900 dark:text-stone-100 py-12">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-stone-200 dark:border-stone-800 pb-6 animate-fade-in-up">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.22em] text-amber-700 dark:text-amber-400">
              {tx(pageCustomConfig?.bannerEyebrow, 'home.featuredEyebrow', 'International Real Estate Catalog')}
            </p>
            <h1 className="font-serif text-3xl sm:text-4xl font-bold tracking-tight mt-1">
              {tx(pageCustomConfig?.bannerTitle, 'page.propertiesTitle', 'Global Property Portfolio')}
            </h1>
            <p className="text-xs text-stone-500 dark:text-stone-400 mt-1 tabular-nums">
              {pageCustomConfig?.bannerSubtitle && selectedLanguage === 'en'
                ? pageCustomConfig.bannerSubtitle
                : `${t('page.propertiesSubtitle', 'Discover luxury homes, apartments, commercial towers, and development land worldwide.')} (${properties.length} / ${total})`}
            </p>
          </div>

          <div className="flex items-center gap-1.5 bg-white dark:bg-stone-900 p-1 rounded-xl border border-stone-200 dark:border-stone-800 shadow-sm">
            <button
              type="button"
              onClick={() => setViewMode('grid')}
              className={`flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                viewMode === 'grid'
                  ? 'bg-stone-900 text-amber-300 dark:bg-amber-600 dark:text-stone-950 shadow-sm'
                  : 'text-stone-600 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800'
              }`}
            >
              <LayoutGrid className="w-3.5 h-3.5" />
              <span>Grid View</span>
            </button>
            <button
              type="button"
              data-guide="guide-map-view"
              onClick={() => setViewMode('map')}
              className={`flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                viewMode === 'map'
                  ? 'bg-stone-900 text-amber-300 dark:bg-amber-600 dark:text-stone-950 shadow-sm'
                  : 'text-stone-600 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800'
              }`}
            >
              <MapIcon className="w-3.5 h-3.5" />
              <span>Map View</span>
            </button>
          </div>
        </div>

        <div data-guide="guide-search">
          <PropertySearchFilter
            initialValues={filterParams}
            onFilterChange={handleFilterChange}
            onResetAll={handleResetAllFilters}
            countries={settings?.countriesServed}
          />
        </div>

        {/* Mobile Refine Sidebar Toggle */}
        <div className="lg:hidden flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => setMobileSidebarOpen(prev => !prev)}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 text-xs font-semibold text-stone-800 dark:text-stone-100 shadow-sm cursor-pointer whitespace-nowrap"
          >
            <SlidersHorizontal className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
            <span>{mobileSidebarOpen ? 'Hide Filter Sidebar' : 'Filter Sidebar (Price, Area, Year, Amenities)'}</span>
            {activeSidebarCount > 0 && (
              <span className="font-mono text-amber-700 dark:text-amber-400 tabular-nums">
                ({activeSidebarCount})
              </span>
            )}
          </button>

          {activeSidebarCount > 0 && (
            <button
              type="button"
              onClick={handleResetAllFilters}
              className="text-xs font-semibold text-stone-500 hover:text-amber-700 dark:text-stone-400 dark:hover:text-amber-400 underline cursor-pointer whitespace-nowrap"
            >
              Reset All
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Left Property Filter Sidebar */}
          <div data-guide="guide-filter-sidebar" className={`${mobileSidebarOpen ? 'block' : 'hidden'} lg:block lg:col-span-3 lg:sticky lg:top-24`}>
            <PropertyFilterSidebar
              values={sidebarValues}
              onChange={handleSidebarChange}
              onResetAll={handleResetAllFilters}
            />
          </div>

          {/* Right Main Portfolio Grid / Map */}
          <div className="lg:col-span-9 min-w-0">
            {viewMode === 'map' ? (
              <PropertyMap
                properties={properties}
                onSelectProperty={(p) => navigate(`/properties/${p.slug || p.id}`)}
              />
            ) : (
              <div>
                {loading ? (
                  <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
                    {[1, 2, 3, 4, 5, 6].map(i => (
                      <div key={i} className="h-96 rounded-xl bg-stone-200/60 dark:bg-stone-800 animate-pulse" />
                    ))}
                  </div>
                ) : properties.length === 0 ? (
                  <div className="bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 p-12 text-center space-y-4 shadow-sm max-w-lg mx-auto">
                    <div className="w-12 h-12 rounded-full bg-stone-100 dark:bg-stone-800 flex items-center justify-center mx-auto text-stone-400">
                      <AlertCircle className="w-6 h-6" />
                    </div>
                    <h3 className="font-serif text-lg font-bold">No Properties Match Your Filters</h3>
                    <p className="text-xs text-stone-500 dark:text-stone-400">
                      Adjust your category, price range, square footage, year built, or amenities filter to browse available properties.
                    </p>
                    <button
                      type="button"
                      onClick={handleResetAllFilters}
                      className="inline-flex items-center gap-1.5 bg-amber-600 hover:bg-amber-500 text-stone-950 font-semibold px-4 py-2 rounded-lg text-xs uppercase tracking-wider transition-colors cursor-pointer"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      <span>{t('common.resetFilters', 'Reset Filters')}</span>
                    </button>
                  </div>
                ) : (
                  <div className="space-y-10">
                    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
                      {properties.map((p, idx) => (
                        <div
                          key={p.id}
                          className="animate-fade-in-up"
                          style={{ animationDelay: `${(idx % 6) * 60}ms` }}
                        >
                          <PropertyCard
                            property={p}
                            onSelect={(prop) => navigate(`/properties/${prop.slug || prop.id}`)}
                            isCompared={compareList.some(c => c.id === p.id)}
                            onToggleCompare={handleToggleCompare}
                          />
                        </div>
                      ))}
                    </div>

                    {totalPages > 1 && (
                      <div className="flex items-center justify-center gap-2 pt-6">
                        <button
                          type="button"
                          onClick={() => handlePageChange(page - 1)}
                          disabled={page <= 1}
                          className="px-4 py-2 rounded-lg border border-stone-300 dark:border-stone-700 text-xs font-semibold disabled:opacity-40 cursor-pointer"
                        >
                          Previous
                        </button>
                        {Array.from({ length: totalPages }).map((_, i) => (
                          <button
                            key={i + 1}
                            type="button"
                            onClick={() => handlePageChange(i + 1)}
                            className={`w-9 h-9 rounded-lg text-xs font-semibold cursor-pointer ${
                              page === i + 1
                                ? 'bg-stone-900 text-amber-300 dark:bg-amber-600 dark:text-stone-950 font-bold'
                                : 'bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800'
                            }`}
                          >
                            {i + 1}
                          </button>
                        ))}
                        <button
                          type="button"
                          onClick={() => handlePageChange(page + 1)}
                          disabled={page >= totalPages}
                          className="px-4 py-2 rounded-lg border border-stone-300 dark:border-stone-700 text-xs font-semibold disabled:opacity-40 cursor-pointer"
                        >
                          Next
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Fixed Viewport Bottom Compare Properties Bar */}
      {compareList.length > 0 &&
        !compareModalOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            data-guide="guide-compare"
            className="fixed bottom-4 left-1/2 -translate-x-1/2 z-[65] w-[95%] max-w-4xl bg-stone-950/95 backdrop-blur-md text-white border border-stone-700/80 rounded-2xl shadow-2xl px-3.5 py-2.5 flex items-center justify-between gap-3"
          >
            <div className="flex items-center gap-2.5 min-w-0 flex-1">
              <div className="flex items-center gap-1.5 shrink-0">
                <Scale className="w-4 h-4 text-amber-400" />
                <span className="text-xs font-semibold whitespace-nowrap tabular-nums">
                  Compare ({compareList.length}/4)
                </span>
              </div>

              <div className="flex items-center gap-2 overflow-x-auto py-0.5">
                {compareList.map(c => {
                  const thumb = c.images?.find(i => i.isMain)?.url || c.images?.[0]?.url;
                  return (
                    <div
                      key={c.id}
                      className="inline-flex items-center gap-2 bg-stone-900 border border-stone-800 pl-1.5 pr-2 py-1 rounded-lg shrink-0"
                    >
                      {thumb ? (
                        <img
                          src={thumb}
                          alt={c.title}
                          referrerPolicy="no-referrer"
                          className="w-6 h-6 rounded object-cover shrink-0"
                        />
                      ) : (
                        <div className="w-6 h-6 rounded bg-stone-800 shrink-0" />
                      )}
                      <div className="min-w-0 max-w-[125px]">
                        <p className="text-[11px] font-medium truncate leading-tight">{c.title}</p>
                        <p className="text-[10px] text-amber-400 font-mono tabular-nums truncate leading-tight">
                          {formatPrice(c.originalPrice ?? c.price, c.rentPeriod, c.originalCurrency || c.currency)}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleToggleCompare(c)}
                        className="text-stone-400 hover:text-white cursor-pointer p-0.5"
                        title="Remove from comparison"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setCompareList([])}
                className="text-xs text-stone-400 hover:text-white px-2 py-1.5 cursor-pointer whitespace-nowrap"
              >
                Clear
              </button>
              <button
                type="button"
                onClick={() => setCompareModalOpen(true)}
                className="bg-amber-600 hover:bg-amber-500 text-stone-950 px-3.5 py-1.5 rounded-xl text-xs font-bold cursor-pointer whitespace-nowrap"
              >
                Compare Side-by-Side
              </button>
            </div>
          </div>,
          document.body
        )}

      {/* Side-by-Side Luxury Comparison Modal */}
      <PropertyCompareModal
        isOpen={compareModalOpen}
        properties={compareList}
        onClose={() => setCompareModalOpen(false)}
        onRemoveProperty={handleToggleCompare}
        onClearAll={() => setCompareList([])}
        onNavigate={navigate}
      />
    </div>
  );
};
