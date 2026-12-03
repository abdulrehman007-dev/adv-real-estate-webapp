import React, { useState, useEffect } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Wrench,
  ChevronRight,
  Sparkles
} from 'lucide-react';
import { HeroSlider } from '../components/HeroSlider.tsx';
import { PropertyCard } from '../components/PropertyCard.tsx';
import { PropertySearchFilter, SearchFilterValues } from '../components/PropertySearchFilter.tsx';
import { TestimonialsGrid } from '../components/TestimonialsGrid.tsx';
import { DynamicPageRenderer } from '../components/DynamicPageRenderer.tsx';
import { ScrollReveal } from '../components/ScrollReveal.tsx';
import { type PageChromeConfig } from '../components/SystemPageWrapper.tsx';
import { useCompany } from '../context/CompanyContext.tsx';
import { useCustomizer } from '../context/CustomizerContext.tsx';
import { api } from '../lib/api.ts';
import { applySeoMetadata } from '../lib/seoMeta.ts';
import { PROPERTY_CATEGORIES } from '../lib/propertyConstants.ts';
import type { Property, CustomizerSectionItem, HeroSlide, DynamicPage } from '../types/index.ts';

interface HomePageProps {
  navigate: (path: string) => void;
  openLoginModal: () => void;
  onChromeConfig?: (cfg: PageChromeConfig) => void;
}

const DEFAULT_HERO_SLIDES: HeroSlide[] = [
  {
    id: 'fallback-slide-1',
    imageUrl: 'https://images.unsplash.com/photo-1600596542815-ffad4c1539a9?auto=format&fit=crop&w=2000&q=85',
    title: 'Architectural Grandeur by the Ocean',
    subtitle: 'Award-winning coastal residence with bespoke infinity terrace and uninterrupted ocean horizon views.',
    buttonText: 'Explore Residence',
    buttonLink: '/properties/prop-1',
    secondaryButtonText: 'View All Properties',
    secondaryButtonLink: '/properties',
    order: 1,
    active: true
  },
  {
    id: 'fallback-slide-2',
    imageUrl: 'https://images.unsplash.com/photo-1600607687939-ce8a6c25118c?auto=format&fit=crop&w=2000&q=85',
    title: 'Sky Penthouse with Panoramic City Skyline',
    subtitle: 'Triple-aspect duplex featuring marble gallery halls, private elevator lobby, and 360-degree vistas.',
    buttonText: 'View Penthouse',
    buttonLink: '/properties/prop-2',
    secondaryButtonText: 'Rentals Collection',
    secondaryButtonLink: '/properties?category=rent',
    order: 2,
    active: true
  },
  {
    id: 'fallback-slide-3',
    imageUrl: 'https://images.unsplash.com/photo-1600585154340-be6161a56a0c?auto=format&fit=crop&w=2000&q=85',
    title: 'Historic Country Estate & Vineyards',
    subtitle: 'Secluded 45-hectare private sanctuary with restored heritage manor house and equestrian facilities.',
    buttonText: 'Discover Estate',
    buttonLink: '/properties/prop-3',
    secondaryButtonText: 'Land Opportunities',
    secondaryButtonLink: '/properties?category=land',
    order: 3,
    active: true
  }
];

const CATEGORY_IMAGE_FALLBACKS: Record<string, string> = {
  residential: 'https://images.unsplash.com/photo-1600585154340-be6161a56a0c?auto=format&fit=crop&w=900&q=80',
  commercial: 'https://images.unsplash.com/photo-1486406146926-c627a92ad1ab?auto=format&fit=crop&w=900&q=80',
  apartment: 'https://images.unsplash.com/photo-1600607687939-ce8a6c25118c?auto=format&fit=crop&w=900&q=80',
  house_villa: 'https://images.unsplash.com/photo-1600596542815-ffad4c1539a9?auto=format&fit=crop&w=900&q=80',
  land_plot: 'https://images.unsplash.com/photo-1500382017468-9049fed747ef?auto=format&fit=crop&w=900&q=80',
  rental: 'https://images.unsplash.com/photo-1512917774080-9991f1c4c750?auto=format&fit=crop&w=900&q=80',
  luxury: 'https://images.unsplash.com/photo-1613490493576-7fde63acd811?auto=format&fit=crop&w=900&q=80',
  office_retail: 'https://images.unsplash.com/photo-1497366216548-37526070297c?auto=format&fit=crop&w=900&q=80',
  industrial: 'https://images.unsplash.com/photo-1586528116311-ad8dd3c8310d?auto=format&fit=crop&w=900&q=80',
  international_investment: 'https://images.unsplash.com/photo-1512453979798-5ea266f8880c?auto=format&fit=crop&w=900&q=80'
};

