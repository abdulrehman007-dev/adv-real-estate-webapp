import React, { useEffect, useState } from 'react';
import { Award, Quote, Star, PenSquare } from 'lucide-react';
import { useCustomizer } from '../context/CustomizerContext.tsx';
import { useCompany } from '../context/CompanyContext.tsx';
import { useAuth } from '../context/AuthContext.tsx';
import { api } from '../lib/api.ts';
import type { TestimonialItem } from '../types/index.ts';

const FALLBACK_TESTIMONIALS: TestimonialItem[] = [
  {
    id: 'test-1',
    quote:
      'Seamless cross-border acquisition from initial private viewing to escrow settlement, with multi-currency clarity throughout.',
    author: 'Henrik Lindqvist',
    role: 'Managing Principal, Private Family Office',
    location: 'Zurich & London',
    rating: 5,
    active: true,
    status: 'approved',
    order: 1
  },
  {
    id: 'test-2',
    quote:
      'Their discreet private-treaty representation secured qualified institutional buyers within three weeks without public exposure.',
    author: 'Nadia Al-Mansoor',
    role: 'Director, Commercial Portfolio Holdings',
    location: 'Dubai & Singapore',
    rating: 5,
    active: true,
    status: 'approved',
    order: 2
  },
  {
    id: 'test-3',
    quote:
      'From structural due diligence to turnkey interior renovation, every contractor and advisor operated with complete precision.',
    author: 'Claire & Marcus Vance',
    role: 'Waterfront Residence Owners',
    location: 'Perth & Sydney',
    rating: 5,
    active: true,
    status: 'approved',
    order: 3
  }
];

export interface TestimonialsGridCustomItem {
  id: string;
  title: string;
  description: string;
  value?: string;
}

interface TestimonialsGridProps {
  testimonials?: TestimonialItem[];
  customItems?: TestimonialsGridCustomItem[];
  eyebrow?: string;
  heading?: string;
  subheading?: string;
  alignment?: 'left' | 'center' | 'right';
  variant?: 'homepage' | 'cms';
  navigate?: (path: string) => void;
  openLoginModal?: () => void;
}

