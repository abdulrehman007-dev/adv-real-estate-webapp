import React, { useState, useEffect } from 'react';
import { Heart, Trash2, ExternalLink } from 'lucide-react';
import { api } from '../lib/api.ts';
import { useAuth } from '../context/AuthContext.tsx';
import { PropertyCard } from './PropertyCard.tsx';
import type { Property } from '../types/index.ts';

interface MyFavoritesSectionProps {
  navigate: (path: string) => void;
  compareIds?: string[];
  onToggleCompare?: (property: Property) => void;
  compact?: boolean;
}

export const MyFavoritesSection: React.FC<MyFavoritesSectionProps> = ({
  navigate,
  compareIds = [],
  onToggleCompare,
  compact = false
}) => {
  const { user, savedPropertyIds, toggleSavedProperty } = useAuth();
  const [favoriteProperties, setFavoriteProperties] = useState<Property[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    const loadFavorites = async () => {
      if (savedPropertyIds.length === 0) {
        setFavoriteProperties([]);
        setLoading(false);
        return;
      }

      setLoading(true);
      try {
        const [savedRes, pubRes] = await Promise.all([
          user ? api.getSavedProperties().catch(() => ({ savedIds: [], properties: [] })) : Promise.resolve({ savedIds: [], properties: [] }),
          api.getProperties({ limit: '100' }).catch(() => ({ properties: [] }))
        ]);

        if (cancelled) return;

        const map = new Map<string, Property>();
        for (const p of pubRes.properties || []) {
          if (savedPropertyIds.includes(p.id)) map.set(p.id, p);
        }
        for (const p of savedRes.properties || []) {
          if (savedPropertyIds.includes(p.id)) map.set(p.id, p);
        }

        const ordered = savedPropertyIds
          .map(id => map.get(id))
          .filter((p): p is Property => !!p);

        setFavoriteProperties(ordered);
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    loadFavorites();
    return () => {
      cancelled = true;
    };
  }, [user?.id, savedPropertyIds.join(',')]);

  return (
    <section aria-label="My Favorites" className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <Heart className="w-5 h-5 text-amber-600 dark:text-amber-400 fill-amber-500/20" />
            <h2 className="font-serif text-xl font-bold text-stone-900 dark:text-white">
              My Favorites ({favoriteProperties.length})
            </h2>
          </div>
          <p className="text-xs text-stone-500 dark:text-stone-400 mt-0.5">
            Bookmarked luxury residences persisted locally in your browser and linked to your profile.
          </p>
        </div>

        <button
          type="button"
          onClick={() => navigate('/properties')}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-stone-300 dark:border-stone-700 hover:border-amber-500 text-xs font-semibold text-stone-700 dark:text-stone-200 transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          <ExternalLink className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
          <span>Explore Portfolio</span>
        </button>
      </div>

      {loading ? (
        <div className={`grid grid-cols-1 ${compact ? 'md:grid-cols-2' : 'md:grid-cols-2 lg:grid-cols-3'} gap-6`}>
          {[1, 2, 3].map(i => (
            <div key={i} className="h-72 bg-stone-200 dark:bg-stone-800 rounded-2xl animate-pulse" />
          ))}
        </div>
      ) : favoriteProperties.length === 0 ? (
        <div className="bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 p-10 text-center space-y-3">
          <Heart className="w-10 h-10 text-stone-300 dark:text-stone-600 mx-auto" />
          <h3 className="font-serif text-lg font-bold text-stone-900 dark:text-white">No Favorite Properties Yet</h3>
          <p className="text-xs text-stone-500 dark:text-stone-400 max-w-md mx-auto">
            Tap the heart icon on any listing card or property dossier to bookmark residences here for instant access.
          </p>
          <button
            type="button"
            onClick={() => navigate('/properties')}
            className="bg-stone-900 dark:bg-amber-600 text-amber-300 dark:text-stone-950 px-5 py-2.5 rounded-lg text-xs font-bold uppercase tracking-wider cursor-pointer"
          >
            Browse Luxury Properties
          </button>
        </div>
      ) : (
        <div className={`grid grid-cols-1 ${compact ? 'md:grid-cols-2' : 'md:grid-cols-2 lg:grid-cols-3'} gap-6`}>
          {favoriteProperties.map(p => (
            <div key={p.id} className="space-y-2">
              <PropertyCard
                property={p}
                onSelect={(prop) => navigate(`/properties/${prop.slug || prop.id}`)}
                isCompared={onToggleCompare ? compareIds.includes(p.id) : undefined}
                onToggleCompare={onToggleCompare}
              />
              <div className="flex items-center justify-between px-1">
                <button
                  type="button"
                  onClick={() => navigate(`/properties/${p.slug || p.id}`)}
                  className="text-[11px] font-semibold text-amber-700 dark:text-amber-400 hover:underline cursor-pointer"
                >
                  Open Listing →
                </button>
                <button
                  type="button"
                  onClick={() => toggleSavedProperty(p.id)}
                  className="inline-flex items-center gap-1 text-[11px] text-stone-500 dark:text-stone-400 hover:text-red-600 dark:hover:text-red-400 cursor-pointer transition-colors"
                >
                  <Trash2 className="w-3 h-3" />
                  <span>Remove Favorite</span>
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
};
