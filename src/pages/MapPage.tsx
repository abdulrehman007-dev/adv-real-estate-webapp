import React, { useState, useEffect } from 'react';
import { PropertyMap } from '../components/PropertyMap.tsx';
import { api } from '../lib/api.ts';
import { useCompany } from '../context/CompanyContext.tsx';
import { Search, Compass, ExternalLink } from 'lucide-react';
import { getCategoryLabel } from '../lib/propertyConstants.ts';
import type { Property, DynamicPageCustomConfig } from '../types/index.ts';

interface MapPageProps {
  navigate: (path: string) => void;
  pageCustomConfig?: DynamicPageCustomConfig;
}

export const MapPage: React.FC<MapPageProps> = ({ navigate, pageCustomConfig }) => {
  const { formatPrice, propertyCategories, t, selectedLanguage } = useCompany();
  const tx = (customVal: string | undefined, key: string, fallback: string) =>
    selectedLanguage !== 'en' ? t(key, customVal || fallback) : (customVal || t(key, fallback));

  const categoryOptions = [
    { id: 'all', label: t('common.anyCategory', 'All Categories'), shortLabel: t('common.allProperties', 'All') },
    ...propertyCategories
  ];
  const [properties, setProperties] = useState<Property[]>([]);
  const [filteredProperties, setFilteredProperties] = useState<Property[]>([]);
  const [selectedProperty, setSelectedProperty] = useState<Property | null>(null);
  const [hoveredPropertyId, setHoveredPropertyId] = useState<string | null>(null);
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchAll = async () => {
      try {
        const res = await api.getProperties({ limit: '500' });
        setProperties(res.properties);
        setFilteredProperties(res.properties);
      } catch (err) {
        console.error('Failed to load map properties:', err);
      } finally {
        setLoading(false);
      }
    };
    fetchAll();
  }, []);

  useEffect(() => {
    let list = [...properties];
    if (categoryFilter !== 'all') {
      list = list.filter(
        p =>
          p.category === categoryFilter ||
          p.listingType === categoryFilter ||
          p.transactionType === categoryFilter ||
          (categoryFilter === 'land_plot' && p.listingType === 'land') ||
          (categoryFilter === 'rental' && p.listingType === 'rent')
      );
    }
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      list = list.filter(
        p =>
          p.title.toLowerCase().includes(q) ||
          p.city.toLowerCase().includes(q) ||
          p.country.toLowerCase().includes(q)
      );
    }
    setFilteredProperties(list);
    if (list.length > 0 && (!selectedProperty || !list.some(p => p.id === selectedProperty.id))) {
      setSelectedProperty(list[0]);
    }
  }, [categoryFilter, searchQuery, properties]);

  return (
    <div className="min-h-screen bg-stone-50 dark:bg-stone-950 text-stone-900 dark:text-stone-100 py-8 transition-colors">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
        {/* Header & Controls Toolbar */}
        <div data-guide="guide-map-view" className="space-y-4 border-b border-stone-200 dark:border-stone-800 pb-6">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div className="space-y-1.5">
              <div className="flex items-center gap-2 text-amber-700 dark:text-amber-400 text-xs font-semibold uppercase tracking-wider">
                <Compass className="w-4 h-4" />
                <span>{tx(pageCustomConfig?.bannerEyebrow, 'nav.map', 'Spatial Geospatial Coordinates')}</span>
              </div>
              <h1 className="font-serif text-2xl sm:text-3xl font-bold text-stone-900 dark:text-white tracking-tight">
                {tx(pageCustomConfig?.bannerTitle, 'page.mapTitle', 'Worldwide Property Map Explorer')}
              </h1>
              <p className="text-xs text-stone-600 dark:text-stone-400 max-w-2xl">
                {tx(
                  pageCustomConfig?.bannerSubtitle,
                  'page.mapSubtitle',
                  'Interactive global cartographic plotting with live category filtering, verified coordinates, and synced property cards.'
                )}
              </p>
            </div>

            {/* Total Results Count Badge */}
            <div className="text-xs text-stone-700 dark:text-stone-300 flex items-center gap-2 self-start md:self-auto bg-white dark:bg-stone-900 px-3 py-1.5 rounded-lg border border-stone-200 dark:border-stone-800 flex-shrink-0 tabular-nums shadow-sm">
              <span>
                <strong className="text-stone-900 dark:text-white">{filteredProperties.length}</strong> / {properties.length}
              </span>
            </div>
          </div>

          {/* Search bar & Category Filter Strip */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 pt-2">
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={t('common.locationKeyword', 'Filter by city, title, country...')}
                className="w-full pl-10 pr-9 py-2 bg-white dark:bg-stone-900 border border-stone-300 dark:border-stone-700/80 rounded-xl text-xs text-stone-900 dark:text-white placeholder-stone-400 focus:outline-none focus:border-amber-500/80 focus:ring-1 focus:ring-amber-500/50 transition-all"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-stone-400 hover:text-stone-900 dark:hover:text-white p-0.5 rounded cursor-pointer text-xs"
                  title={t('common.resetFilters', 'Clear search')}
                >
                  ✕
                </button>
              )}
            </div>

            <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-none py-1">
              {categoryOptions.map(cat => (
                <button
                  type="button"
                  key={cat.id}
                  onClick={() => setCategoryFilter(cat.id)}
                  className={`whitespace-nowrap px-3.5 py-1.5 rounded-lg text-xs font-medium transition-all duration-300 cursor-pointer ${
                    categoryFilter === cat.id
                      ? 'bg-stone-900 dark:bg-amber-600 text-amber-300 dark:text-stone-950 font-bold shadow-md scale-[1.02]'
                      : 'bg-white dark:bg-stone-900 text-stone-700 dark:text-stone-300 hover:text-stone-900 dark:hover:text-white hover:bg-stone-100 dark:hover:bg-stone-800 border border-stone-200 dark:border-stone-700/60'
                  }`}
                >
                  {cat.shortLabel || cat.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Map Explorer Canvas & Sidebar Layout */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2">
            <PropertyMap
              properties={filteredProperties}
              selectedPropertyId={selectedProperty?.id}
              hoveredPropertyId={hoveredPropertyId}
              onHighlightProperty={(p) => setSelectedProperty(p)}
              onSelectProperty={(p) => {
                setSelectedProperty(p);
                navigate(`/properties/${p.slug || p.id}`);
              }}
            />
          </div>

          <div className="space-y-4 max-h-[650px] overflow-y-auto pr-2 pb-28 scroll-smooth">
            <h3 className="font-serif text-sm font-semibold uppercase tracking-wider text-amber-700 dark:text-amber-400 tabular-nums">
              {loading ? t('common.loading', 'Loading...') : `${t('nav.properties', 'Listings')} (${filteredProperties.length})`}
            </h3>

            {filteredProperties.length === 0 ? (
              <div className="p-8 bg-white dark:bg-stone-900 rounded-xl text-center text-xs text-stone-500 dark:text-stone-400 border border-stone-200 dark:border-stone-800 animate-fade-in">
                No plotted properties match this category and query filter.
              </div>
            ) : (
              filteredProperties.map(p => (
                <div
                  key={p.id}
                  onClick={() => setSelectedProperty(p)}
                  onMouseEnter={() => setHoveredPropertyId(p.id)}
                  onMouseLeave={() => setHoveredPropertyId(prev => (prev === p.id ? null : prev))}
                  className={`p-3 rounded-xl border transition-all duration-300 cursor-pointer flex gap-3.5 luxury-card animate-fade-in ${
                    selectedProperty?.id === p.id
                      ? 'bg-amber-50/70 dark:bg-stone-800/90 border-amber-500 ring-1 ring-amber-500/80 shadow-md'
                      : 'bg-white dark:bg-stone-900 border-stone-200 dark:border-stone-800 hover:border-stone-300 dark:hover:border-stone-700'
                  }`}
                >
                  <img
                    src={p.images[0]?.url || 'https://images.unsplash.com/photo-1600596542815-ffad4c1539a9?auto=format&fit=crop&w=300&q=80'}
                    alt={p.title}
                    referrerPolicy="no-referrer"
                    className="w-20 h-20 rounded-lg object-cover flex-shrink-0 transition-transform duration-500 hover:scale-105"
                  />
                  <div className="flex-1 min-w-0 space-y-1">
                    <div className="flex items-center justify-between text-[10px]">
                      <span className="text-amber-700 dark:text-amber-400 font-semibold uppercase tracking-wider">
                        {getCategoryLabel(p.category, p.listingType, propertyCategories)}
                      </span>
                      <span className="text-stone-400">{p.refNumber}</span>
                    </div>
                    <h4 className="font-serif text-xs font-bold text-stone-900 dark:text-white truncate hover:text-amber-600 dark:hover:text-amber-400 transition-colors">
                      {p.title}
                    </h4>
                    <p className="text-[11px] text-stone-500 dark:text-stone-400 truncate">
                      {p.hideExactAddress && !p.exactLocationDisclosed
                        ? `${p.approximateLocation || p.city}, ${p.country}`
                        : `${p.city}, ${p.country}`}
                      {p.hideExactAddress && p.publicPinAvailable === false ? ' · Locality only (no pin)' : ''}
                    </p>
                    <div className="flex items-center justify-between pt-1">
                      <span className="text-xs font-serif font-bold text-amber-700 dark:text-amber-300 tabular-nums">
                        {formatPrice(p.originalPrice ?? p.price, p.rentPeriod, p.originalCurrency || p.currency)}
                      </span>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          navigate(`/properties/${p.slug || p.id}`);
                        }}
                        className="text-[10px] text-amber-700 dark:text-amber-400 hover:underline flex items-center gap-0.5 cursor-pointer"
                      >
                        <span>{t('common.viewDetails', 'Details')}</span>
                        <ExternalLink className="w-2.5 h-2.5" />
                      </button>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
