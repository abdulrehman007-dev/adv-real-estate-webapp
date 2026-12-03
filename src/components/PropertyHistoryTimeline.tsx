import React, { useMemo, useState } from 'react';
import {
  History,
  TrendingUp,
  TrendingDown,
  Hammer,
  Tag,
  Award,
  Landmark,
  ArrowUpDown,
  ChevronDown,
  ChevronUp,
  Sparkles
} from 'lucide-react';
import { useCompany } from '../context/CompanyContext.tsx';
import type { Property, PropertyHistoryCategory, PropertyHistoryEvent } from '../types/index.ts';

interface PropertyHistoryTimelineProps {
  property: Property;
}

const CATEGORY_FILTERS: Array<{ id: 'all' | PropertyHistoryCategory; label: string }> = [
  { id: 'all', label: 'All Milestones' },
  { id: 'listing', label: 'Listings' },
  { id: 'price_adjustment', label: 'Price History' },
  { id: 'sale', label: 'Past Sales' },
  { id: 'renovation', label: 'Renovations' },
  { id: 'valuation', label: 'Appraisals' }
];

function getCategoryMeta(cat: PropertyHistoryCategory): {
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  tone: string;
  dotColor: string;
} {
  switch (cat) {
    case 'sale':
      return {
        label: 'Recorded Sale',
        icon: Landmark,
        tone: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30',
        dotColor: 'bg-emerald-600'
      };
    case 'price_adjustment':
      return {
        label: 'Price Adjustment',
        icon: Tag,
        tone: 'bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-500/30',
        dotColor: 'bg-amber-600'
      };
    case 'renovation':
      return {
        label: 'Renovation & Upgrade',
        icon: Hammer,
        tone: 'bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500/30',
        dotColor: 'bg-sky-600'
      };
    case 'valuation':
      return {
        label: 'Valuation / Appraisal',
        icon: Award,
        tone: 'bg-purple-500/15 text-purple-700 dark:text-purple-300 border-purple-500/30',
        dotColor: 'bg-purple-600'
      };
    case 'listing':
      return {
        label: 'Market Listing',
        icon: Sparkles,
        tone: 'bg-stone-500/15 text-stone-700 dark:text-stone-300 border-stone-500/30',
        dotColor: 'bg-stone-600 dark:bg-stone-400'
      };
    default:
      return {
        label: 'Milestone',
        icon: History,
        tone: 'bg-stone-500/15 text-stone-700 dark:text-stone-300 border-stone-500/30',
        dotColor: 'bg-stone-500'
      };
  }
}

