import React, { useState, useEffect } from 'react';
import { Sparkles } from 'lucide-react';
import { api } from '../lib/api.ts';
import { applySeoMetadata } from '../lib/seoMeta.ts';
import { DynamicPageRenderer } from './DynamicPageRenderer.tsx';
import type { DynamicPage, Property } from '../types/index.ts';

export interface PageChromeConfig {
  showHeader: boolean;
  showFooter: boolean;
}

interface SystemPageWrapperProps {
  slug: string;
  navigate: (path: string) => void;
  onChromeConfig?: (cfg: PageChromeConfig) => void;
  children: React.ReactNode | ((page: DynamicPage | null) => React.ReactNode);
}

export const SystemPageWrapper: React.FC<SystemPageWrapperProps> = ({
  slug,
  navigate,
  onChromeConfig,
  children
}) => {
  const [page, setPage] = useState<DynamicPage | null>(null);
  const [extraProps, setExtraProps] = useState<Property[]>([]);

  useEffect(() => {
    let active = true;
    api
      .getPublicPageBySlug(slug)
      .then((res) => {
        if (!active || !res?.page) return;
        const p = res.page;
        setPage(p);
        applySeoMetadata({
          title: p.seoTitle || p.title,
          description: p.seoDescription || '',
          keywords: p.seoKeywords || '',
          ogTitle: p.ogTitle || p.seoTitle || p.title,
          ogDescription: p.ogDescription || p.seoDescription || '',
          ogImage: p.ogImage || p.featuredImage || '',
          ogType: p.ogType || 'website',
          canonicalUrl: p.canonicalUrl || p.systemRoute || `/p/${p.slug}`
        });
        onChromeConfig?.({
          showHeader: p.showHeader !== false,
          showFooter: p.showFooter !== false
        });
        if (p.sections?.some(s => s.type === 'property_grid')) {
          api.getProperties({ limit: '6' })
            .then(pr => {
              if (active) setExtraProps(pr.properties || []);
            })
            .catch(() => {});
        }
      })
      .catch(() => {
        if (!active) return;
        setPage(null);
        onChromeConfig?.({ showHeader: true, showFooter: true });
      });

    return () => {
      active = false;
    };
  }, [slug]);

  const customCfg = page?.customConfig;
  const showDefaultContent = customCfg?.showDefaultContent !== false;
  const showCustomBanner = Boolean(customCfg?.showHero);
  const hasCmsSections = Boolean(page?.sections && page.sections.length > 0);
  const containerClass =
    page?.layout === 'full_width'
      ? 'w-full px-4 sm:px-8'
      : 'max-w-7xl mx-auto px-4 sm:px-6 lg:px-8';

  const renderedChildren = typeof children === 'function' ? children(page) : children;

  return (
    <div className="w-full">
      {showCustomBanner && page && (
        <section className="relative overflow-hidden bg-stone-900 dark:bg-stone-950 text-white border-b border-stone-800 py-14 sm:py-20">
          {page.featuredImage && (
            <>
              <img
                src={page.featuredImage}
                alt={customCfg?.bannerTitle || page.title}
                referrerPolicy="no-referrer"
                className="absolute inset-0 w-full h-full object-cover opacity-35"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-stone-950 via-stone-950/70 to-stone-950/40" />
            </>
          )}
          <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-3">
            {customCfg?.bannerEyebrow && (
              <p className="text-xs font-semibold uppercase tracking-[0.22em] text-amber-400">
                {customCfg.bannerEyebrow}
              </p>
            )}
            <h2 className="font-serif text-3xl sm:text-5xl font-bold tracking-tight text-balance">
              {customCfg?.bannerTitle || page.title}
            </h2>
            {(customCfg?.bannerSubtitle || page.seoDescription) && (
              <p className="text-sm sm:text-base text-stone-300 max-w-2xl leading-relaxed">
                {customCfg?.bannerSubtitle || page.seoDescription}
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

      {showDefaultContent && renderedChildren}

      {hasCmsSections && page && (
        <div className="bg-stone-50 dark:bg-stone-950 text-stone-900 dark:text-stone-100 py-10 sm:py-14 border-t border-stone-200/70 dark:border-stone-800/70">
          <div className={containerClass}>
            <DynamicPageRenderer sections={page.sections} navigate={navigate} properties={extraProps} />
          </div>
        </div>
      )}
    </div>
  );
};
