import React, { useState, useEffect } from 'react';
import { ArrowLeft, Sparkles } from 'lucide-react';
import { api } from '../lib/api.ts';
import { applySeoMetadata } from '../lib/seoMeta.ts';
import { DynamicPageRenderer } from '../components/DynamicPageRenderer.tsx';
import type { PageChromeConfig } from '../components/SystemPageWrapper.tsx';
import type { DynamicPage as DynamicPageType, Property } from '../types/index.ts';

interface DynamicPageProps {
  slug: string;
  navigate: (path: string) => void;
  onChromeConfig?: (cfg: PageChromeConfig) => void;
}

export const DynamicPage: React.FC<DynamicPageProps> = ({ slug, navigate, onChromeConfig }) => {
  const [page, setPage] = useState<DynamicPageType | null>(null);
  const [properties, setProperties] = useState<Property[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    const loadPage = async () => {
      setLoading(true);
      setError('');
      try {
        const res = await api.getPublicPageBySlug(slug);
        setPage(res.page);
        applySeoMetadata({
          title: res.page.seoTitle || res.page.title,
          description: res.page.seoDescription || '',
          keywords: res.page.seoKeywords || '',
          ogTitle: res.page.ogTitle || res.page.seoTitle || res.page.title,
          ogDescription: res.page.ogDescription || res.page.seoDescription || '',
          ogImage: res.page.ogImage || res.page.featuredImage || '',
          ogType: res.page.ogType || 'website',
          canonicalUrl: res.page.canonicalUrl || `/p/${res.page.slug}`
        });
        onChromeConfig?.({
          showHeader: res.page.showHeader !== false,
          showFooter: res.page.showFooter !== false
        });
        if (res.page.sections?.some(s => s.type === 'property_grid')) {
          const propRes = await api.getProperties({ limit: '6' }).catch(() => ({ properties: [] }));
          setProperties(propRes.properties || []);
        }
      } catch (err: any) {
        setError(err.message || 'Page not found');
      } finally {
        setLoading(false);
      }
    };
    loadPage();
  }, [slug]);

  if (loading) {
    return (
      <div className="min-h-screen bg-stone-50 dark:bg-stone-950 flex items-center justify-center p-8">
        <div className="w-8 h-8 border-4 border-amber-600 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  if (error || !page) {
    return (
      <div className="min-h-screen bg-stone-50 dark:bg-stone-950 text-stone-900 dark:text-stone-100 flex items-center justify-center p-8">
        <div className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-2xl p-8 max-w-md text-center space-y-4">
          <h2 className="font-serif text-xl font-bold">Page Not Found</h2>
          <p className="text-xs text-stone-500 dark:text-stone-400">{error || 'This page is currently unpublished or does not exist.'}</p>
          <button
            type="button"
            onClick={() => navigate('/')}
            className="inline-flex items-center gap-2 bg-stone-900 dark:bg-amber-600 text-amber-300 dark:text-stone-950 px-4 py-2 rounded-lg text-xs font-semibold cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to Home</span>
          </button>
        </div>
      </div>
    );
  }

  const containerClass =
    page.layout === 'full_width'
      ? 'w-full px-4 sm:px-8'
      : 'max-w-7xl mx-auto px-4 sm:px-6 lg:px-8';

  const customCfg = page.customConfig;

  return (
    <div className="min-h-screen bg-stone-50 dark:bg-stone-950 text-stone-900 dark:text-stone-100">
      {customCfg?.showHero && (
        <section className="relative overflow-hidden bg-stone-900 dark:bg-stone-950 text-white border-b border-stone-800 py-14 sm:py-20">
          {page.featuredImage && (
            <>
              <img
                src={page.featuredImage}
                alt={customCfg.bannerTitle || page.title}
                referrerPolicy="no-referrer"
                className="absolute inset-0 w-full h-full object-cover opacity-35"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-stone-950 via-stone-950/70 to-stone-950/40" />
            </>
          )}
          <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-3">
            {customCfg.bannerEyebrow && (
              <p className="text-xs font-semibold uppercase tracking-[0.22em] text-amber-400">
                {customCfg.bannerEyebrow}
              </p>
            )}
            <h1 className="font-serif text-3xl sm:text-5xl font-bold tracking-tight text-balance">
              {customCfg.bannerTitle || page.title}
            </h1>
            {(customCfg.bannerSubtitle || page.seoDescription) && (
              <p className="text-sm sm:text-base text-stone-300 max-w-2xl leading-relaxed">
                {customCfg.bannerSubtitle || page.seoDescription}
              </p>
            )}
          </div>
        </section>
      )}

      {customCfg?.accentNote && (
        <div className="bg-amber-50 dark:bg-amber-950/50 border-b border-amber-200 dark:border-amber-800/70 py-2.5 px-4 text-xs text-amber-950 dark:text-amber-200">
          <div className="max-w-7xl mx-auto flex items-center justify-center gap-2 text-center font-medium">
            <Sparkles className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
            <span>{customCfg.accentNote}</span>
          </div>
        </div>
      )}

      <div className={`${containerClass} py-10 sm:py-14`}>
        <DynamicPageRenderer sections={page.sections} navigate={navigate} properties={properties} />
      </div>
    </div>
  );
};