export const TestimonialsGrid: React.FC<TestimonialsGridProps> = ({
  testimonials,
  customItems,
  eyebrow,
  heading,
  subheading,
  alignment = 'center',
  variant = 'homepage',
  navigate,
  openLoginModal
}) => {
  const { customizer } = useCustomizer();
  const { t } = useCompany();
  const { user } = useAuth();
  const [dbReviews, setDbReviews] = useState<TestimonialItem[] | null>(null);
  const [avgRating, setAvgRating] = useState<number>(5);

  useEffect(() => {
    if (customItems || testimonials !== undefined) return;
    let active = true;
    api
      .getPublicTestimonials()
      .then(res => {
        if (!active) return;
        setDbReviews(res.testimonials || []);
        if (res.stats?.averageRating) {
          setAvgRating(res.stats.averageRating);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [customItems, testimonials, customizer?.testimonials]);

  const resolvedEyebrow = eyebrow ?? t('home.testimonialsEyebrow', 'Verified Client Experiences');
  const resolvedHeading = heading ?? t('home.testimonialsHeading', 'Client Reviews');

  const resolvedTestimonials: TestimonialItem[] = React.useMemo(() => {
    if (customItems && customItems.length > 0) {
      return customItems.map((item, idx) => ({
        id: item.id,
        quote: item.description,
        author: item.title,
        role: item.value || '',
        location: '',
        rating: 5,
        active: true,
        order: idx
      }));
    }

    const sourceList =
      testimonials !== undefined
        ? testimonials
        : dbReviews !== null
          ? dbReviews
          : customizer?.testimonials !== undefined
            ? customizer.testimonials
            : variant === 'homepage'
              ? FALLBACK_TESTIMONIALS
              : [];

    const filtered = [...sourceList]
      .filter(
        item =>
          item.active !== false &&
          item.status !== 'pending' &&
          item.status !== 'rejected' &&
          Boolean(item.quote?.trim())
      )
      .sort((a, b) => (a.order ?? 0) - (b.order ?? 0));

    if (filtered.length === 0 && variant === 'homepage' && dbReviews === null && !customizer?.testimonials) {
      return FALLBACK_TESTIMONIALS;
    }
    return filtered;
  }, [customItems, testimonials, dbReviews, customizer?.testimonials, variant]);

  const handleShareExperience = () => {
    if (user && navigate) {
      navigate('/client?tab=reviews');
    } else if (openLoginModal) {
      openLoginModal();
    } else if (navigate) {
      navigate('/client?tab=reviews');
    }
  };

  if (resolvedTestimonials.length === 0 && variant === 'cms') {
    return null;
  }

  const gridColsClass =
    resolvedTestimonials.length === 1
      ? 'grid-cols-1 max-w-2xl mx-auto'
      : resolvedTestimonials.length === 2
        ? 'grid-cols-1 md:grid-cols-2 max-w-5xl mx-auto'
        : 'grid-cols-1 md:grid-cols-2 lg:grid-cols-3';

  const alignClass =
    alignment === 'left'
      ? 'text-left'
      : alignment === 'right'
        ? 'text-right ml-auto'
        : 'text-center mx-auto';

  const cardsContent = (
    <div className={`grid ${gridColsClass} gap-6`}>
      {resolvedTestimonials.map((item) => {
        const starCount = Math.max(1, Math.min(5, Math.round(item.rating ?? 5)));
        const attributionMeta = [item.transactionType, item.role, item.location, item.propertyTitle]
          .filter(Boolean)
          .join(' · ');

        return (
          <article
            key={item.id}
            className="bg-white dark:bg-stone-900 border border-stone-200/90 dark:border-stone-800 rounded-2xl p-6 sm:p-7 shadow-sm flex flex-col justify-between space-y-5 luxury-card"
          >
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-2">
                <Quote className="w-5 h-5 text-amber-600/80 shrink-0" aria-hidden="true" />
                <div
                  className="flex items-center gap-0.5"
                  aria-label={`Rated ${starCount} out of 5 stars`}
                >
                  {[1, 2, 3, 4, 5].map(star => (
                    <Star
                      key={star}
                      className={`w-3.5 h-3.5 ${
                        star <= starCount
                          ? 'fill-amber-500 text-amber-500'
                          : 'text-stone-300 dark:text-stone-700'
                      }`}
                    />
                  ))}
                </div>
              </div>

              <blockquote className="text-sm text-stone-700 dark:text-stone-300 leading-relaxed italic">
                &ldquo;{item.quote}&rdquo;
              </blockquote>
            </div>

            <footer className="pt-4 border-t border-stone-100 dark:border-stone-800 text-xs space-y-1">
              <p className="font-serif font-bold text-stone-900 dark:text-white">{item.author}</p>
              {attributionMeta && (
                <p className="text-stone-500 dark:text-stone-400 leading-snug">{attributionMeta}</p>
              )}
            </footer>
          </article>
        );
      })}
    </div>
  );

  if (variant === 'cms') {
    return (
      <section className="space-y-6 py-4">
        <div className={`max-w-2xl space-y-2 ${alignClass}`}>
          {resolvedEyebrow && (
            <p className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.22em] text-amber-700 dark:text-amber-400">
              <Award className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{resolvedEyebrow}</span>
            </p>
          )}
          <h2 className="font-serif text-2xl sm:text-3xl font-bold tracking-tight text-balance">
            {resolvedHeading}
          </h2>
          {subheading && (
            <p className="text-sm text-stone-600 dark:text-stone-400 leading-relaxed">{subheading}</p>
          )}
        </div>
        {cardsContent}
      </section>
    );
  }

  return (
    <section
      id="client-reviews"
      className="bg-stone-50 dark:bg-stone-950 py-20 border-t border-stone-200 dark:border-stone-800"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-12">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 animate-fade-in">
          <div className="max-w-2xl space-y-2">
            {resolvedEyebrow && (
              <p className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.22em] text-amber-700 dark:text-amber-400">
                <Award className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{resolvedEyebrow}</span>
              </p>
            )}
            <h2 className="font-serif text-3xl sm:text-4xl font-bold tracking-tight text-balance text-stone-900 dark:text-white">
              {resolvedHeading}
            </h2>
            {subheading && (
              <p className="text-sm text-stone-600 dark:text-stone-400">{subheading}</p>
            )}
            <div className="flex flex-wrap items-center gap-2 text-xs text-stone-600 dark:text-stone-400 pt-1 tabular-nums">
              <span className="inline-flex items-center gap-1 font-semibold text-stone-900 dark:text-white">
                <Star className="w-3.5 h-3.5 fill-amber-500 text-amber-500" />
                <span>{avgRating.toFixed(1)} / 5.0</span>
              </span>
              <span aria-hidden="true">·</span>
              <span>{resolvedTestimonials.length} Published Client Reviews</span>
            </div>
          </div>

          {(navigate || openLoginModal) && (
            <button
              type="button"
              onClick={handleShareExperience}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-stone-900 dark:bg-amber-600 hover:bg-stone-800 dark:hover:bg-amber-500 text-amber-300 dark:text-stone-950 font-bold text-xs uppercase tracking-wider transition-colors cursor-pointer whitespace-nowrap shrink-0 self-start md:self-auto"
            >
              <PenSquare className="w-3.5 h-3.5" />
              <span>{user ? 'Share Your Experience' : 'Sign In to Write a Review'}</span>
            </button>
          )}
        </div>

        {resolvedTestimonials.length > 0 ? (
          cardsContent
        ) : (
          <div className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-2xl p-10 text-center text-xs text-stone-500">
            No approved client reviews published yet.
          </div>
        )}
      </div>
    </section>
  );
};