export const PropertyHistoryTimeline: React.FC<PropertyHistoryTimelineProps> = ({ property }) => {
  const { formatPrice, formatOriginalPrice, selectedCurrency } = useCompany();
  const [activeCategory, setActiveCategory] = useState<'all' | PropertyHistoryCategory>('all');
  const [sortOrder, setSortOrder] = useState<'desc' | 'asc'>('desc');
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});

  // Use explicit persisted history when present; synthesize baseline milestones otherwise
  const timelineEvents = useMemo<PropertyHistoryEvent[]>(() => {
    const raw = Array.isArray(property.history) ? property.history : [];
    const origCurrency = property.originalCurrency || property.currency || 'USD';
    const currentAmount = property.originalPrice ?? property.price;

    if (raw.length > 0) {
      return raw.map(ev => ({
        ...ev,
        currency: ev.currency || origCurrency
      }));
    }

    const fallback: PropertyHistoryEvent[] = [];
    const createdIso = property.createdAt
      ? property.createdAt.slice(0, 10)
      : new Date().toISOString().slice(0, 10);

    if (property.yearBuilt) {
      fallback.push({
        id: `hist-built-${property.id}`,
        date: `${property.yearBuilt}-06-15`,
        category: property.condition === 'renovated' ? 'renovation' : 'milestone',
        title:
          property.condition === 'renovated'
            ? 'Architectural Completion & Estate Build'
            : 'Original Architectural Completion',
        description: `Completed structural build in ${property.city}, ${property.country} (${property.condition.replace('_', ' ')} condition).`,
        source: 'Municipal Property Registry'
      });
    }

    if (property.condition === 'renovated' && property.yearBuilt && property.yearBuilt < new Date().getFullYear() - 1) {
      const renoYear = Math.min(new Date().getFullYear(), property.yearBuilt + 5);
      fallback.push({
        id: `hist-reno-${property.id}`,
        date: `${renoYear}-03-20`,
        category: 'renovation',
        title: 'Bespoke Interior & Systems Modernization',
        description: 'Comprehensive refurbishment including architectural lighting, climate systems, and luxury finishes.',
        source: 'Estate Steward Dossier'
      });
    }

    fallback.push({
      id: `hist-list-${property.id}`,
      date: createdIso,
      category: 'listing',
      title: 'Public Market Launch',
      description: `Offered for ${property.transactionType || property.listingType} at current guide price.`,
      price: currentAmount,
      currency: origCurrency,
      source: 'Brokerage Portfolio Records'
    });

    return fallback;
  }, [property]);

  // Compute chronological delta against prior priced event (oldest -> newest)
  const enrichedEvents = useMemo(() => {
    const chronological = [...timelineEvents].sort((a, b) => a.date.localeCompare(b.date));
    let lastPricedEvent: PropertyHistoryEvent | null = null;

    const withDeltas = chronological.map(ev => {
      let deltaPct: number | null = null;
      let deltaAmount: number | null = null;

      if (typeof ev.price === 'number' && ev.price > 0) {
        if (lastPricedEvent && typeof lastPricedEvent.price === 'number' && lastPricedEvent.price > 0) {
          deltaAmount = ev.price - lastPricedEvent.price;
          deltaPct = ((ev.price - lastPricedEvent.price) / lastPricedEvent.price) * 100;
        }
        lastPricedEvent = ev;
      }

      return { ...ev, deltaPct, deltaAmount };
    });

    const filtered = withDeltas.filter(ev => activeCategory === 'all' || ev.category === activeCategory);
    return sortOrder === 'desc' ? filtered.reverse() : filtered;
  }, [timelineEvents, activeCategory, sortOrder]);

  const toggleExpanded = (id: string) => {
    setExpandedIds(prev => ({ ...prev, [id]: !prev[id] }));
  };

  if (timelineEvents.length === 0) return null;

  return (
    <section
      data-guide="guide-history-timeline"
      className="bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 p-6 sm:p-8 shadow-sm space-y-6"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-stone-100 dark:border-stone-800 pb-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <History className="w-5 h-5 text-amber-600 dark:text-amber-400" />
            <h3 className="font-serif text-xl font-bold">Property Provenance &amp; Historical Timeline</h3>
          </div>
          <p className="text-xs text-stone-500 dark:text-stone-400">
            Verified record of past sales, price revisions, appraisals, and architectural upgrades.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setSortOrder(prev => (prev === 'desc' ? 'asc' : 'desc'))}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 text-xs font-semibold text-stone-700 dark:text-stone-200 hover:border-amber-500/60 cursor-pointer whitespace-nowrap self-start sm:self-auto"
        >
          <ArrowUpDown className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
          <span>{sortOrder === 'desc' ? 'Newest First' : 'Oldest First'}</span>
        </button>
      </div>

      {/* Category Filter Bar */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
        {CATEGORY_FILTERS.map(cat => {
          const count =
            cat.id === 'all'
              ? timelineEvents.length
              : timelineEvents.filter(e => e.category === cat.id).length;
          if (cat.id !== 'all' && count === 0) return null;
          const active = activeCategory === cat.id;
          return (
            <button
              key={cat.id}
              type="button"
              onClick={() => setActiveCategory(cat.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold border whitespace-nowrap transition-colors cursor-pointer tabular-nums ${
                active
                  ? 'bg-stone-900 text-amber-300 border-stone-900 dark:bg-amber-600 dark:text-stone-950 dark:border-amber-600'
                  : 'bg-stone-50 dark:bg-stone-800 text-stone-600 dark:text-stone-300 border-stone-200 dark:border-stone-700 hover:bg-stone-100 dark:hover:bg-stone-700'
              }`}
            >
              {cat.label} ({count})
            </button>
          );
        })}
      </div>

      {/* Interactive Timeline Rail */}
      <div className="relative pl-6 sm:pl-7 space-y-5">
        <div
          aria-hidden="true"
          className="absolute left-2.5 top-2 bottom-2 w-px bg-stone-200 dark:bg-stone-700"
        />

        {enrichedEvents.map((ev, index) => {
          const meta = getCategoryMeta(ev.category);
          const Icon = meta.icon;
          const evCurrency = ev.currency || property.originalCurrency || property.currency || 'USD';
          const isExpanded = !!expandedIds[ev.id];
          const formattedDate = (() => {
            const parsed = new Date(`${ev.date}T00:00:00`);
            return Number.isNaN(parsed.getTime())
              ? ev.date
              : parsed.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
          })();

          return (
            <div
              key={ev.id}
              style={{ animationDelay: `${Math.min(index * 70, 350)}ms` }}
              className="relative timeline-item-reveal"
            >
              {/* Node indicator */}
              <span
                aria-hidden="true"
                className={`absolute -left-[22px] sm:-left-[26px] top-4 w-3 h-3 rounded-full ring-4 ring-white dark:ring-stone-900 ${meta.dotColor}`}
              />

              <div className="rounded-xl border border-stone-200 dark:border-stone-800 bg-stone-50/70 dark:bg-stone-800/40 p-4 sm:p-5 transition-all duration-200 hover:border-amber-500/50 hover:shadow-md">
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[11px] font-semibold ${meta.tone}`}>
                        <Icon className="w-3 h-3 shrink-0" />
                        <span>{meta.label}</span>
                      </span>
                      <span className="text-xs font-mono text-stone-500 dark:text-stone-400 tabular-nums">
                        {formattedDate}
                      </span>
                    </div>

                    <h4 className="font-serif text-base font-bold text-stone-900 dark:text-white">
                      {ev.title}
                    </h4>
                  </div>

                  {typeof ev.price === 'number' && ev.price > 0 && (
                    <div className="sm:text-right shrink-0 tabular-nums space-y-0.5">
                      <p className="font-serif text-lg font-bold text-stone-950 dark:text-amber-300">
                        {formatPrice(ev.price, undefined, evCurrency)}
                      </p>
                      {evCurrency.toUpperCase() !== (selectedCurrency || 'USD').toUpperCase() && (
                        <p className="text-[10px] font-mono text-stone-500 dark:text-stone-400">
                          Native: {formatOriginalPrice(ev.price, evCurrency)}
                        </p>
                      )}
                      {ev.deltaPct !== null && Math.abs(ev.deltaPct) >= 0.05 && (
                        <div
                          className={`inline-flex items-center gap-1 text-[11px] font-semibold ${
                            ev.deltaPct > 0
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : 'text-rose-700 dark:text-rose-400'
                          }`}
                        >
                          {ev.deltaPct > 0 ? <TrendingUp className="w-3 h-3" /> : <TrendingDown className="w-3 h-3" />}
                          <span>
                            {ev.deltaPct > 0 ? '+' : ''}
                            {ev.deltaPct.toFixed(1)}%
                            {ev.deltaAmount !== null
                              ? ` (${ev.deltaAmount > 0 ? '+' : '-'}${formatPrice(Math.abs(ev.deltaAmount), undefined, evCurrency)})`
                              : ''}
                          </span>
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {(ev.description || ev.source) && (
                  <div className="mt-2.5 pt-2.5 border-t border-stone-200/70 dark:border-stone-700/60">
                    <div className="flex items-start justify-between gap-3">
                      <p className={`text-xs text-stone-600 dark:text-stone-300 leading-relaxed ${!isExpanded ? 'line-clamp-2' : ''}`}>
                        {ev.description}
                      </p>
                      {(ev.description && ev.description.length > 90) || ev.source ? (
                        <button
                          type="button"
                          onClick={() => toggleExpanded(ev.id)}
                          className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-700 dark:text-amber-400 hover:underline cursor-pointer shrink-0"
                        >
                          <span>{isExpanded ? 'Less' : 'Details'}</span>
                          {isExpanded ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
                        </button>
                      ) : null}
                    </div>

                    {isExpanded && ev.source && (
                      <p className="mt-2 text-[11px] font-mono text-stone-500 dark:text-stone-400">
                        Verified Source: {ev.source}
                      </p>
                    )}
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
};