const DEFAULT_SERVICES_IMAGE =
  'https://images.unsplash.com/photo-1600566753376-12c8ab7fb75b?auto=format&fit=crop&w=1000&q=80';

const DEFAULT_SECTIONS: CustomizerSectionItem[] = [
  { id: 'sec-hero', label: 'Hero Showcase Slider', visible: true, order: 1 },
  { id: 'sec-search', label: 'Global Property Search Bar', visible: true, order: 2 },
  { id: 'sec-curated', label: 'Curated Premier Portfolio', visible: true, order: 3 },
  { id: 'sec-categories', label: 'Worldwide Portfolio Sectors', visible: true, order: 4 },
  { id: 'sec-services', label: 'Tradesperson & Construction Services', visible: true, order: 5 },
  { id: 'sec-valuation', label: 'Property Valuation & Submission CTA', visible: true, order: 6 },
  { id: 'sec-testimonials', label: 'Client Reviews', visible: true, order: 7 }
];

export const HomePage: React.FC<HomePageProps> = ({ navigate, openLoginModal, onChromeConfig }) => {
  const { settings, t, selectedLanguage, selectedCurrency } = useCompany();
  const { customizer, isLoading: isCustomizerLoading } = useCustomizer();

  const [featuredProperties, setFeaturedProperties] = useState<Property[]>([]);
  const [loading, setLoading] = useState(true);
  const [homeCmsPage, setHomeCmsPage] = useState<DynamicPage | null>(null);

  const tx = (customValue: string | undefined, key: string, defaultEn: string) =>
    selectedLanguage !== 'en' ? t(key, customValue || defaultEn) : (customValue || t(key, defaultEn));

  useEffect(() => {
    const fetchFeatured = async () => {
      try {
        const res = await api.getProperties({ limit: '6', featured: 'true' });
        if (res.properties.length > 0) {
          setFeaturedProperties(res.properties);
        } else {
          const allRes = await api.getProperties({ limit: '6' });
          setFeaturedProperties(allRes.properties);
        }
      } catch (err) {
        console.warn('Failed to load featured properties:', err);
      } finally {
        setLoading(false);
      }
    };
    fetchFeatured();
  }, []);

  useEffect(() => {
    let active = true;
    api
      .getPublicPageBySlug('home')
      .then((res) => {
        if (!active || !res?.page) return;
        const p = res.page;
        setHomeCmsPage(p);
        const brandName = customizer?.brandName || settings?.companyName || 'Global Real Estate';
        applySeoMetadata({
          title: p.seoTitle || customizer?.seoTitle || p.title || brandName,
          description: p.seoDescription || customizer?.seoDescription || settings?.companyDescription || '',
          keywords: p.seoKeywords || customizer?.seoKeywords || '',
          ogTitle: p.ogTitle || p.seoTitle || customizer?.seoTitle || brandName,
          ogDescription: p.ogDescription || p.seoDescription || customizer?.seoDescription || '',
          ogImage: p.ogImage || customizer?.ogImage || p.featuredImage || '',
          ogType: p.ogType || 'website',
          canonicalUrl: p.canonicalUrl || '/',
          siteName: brandName
        });
        onChromeConfig?.({
          showHeader: p.showHeader !== false,
          showFooter: p.showFooter !== false
        });
      })
      .catch(() => {
        if (active) {
          setHomeCmsPage(null);
          onChromeConfig?.({ showHeader: true, showFooter: true });
        }
      });
    return () => {
      active = false;
    };
  }, [onChromeConfig]);

  const configuredSlides = (customizer?.heroSlider || []).filter(s => s.active);
  const slides = configuredSlides.length > 0 ? configuredSlides : DEFAULT_HERO_SLIDES;

  const orderedSections: CustomizerSectionItem[] = (
    customizer?.sectionsOrder && customizer.sectionsOrder.length > 0
      ? [...customizer.sectionsOrder].sort((a, b) => a.order - b.order)
      : DEFAULT_SECTIONS
  ).filter(s => s.visible !== false);

  const customCategories =
    customizer?.propertyCategories && customizer.propertyCategories.length > 0
      ? customizer.propertyCategories.filter(c => c.visible !== false)
      : PROPERTY_CATEGORIES.filter(c => c.id !== 'all').map(c => ({
          id: c.id,
          label: c.label,
          description: c.description,
          imageUrl: CATEGORY_IMAGE_FALLBACKS[c.id] || ''
        }));

  const navigateWithFilters = (filters: SearchFilterValues) => {
    const params = new URLSearchParams();
    if (filters.search) params.set('search', filters.search);
    if (filters.category && filters.category !== 'all') params.set('category', filters.category);
    if (filters.transactionType && filters.transactionType !== 'all') params.set('transactionType', filters.transactionType);
    if (filters.country && filters.country !== 'all') params.set('country', filters.country);
    if (filters.minPrice) params.set('minPrice', filters.minPrice);
    if (filters.maxPrice) params.set('maxPrice', filters.maxPrice);
    if (filters.minPrice || filters.maxPrice) params.set('priceCurrency', selectedCurrency);
    if (filters.bedrooms && filters.bedrooms !== 'all') params.set('bedrooms', filters.bedrooms);
    if (filters.bathrooms && filters.bathrooms !== 'all') params.set('bathrooms', filters.bathrooms);
    if (filters.condition && filters.condition !== 'all') params.set('condition', filters.condition);
    if (filters.sort) params.set('sort', filters.sort);
    const qs = params.toString();
    navigate(qs ? `/properties?${qs}` : '/properties');
  };

  const renderHeroSection = (sec: CustomizerSectionItem) => (
    <HeroSlider
      key={sec.id}
      slides={slides}
      speed={customizer?.sliderSpeed || 6}
      autoPlay={customizer?.sliderAutoPlay ?? true}
      transition={customizer?.sliderTransition || 'fade'}
      trackingEnabled={!isCustomizerLoading}
      navigate={navigate}
    />
  );

  const renderSearchSection = (sec: CustomizerSectionItem) => (
    <section
      key={sec.id}
      data-guide="guide-search"
      className="relative -mt-10 sm:-mt-12 lg:-mt-14 z-30 max-w-6xl mx-auto px-4 sm:px-6 animate-slide-up"
    >
      <PropertySearchFilter
        onFilterChange={navigateWithFilters}
        onSearchSubmit={navigateWithFilters}
        showSearchButton={true}
        countries={settings?.countriesServed}
      />
    </section>
  );

  const renderCuratedSection = (sec: CustomizerSectionItem) => (
    <section
      key={sec.id}
      style={{
        backgroundColor: sec.backgroundColor || undefined,
        color: sec.textColor || undefined
      }}
      className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-20 sm:py-24"
    >
      <div className="flex flex-col md:flex-row md:items-end justify-between mb-12 gap-4 animate-fade-in">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.22em] text-amber-700 dark:text-amber-400 mb-2">
            {tx(sec.eyebrowText, 'home.featuredEyebrow', 'Curated Global Portfolio')}
          </p>
          <h2 className="font-serif text-3xl sm:text-4xl font-bold tracking-tight text-balance">
            {tx(sec.heading, 'home.featuredHeading', 'Signature Residences & Trophy Estates')}
          </h2>
          <p className="text-sm text-stone-600 dark:text-stone-400 mt-2 max-w-2xl">
            {tx(sec.subheading, 'home.featuredSubheading', 'Explore hand-selected architectural homes, sky penthouses, and investment holdings worldwide.')}
          </p>
        </div>
        <button
          type="button"
          onClick={() => navigate(sec.buttonLink || '/properties')}
          className="inline-flex items-center gap-2 text-sm font-semibold hover:text-amber-700 dark:hover:text-amber-400 transition-colors group cursor-pointer shrink-0"
        >
          <span>{tx(sec.buttonText, 'common.viewAllProperties', 'View All Properties')}</span>
          <ArrowRight className="w-4 h-4 transition-transform duration-300 group-hover:translate-x-1.5" />
        </button>
      </div>

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
          {[1, 2, 3].map(i => (
            <div key={i} className="h-96 rounded-2xl bg-stone-200/70 dark:bg-stone-800 animate-pulse" />
          ))}
        </div>
      ) : featuredProperties.length === 0 ? (
        <div className="rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-12 text-center space-y-3">
          <p className="font-serif text-xl font-bold">{t('common.exploreCollection', 'Explore Collection')}</p>
          <p className="text-xs text-stone-500 dark:text-stone-400 max-w-md mx-auto">
            {t('page.propertiesSubtitle', 'Discover luxury homes, apartments, commercial towers, and development land worldwide.')}
          </p>
          <button
            type="button"
            onClick={() => navigate('/properties')}
            className="btn-luxury bg-stone-900 dark:bg-amber-600 text-amber-300 dark:text-stone-950 px-6 py-2.5 rounded-xl text-xs font-bold uppercase tracking-wider cursor-pointer"
          >
            {t('common.viewAllProperties', 'View All Properties')}
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
          {featuredProperties.map((property, idx) => (
            <div
              key={property.id}
              className="animate-fade-in-up"
              style={{ animationDelay: `${idx * 80}ms` }}
            >
              <PropertyCard
                property={property}
                onSelect={(p) => navigate(`/properties/${p.slug || p.id}`)}
              />
            </div>
          ))}
        </div>
      )}
    </section>
  );

  const renderCategoriesSection = (sec: CustomizerSectionItem) => (
    <section
      key={sec.id}
      style={{
        backgroundColor: sec.backgroundColor || undefined,
        color: sec.textColor || undefined
      }}
      className="bg-stone-100 dark:bg-stone-900 text-stone-900 dark:text-white py-20 sm:py-24 border-y border-stone-200 dark:border-stone-800"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="text-center max-w-2xl mx-auto mb-14 space-y-3 animate-fade-in">
          <p className="text-xs font-semibold uppercase tracking-[0.22em] text-amber-700 dark:text-amber-400">
            {tx(sec.eyebrowText, 'home.categoriesEyebrow', 'Worldwide Portfolio Sectors')}
          </p>
          <h2 className="font-serif text-3xl sm:text-4xl font-bold tracking-tight text-balance">
            {tx(sec.heading, 'home.categoriesHeading', 'Explore by Property Category')}
          </h2>
          <p className="text-sm text-stone-600 dark:text-stone-400 leading-relaxed">
            {tx(
              sec.subheading || sec.bodyText,
              'home.categoriesSubheading',
              'Dedicated advisory teams across residential, commercial, land, and cross-border yield assets.'
            )}
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-5">
          {customCategories.map((cat, idx) => {
            const bgImg = cat.imageUrl || CATEGORY_IMAGE_FALLBACKS[cat.id] || CATEGORY_IMAGE_FALLBACKS.luxury;
            return (
              <div
                key={cat.id}
                onClick={() => navigate(`/properties?category=${cat.id}`)}
                className="group relative rounded-2xl overflow-hidden cursor-pointer border border-stone-200 dark:border-stone-800 bg-stone-950 p-6 flex flex-col justify-between min-h-[225px] hover:border-amber-500/60 transition-all duration-300 luxury-card animate-fade-in-up"
                style={{ animationDelay: `${idx * 50}ms` }}
              >
                <img
                  src={bgImg}
                  alt={cat.label}
                  referrerPolicy="no-referrer"
                  loading="lazy"
                  className="absolute inset-0 w-full h-full object-cover opacity-45 group-hover:scale-105 group-hover:opacity-55 transition-all duration-700"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-stone-950 via-stone-950/75 to-stone-950/35" />

                <div className="relative z-10 space-y-2">
                  <span className="text-[11px] font-mono text-amber-400">
                    {String(idx + 1).padStart(2, '0')}
                  </span>
                  <h3 className="font-serif text-lg font-bold text-white group-hover:text-amber-300 transition-colors">
                    {cat.label}
                  </h3>
                  <p className="text-xs text-stone-200 line-clamp-2 leading-relaxed">
                    {cat.description}
                  </p>
                </div>

                <div className="relative z-10 pt-4 flex items-center gap-1.5 text-xs font-semibold text-amber-300">
                  <span>{t('common.exploreCollection', 'Explore Sector')}</span>
                  <ChevronRight className="w-3.5 h-3.5 group-hover:translate-x-1 transition-transform" />
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );

  const renderServicesSection = (sec: CustomizerSectionItem) => (
    <section
      key={sec.id}
      style={{
        backgroundColor: sec.backgroundColor || undefined,
        color: sec.textColor || undefined
      }}
      className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-20 sm:py-24"
    >
      <div className="bg-white dark:bg-stone-900 rounded-3xl p-8 sm:p-14 border border-stone-200/90 dark:border-stone-800 shadow-sm flex flex-col lg:flex-row items-center justify-between gap-12 luxury-card">
        <div className="space-y-6 max-w-2xl">
          <p className="inline-flex items-center gap-2 text-amber-800 dark:text-amber-400 text-xs font-semibold uppercase tracking-wider">
            <Wrench className="w-3.5 h-3.5" />
            <span>{tx(sec.eyebrowText, 'nav.services', 'Property Construction & Trades')}</span>
          </p>

          <h2 className="font-serif text-3xl sm:text-4xl font-bold leading-tight text-balance">
            {tx(sec.heading, 'page.servicesTitle', 'Bespoke Architectural Renovations & Certified Trade Specialists')}
          </h2>

          <p className="text-sm text-stone-600 dark:text-stone-400 leading-relaxed">
            {tx(
              sec.subheading || sec.bodyText,
              'page.servicesSubtitle',
              'Every residence and commercial asset is supported by our vetted network of master builders, automation engineers, and landscape architects.'
            )}
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 text-xs">
            <div className="flex items-center gap-2.5">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 flex-shrink-0" />
              <span className="font-medium">Master Builders & Structural Engineers</span>
            </div>
            <div className="flex items-center gap-2.5">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 flex-shrink-0" />
              <span className="font-medium">Smart-Home Automation Specialists</span>
            </div>
            <div className="flex items-center gap-2.5">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 flex-shrink-0" />
              <span className="font-medium">Verified License & Insurance Credentials</span>
            </div>
            <div className="flex items-center gap-2.5">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 flex-shrink-0" />
              <span className="font-medium">Turnkey Estate Care & Maintenance</span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-4 pt-4">
            <button
              type="button"
              onClick={() => navigate(sec.buttonLink || '/services')}
              className="btn-luxury bg-stone-900 hover:bg-stone-800 dark:bg-amber-600 dark:hover:bg-amber-500 dark:text-stone-950 text-amber-300 px-6 py-3 rounded-xl text-xs font-semibold uppercase tracking-wider transition-all cursor-pointer shadow-md"
            >
              {tx(sec.buttonText, 'page.servicesTitle', 'Explore Property Services')}
            </button>
            <button
              type="button"
              onClick={() => navigate(sec.secondaryButtonLink || '/services?action=quote')}
              className="btn-luxury border border-stone-300 dark:border-stone-700 hover:border-stone-900 dark:hover:border-white px-6 py-3 rounded-xl text-xs font-semibold uppercase tracking-wider transition-all cursor-pointer bg-stone-50 dark:bg-stone-950 text-stone-900 dark:text-stone-100"
            >
              {sec.secondaryButtonText || 'Request a Trade Quote'}
            </button>
          </div>
        </div>

        <div className="w-full lg:w-[420px] flex-shrink-0">
          <div className="relative rounded-2xl overflow-hidden shadow-2xl border border-stone-200 dark:border-stone-800 bg-stone-900 h-80 sm:h-96 img-zoom-container">
            <img
              src={sec.imageUrl || DEFAULT_SERVICES_IMAGE}
              alt={sec.heading || 'Architectural Renovations & Property Services'}
              referrerPolicy="no-referrer"
              loading="lazy"
              className="w-full h-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-stone-950/85 via-stone-950/20 to-transparent" />
            <div className="absolute bottom-5 left-5 right-5 text-white space-y-1">
              <span className="text-[10px] uppercase tracking-[0.2em] text-amber-300 font-semibold block">
                Accredited Craftsmanship
              </span>
              <p className="font-serif text-lg font-bold leading-snug">
                Verified Licensed Contractors & Estate Engineers
              </p>
            </div>
          </div>
        </div>
      </div>
    </section>
  );

  const renderValuationSection = (sec: CustomizerSectionItem) => (
    <section
      key={sec.id}
      style={{
        backgroundColor: sec.backgroundColor || undefined,
        color: sec.textColor || undefined
      }}
      className="bg-stone-100 dark:bg-stone-950 text-stone-900 dark:text-white py-20 sm:py-24 border-t border-stone-200 dark:border-stone-800 relative overflow-hidden"
    >
      <div
        aria-hidden="true"
        className="absolute inset-0 pointer-events-none opacity-25 bg-[radial-gradient(ellipse_at_top,_rgba(193,137,65,0.28),_transparent_65%)]"
      />
      <div className="max-w-5xl mx-auto px-4 text-center space-y-6 relative z-10 animate-fade-in">
        <p className="text-xs font-semibold uppercase tracking-[0.22em] text-amber-700 dark:text-amber-400">
          {tx(sec.eyebrowText, 'home.valuationEyebrow', 'Private Mandate Desk')}
        </p>
        <h2 className="font-serif text-3xl sm:text-5xl font-bold tracking-tight leading-tight text-balance">
          {tx(sec.heading, 'home.valuationHeading', 'List or Value Your Asset Confidentially')}
        </h2>
        <p className="text-sm sm:text-base text-stone-600 dark:text-stone-300 max-w-2xl mx-auto leading-relaxed">
          {tx(
            sec.subheading || sec.bodyText,
            'home.valuationBody',
            'Receive an international comparative valuation and bespoke marketing strategy for residential, commercial, or land mandates.'
          )}
        </p>
        <div className="pt-4 flex flex-wrap items-center justify-center gap-4">
          {settings?.listWithUsEnabled !== false && (
            <button
              type="button"
              onClick={() => navigate(sec.buttonLink || '/submit-property')}
              style={{
                backgroundColor: 'var(--theme-btn-bg)',
                color: 'var(--theme-btn-text)',
                borderRadius: 'var(--theme-radius)'
              }}
              className="btn-luxury px-8 py-4 font-bold text-xs uppercase tracking-wider transition-all duration-200 cursor-pointer shadow-xl"
            >
              {tx(sec.buttonText, 'home.valuationPrimaryBtn', 'Submit Property Mandate')}
            </button>
          )}
          <button
            type="button"
            onClick={() => navigate(sec.secondaryButtonLink || '/contact')}
            className="btn-luxury border border-stone-300 dark:border-stone-700 hover:border-stone-900 dark:hover:border-white text-stone-800 dark:text-stone-200 bg-white dark:bg-transparent px-8 py-4 rounded-xl font-semibold text-xs uppercase tracking-wider transition-all duration-200 cursor-pointer"
          >
            {tx(sec.secondaryButtonText, 'home.valuationSecondaryBtn', 'Request Private Advisory')}
          </button>
        </div>
      </div>
    </section>
  );

  const renderTestimonialsSection = (sec: CustomizerSectionItem) => {
    const cleanHeading =
      sec.heading && sec.heading !== 'Private Client Testimonials' ? sec.heading : undefined;
    return (
      <TestimonialsGrid
        key={sec.id}
        eyebrow={tx(sec.eyebrowText, 'home.testimonialsEyebrow', 'Verified Client Experiences')}
        heading={tx(cleanHeading, 'home.testimonialsHeading', 'Client Reviews')}
        subheading={tx(sec.subheading, 'home.testimonialsSubheading', 'Verified experiences from family offices, institutional buyers, and international homeowners.')}
        variant="homepage"
        navigate={navigate}
        openLoginModal={openLoginModal}
      />
    );
  };

  const renderSection = (sec: CustomizerSectionItem) => {
    const baseId = sec.id.replace(/-copy-\d+$/, '');
    switch (baseId) {
      case 'sec-hero':
      case 'hero':
        return renderHeroSection(sec);

      case 'sec-search':
      case 'search':
        return renderSearchSection(sec);

      case 'sec-curated':
      case 'featured':
        return <ScrollReveal key={sec.id}>{renderCuratedSection(sec)}</ScrollReveal>;

      case 'sec-categories':
      case 'categories':
        return <ScrollReveal key={sec.id} delayMs={60}>{renderCategoriesSection(sec)}</ScrollReveal>;

      case 'sec-services':
      case 'services':
        if (settings?.tradersEnabled === false) return null;
        return <ScrollReveal key={sec.id} delayMs={60}>{renderServicesSection(sec)}</ScrollReveal>;

      case 'sec-valuation':
      case 'cta':
        return <ScrollReveal key={sec.id} delayMs={60}>{renderValuationSection(sec)}</ScrollReveal>;

      case 'sec-testimonials':
      case 'testimonials':
        return <ScrollReveal key={sec.id} delayMs={60}>{renderTestimonialsSection(sec)}</ScrollReveal>;

      default:
        // Never render empty placeholder cards without real user-authored CMS content
        if (!sec.heading && !sec.bodyText && !sec.subheading) {
          return null;
        }
        return (
          <section
            key={sec.id}
            style={{
              backgroundColor: sec.backgroundColor || undefined,
              color: sec.textColor || undefined
            }}
            className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 animate-fade-in"
          >
            <div
              style={{
                backgroundColor: sec.backgroundColor || 'var(--theme-card)',
                borderColor: 'var(--theme-border)',
                borderRadius: 'var(--theme-radius)',
                boxShadow: 'var(--theme-shadow)'
              }}
              className="border p-8 sm:p-12 space-y-4"
            >
              {sec.subheading && (
                <p style={{ color: 'var(--theme-accent)' }} className="text-xs font-semibold uppercase tracking-widest">
                  {sec.subheading}
                </p>
              )}
              {sec.heading && <h2 className="font-serif text-3xl font-bold">{sec.heading}</h2>}
              {sec.bodyText && (
                <p className="text-sm opacity-85 leading-relaxed max-w-3xl whitespace-pre-line">
                  {sec.bodyText}
                </p>
              )}
              {sec.buttonText && (
                <div className="pt-2">
                  <button
                    type="button"
                    onClick={() => navigate(sec.buttonLink || '/properties')}
                    style={{
                      backgroundColor: 'var(--theme-btn-bg)',
                      color: 'var(--theme-btn-text)',
                      borderRadius: 'var(--theme-radius)'
                    }}
                    className="btn-luxury px-6 py-3 text-xs font-bold uppercase tracking-wider cursor-pointer"
                  >
                    {sec.buttonText}
                  </button>
                </div>
              )}
            </div>
          </section>
        );
    }
  };

  const homeCustomCfg = homeCmsPage?.customConfig;
  const showBuiltInHome = homeCustomCfg?.showDefaultContent !== false;
  const showHomeCmsHero = Boolean(homeCustomCfg?.showHero && homeCmsPage);
  const hasHomeCmsSections = Boolean(homeCmsPage?.sections && homeCmsPage.sections.length > 0);

  return (
    <div
      style={{ backgroundColor: 'var(--theme-bg, #fafaf9)', color: 'var(--theme-text, #1c1917)' }}
      className="min-h-screen overflow-x-clip transition-colors"
    >
      {showHomeCmsHero && homeCmsPage && (
        <section className="relative overflow-hidden bg-stone-900 dark:bg-stone-950 text-white border-b border-stone-800 py-14 sm:py-20">
          {homeCmsPage.featuredImage && (
            <>
              <img
                src={homeCmsPage.featuredImage}
                alt={homeCustomCfg?.bannerTitle || homeCmsPage.title}
                referrerPolicy="no-referrer"
                className="absolute inset-0 w-full h-full object-cover opacity-35"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-stone-950 via-stone-950/70 to-stone-950/40" />
            </>
          )}
          <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-3">
            {homeCustomCfg?.bannerEyebrow && (
              <p className="text-xs font-semibold uppercase tracking-[0.22em] text-amber-400">
                {homeCustomCfg.bannerEyebrow}
              </p>
            )}
            <h2 className="font-serif text-3xl sm:text-5xl font-bold tracking-tight text-balance">
              {homeCustomCfg?.bannerTitle || homeCmsPage.title}
            </h2>
            {(homeCustomCfg?.bannerSubtitle || homeCmsPage.seoDescription) && (
              <p className="text-sm sm:text-base text-stone-300 max-w-2xl leading-relaxed">
                {homeCustomCfg?.bannerSubtitle || homeCmsPage.seoDescription}
              </p>
            )}
          </div>
        </section>
      )}

      {homeCustomCfg?.accentNote && (
        <div className="bg-amber-50 dark:bg-amber-950/50 border-b border-amber-200 dark:border-amber-800/70 py-2.5 px-4 text-xs text-amber-950 dark:text-amber-200">
          <div className="max-w-7xl mx-auto flex items-center justify-center gap-2 text-center font-medium">
            <Sparkles className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
            <span>{homeCustomCfg.accentNote}</span>
          </div>
        </div>
      )}

      {showBuiltInHome && orderedSections.map(renderSection)}

      {hasHomeCmsSections && homeCmsPage && (
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
          <DynamicPageRenderer
            sections={homeCmsPage.sections}
            navigate={navigate}
            properties={featuredProperties}
          />
        </div>
      )}
    </div>
  );
};
