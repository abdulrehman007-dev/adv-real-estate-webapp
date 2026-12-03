import React, { useState } from 'react';
import { ArrowRight, ChevronDown, CheckCircle2 } from 'lucide-react';
import type { PageSectionBlock, Property } from '../types/index.ts';
import { PropertyCard } from './PropertyCard.tsx';
import { TestimonialsGrid } from './TestimonialsGrid.tsx';

interface DynamicPageRendererProps {
  sections: PageSectionBlock[];
  navigate: (path: string) => void;
  properties?: Property[];
}

export const DynamicPageRenderer: React.FC<DynamicPageRendererProps> = ({
  sections,
  navigate,
  properties = []
}) => {
  const [openFaqId, setOpenFaqId] = useState<string | null>(null);
  const visibleSections = [...(sections || [])]
    .filter(s => s.settings?.visible !== false)
    .sort((a, b) => a.order - b.order);

  return (
    <div className="space-y-12">
      {visibleSections.map((sec) => {
        const alignClass =
          sec.settings?.alignment === 'center'
            ? 'text-center mx-auto'
            : sec.settings?.alignment === 'right'
            ? 'text-right ml-auto'
            : 'text-left';

        switch (sec.type) {
          case 'hero':
            return (
              <section
                key={sec.id}
                style={{
                  backgroundColor: sec.settings?.backgroundColor || undefined,
                  color: sec.settings?.textColor || undefined
                }}
                className="relative rounded-3xl overflow-hidden bg-stone-900 text-white border border-stone-800 shadow-2xl p-8 sm:p-14"
              >
                {sec.imageUrl && (
                  <>
                    <img
                      src={sec.imageUrl}
                      alt={sec.title}
                      referrerPolicy="no-referrer"
                      className="absolute inset-0 w-full h-full object-cover opacity-35"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-stone-950 via-stone-950/60 to-transparent" />
                  </>
                )}
                <div className={`relative z-10 max-w-3xl space-y-4 ${alignClass}`}>
                  {sec.subtitle && (
                    <p className="text-xs font-semibold uppercase tracking-[0.22em] text-amber-400">
                      {sec.subtitle}
                    </p>
                  )}
                  <h1 className="font-serif text-3xl sm:text-5xl font-bold leading-tight text-balance">
                    {sec.title}
                  </h1>
                  {sec.content && (
                    <p className="text-sm sm:text-base text-stone-200 leading-relaxed whitespace-pre-line">
                      {sec.content}
                    </p>
                  )}
                  {sec.buttonText && (
                    <div className="pt-2">
                      <button
                        type="button"
                        onClick={() => navigate(sec.buttonLink || '/properties')}
                        className="btn-luxury inline-flex items-center gap-2 bg-amber-600 hover:bg-amber-500 text-stone-950 px-6 py-3 rounded-xl text-xs font-bold uppercase tracking-wider cursor-pointer"
                      >
                        <span>{sec.buttonText}</span>
                        <ArrowRight className="w-4 h-4" />
                      </button>
                    </div>
                  )}
                </div>
              </section>
            );

          case 'rich_text':
            return (
              <section
                key={sec.id}
                className="bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 p-8 sm:p-10 shadow-sm space-y-4"
              >
                <div className={alignClass}>
                  {sec.subtitle && (
                    <p className="text-xs font-semibold uppercase tracking-widest text-amber-700 dark:text-amber-400 mb-1">
                      {sec.subtitle}
                    </p>
                  )}
                  <h2 className="font-serif text-2xl sm:text-3xl font-bold">{sec.title}</h2>
                </div>
                {sec.content && (
                  <div className="text-sm text-stone-700 dark:text-stone-300 leading-relaxed whitespace-pre-line max-w-4xl">
                    {sec.content}
                  </div>
                )}
              </section>
            );

          case 'feature_cards':
            return (
              <section key={sec.id} className="space-y-6">
                <div className={alignClass}>
                  {sec.subtitle && (
                    <p className="text-xs font-semibold uppercase tracking-widest text-amber-700 dark:text-amber-400">
                      {sec.subtitle}
                    </p>
                  )}
                  <h2 className="font-serif text-2xl sm:text-3xl font-bold">{sec.title}</h2>
                  {sec.content && <p className="text-sm text-stone-600 dark:text-stone-400 mt-2">{sec.content}</p>}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                  {(sec.items || []).map(item => (
                    <div
                      key={item.id}
                      className="bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 p-6 space-y-2 shadow-sm"
                    >
                      <CheckCircle2 className="w-5 h-5 text-amber-600" />
                      <h3 className="font-serif text-lg font-bold">{item.title}</h3>
                      <p className="text-xs text-stone-600 dark:text-stone-400 leading-relaxed">
                        {item.description}
                      </p>
                      {item.value && (
                        <p className="text-xs font-semibold text-amber-700 dark:text-amber-400 pt-1">
                          {item.value}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              </section>
            );

          case 'testimonials':
            return (
              <TestimonialsGrid
                key={sec.id}
                eyebrow={sec.subtitle || 'Client Advisory Accolades'}
                heading={sec.title || 'Trusted by Global Buyers & Principals'}
                subheading={sec.content}
                alignment={sec.settings?.alignment}
                customItems={sec.items && sec.items.length > 0 ? sec.items : undefined}
                variant="cms"
              />
            );

          case 'stats_band':
            return (
              <section
                key={sec.id}
                className="bg-stone-900 text-white rounded-3xl border border-stone-800 p-8 sm:p-10 space-y-6"
              >
                <div className="text-center space-y-1">
                  <h2 className="font-serif text-2xl font-bold">{sec.title}</h2>
                  {sec.subtitle && <p className="text-xs text-stone-400">{sec.subtitle}</p>}
                </div>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-6 text-center tabular-nums">
                  {(sec.items || []).map(stat => (
                    <div key={stat.id} className="space-y-1">
                      <p className="font-serif text-3xl font-bold text-amber-400">{stat.value || stat.title}</p>
                      <p className="text-xs font-semibold text-white">{stat.title}</p>
                      {stat.description && <p className="text-[11px] text-stone-400">{stat.description}</p>}
                    </div>
                  ))}
                </div>
              </section>
            );

          case 'property_grid': {
            const cat = sec.settings?.propertyCategoryFilter;
            const list = cat && cat !== 'all'
              ? properties.filter(p => p.category === cat || p.listingType === cat).slice(0, 6)
              : properties.slice(0, 6);
            return (
              <section key={sec.id} className="space-y-6">
                <div className="flex items-end justify-between gap-4">
                  <div>
                    <h2 className="font-serif text-2xl sm:text-3xl font-bold">{sec.title}</h2>
                    {sec.subtitle && <p className="text-xs text-stone-500 mt-1">{sec.subtitle}</p>}
                  </div>
                  <button
                    type="button"
                    onClick={() => navigate('/properties')}
                    className="text-xs font-semibold text-amber-700 dark:text-amber-400 hover:underline cursor-pointer"
                  >
                    View All Listings →
                  </button>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                  {list.map(p => (
                    <PropertyCard key={p.id} property={p} onSelect={(prop) => navigate(`/properties/${prop.slug || prop.id}`)} />
                  ))}
                </div>
              </section>
            );
          }

          case 'media_gallery':
            return (
              <section key={sec.id} className="space-y-4">
                <h2 className="font-serif text-2xl font-bold">{sec.title}</h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  {(sec.galleryImages || []).map((url, idx) => (
                    <div key={idx} className="aspect-[4/3] rounded-xl overflow-hidden border border-stone-200 dark:border-stone-800 bg-stone-900">
                      <img src={url} alt={`${sec.title} ${idx + 1}`} referrerPolicy="no-referrer" className="w-full h-full object-cover" />
                    </div>
                  ))}
                </div>
              </section>
            );

          case 'video_showcase':
            return (
              <section key={sec.id} className="bg-stone-900 text-white rounded-3xl p-8 space-y-4 border border-stone-800">
                <h2 className="font-serif text-2xl font-bold">{sec.title}</h2>
                {sec.content && <p className="text-xs text-stone-300">{sec.content}</p>}
                {sec.videoUrl && (
                  <div className="aspect-video rounded-xl overflow-hidden bg-black">
                    <video controls src={sec.videoUrl} className="w-full h-full object-cover" />
                  </div>
                )}
              </section>
            );

          case 'faq_accordion':
            return (
              <section key={sec.id} className="space-y-4">
                <h2 className="font-serif text-2xl font-bold">{sec.title}</h2>
                <div className="space-y-2.5">
                  {(sec.items || []).map(item => {
                    const isOpen = openFaqId === item.id;
                    return (
                      <div key={item.id} className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-xl overflow-hidden">
                        <button
                          type="button"
                          onClick={() => setOpenFaqId(isOpen ? null : item.id)}
                          className="w-full text-left px-5 py-4 flex items-center justify-between font-semibold text-sm cursor-pointer"
                        >
                          <span>{item.title}</span>
                          <ChevronDown className={`w-4 h-4 transition-transform ${isOpen ? 'rotate-180' : ''}`} />
                        </button>
                        {isOpen && (
                          <div className="px-5 pb-4 text-xs text-stone-600 dark:text-stone-400 leading-relaxed">
                            {item.description}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </section>
            );

          case 'cta_banner':
          case 'contact_block':
            return (
              <section key={sec.id} className="bg-stone-950 text-white rounded-3xl p-8 sm:p-12 border border-stone-800 text-center space-y-4">
                <h2 className="font-serif text-2xl sm:text-3xl font-bold">{sec.title}</h2>
                {sec.content && <p className="text-sm text-stone-300 max-w-2xl mx-auto">{sec.content}</p>}
                {sec.buttonText && (
                  <button
                    type="button"
                    onClick={() => navigate(sec.buttonLink || '/contact')}
                    className="btn-luxury inline-flex items-center gap-2 bg-amber-600 hover:bg-amber-500 text-stone-950 px-6 py-3 rounded-xl text-xs font-bold uppercase tracking-wider cursor-pointer"
                  >
                    <span>{sec.buttonText}</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                )}
              </section>
            );

          default:
            return null;
        }
      })}
    </div>
  );
};
