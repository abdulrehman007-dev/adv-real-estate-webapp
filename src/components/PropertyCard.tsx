import React from 'react';
import { Bed, Bath, Car, Maximize2, MapPin, Eye, Shield, Heart, Scale } from 'lucide-react';
import type { Property } from '../types/index.ts';
import { useCompany } from '../context/CompanyContext.tsx';
import { useAuth } from '../context/AuthContext.tsx';
import { getCategoryLabel, getTransactionLabel } from '../lib/propertyConstants.ts';

interface PropertyCardProps {
  property: Property;
  onSelect: (property: Property) => void;
  isCompared?: boolean;
  onToggleCompare?: (property: Property) => void;
}

export const PropertyCard: React.FC<PropertyCardProps> = ({
  property,
  onSelect,
  isCompared,
  onToggleCompare
}) => {
  const { formatPrice, formatOriginalPrice, formatArea, selectedCurrency, propertyCategories, t } = useCompany();
  const { savedPropertyIds, toggleSavedProperty } = useAuth();

  const isSaved = savedPropertyIds.includes(property.id);
  const origCurrency = (property.originalCurrency || property.currency || 'USD').toUpperCase();
  const origAmount = property.originalPrice ?? property.price;
  const showOriginalTag = origCurrency !== selectedCurrency.toUpperCase();

  const mainImage =
    property.images.find(img => img.isMain)?.url ||
    property.images[0]?.url ||
    '';

  return (
    <article
      onClick={() => onSelect(property)}
      style={{
        backgroundColor: 'var(--theme-card)',
        borderColor: 'var(--theme-border)',
        borderRadius: 'var(--theme-radius)',
        boxShadow: 'var(--theme-shadow)',
        color: 'var(--theme-text)'
      }}
      className="group overflow-hidden border hover:border-amber-500/60 hover:shadow-2xl transition-all duration-300 flex flex-col cursor-pointer luxury-card"
    >
      {/* Media Image Container */}
      <div className="relative aspect-[16/10] overflow-hidden bg-stone-900">
        {mainImage ? (
          <img
            src={mainImage}
            alt={property.title}
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover object-center group-hover:scale-105 transition-transform duration-700 ease-out"
            loading="lazy"
          />
        ) : (
          <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-stone-800 to-stone-950 text-stone-400 text-xs font-medium px-4 text-center">
            {property.title}
          </div>
        )}

        <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/25 to-transparent" />

        {/* Top Action Controls (Save / Compare) */}
        <div className="absolute top-3 left-3 right-3 flex items-center justify-between gap-2">
          <div className="text-[11px] font-semibold tracking-wide text-amber-200 bg-stone-950/80 backdrop-blur-md px-2.5 py-1 rounded-md border border-white/10">
            {getTransactionLabel(property.transactionType, property.listingType)} · {getCategoryLabel(property.category, property.listingType, propertyCategories)}
          </div>

          <div className="flex items-center gap-1.5">
            {onToggleCompare && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onToggleCompare(property);
                }}
                className={`w-8 h-8 rounded-lg flex items-center justify-center backdrop-blur-md border transition-colors cursor-pointer ${
                  isCompared
                    ? 'bg-amber-500 text-stone-950 border-amber-400'
                    : 'bg-stone-950/70 text-stone-200 border-white/15 hover:bg-stone-900'
                }`}
                title={isCompared ? 'Remove from comparison' : 'Compare property'}
                aria-label="Compare property"
              >
                <Scale className="w-3.5 h-3.5" />
              </button>
            )}
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                toggleSavedProperty(property.id);
              }}
              className={`w-8 h-8 rounded-lg flex items-center justify-center backdrop-blur-md border transition-colors cursor-pointer ${
                isSaved
                  ? 'bg-amber-500 text-stone-950 border-amber-400'
                  : 'bg-stone-950/70 text-stone-200 border-white/15 hover:bg-stone-900'
              }`}
              title={isSaved ? 'Remove from saved properties' : 'Save property'}
              aria-label="Save property"
            >
              <Heart className={`w-3.5 h-3.5 ${isSaved ? 'fill-current' : ''}`} />
            </button>
          </div>
        </div>

        {/* Price Overlay */}
        <div className="absolute bottom-3 left-3.5 right-3.5 flex items-end justify-between text-white gap-2">
          <div>
            <p className="text-xl sm:text-2xl font-serif font-bold text-white tracking-tight tabular-nums">
              {formatPrice(origAmount, property.rentPeriod, origCurrency)}
            </p>
            {showOriginalTag && (
              <p className="text-[11px] text-stone-300 font-mono tabular-nums">
                Original: {formatOriginalPrice(origAmount, origCurrency, property.rentPeriod)}
              </p>
            )}
          </div>
          <span className="text-[11px] font-mono text-stone-300 bg-black/55 backdrop-blur-md px-2 py-0.5 rounded border border-white/10">
            {property.refNumber}
          </span>
        </div>
      </div>

      {/* Card Body */}
      <div className="p-5 sm:p-6 flex-1 flex flex-col justify-between space-y-4">
        <div className="space-y-2">
          <div className="flex items-center gap-1.5 text-xs text-stone-500 dark:text-stone-400">
            <MapPin className="w-3.5 h-3.5 text-amber-600 flex-shrink-0" />
            <span className="truncate font-medium">
              {property.hideExactAddress && !property.exactLocationDisclosed
                ? `${property.approximateLocation || property.city}, ${property.country}`
                : `${property.city}, ${property.country}`}
            </span>
            {property.featured && (
              <>
                <span aria-hidden="true">·</span>
                <span className="text-amber-700 dark:text-amber-400 font-semibold">{t('common.featured', 'Featured')}</span>
              </>
            )}
            {property.hideExactAddress && (
              <>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-0.5 text-stone-500 dark:text-stone-400">
                  <Shield className="w-3 h-3 text-amber-600" />
                  <span>{property.publicPinAvailable === false ? 'Locality Only' : 'Discreet'}</span>
                </span>
              </>
            )}
          </div>

          <h3 className="font-serif text-lg font-bold text-stone-900 dark:text-stone-100 group-hover:text-amber-700 dark:group-hover:text-amber-400 transition-colors line-clamp-1 leading-snug">
            {property.title}
          </h3>

          <p className="text-xs text-stone-600 dark:text-stone-400 line-clamp-2 leading-relaxed">
            {property.description}
          </p>
        </div>

        {/* Property Specs Bar */}
        <div className="pt-3.5 border-t border-stone-100 dark:border-stone-800 flex items-center justify-between text-xs text-stone-600 dark:text-stone-400 tabular-nums">
          <div className="flex items-center gap-3.5">
            {property.bedrooms > 0 && (
              <div className="flex items-center gap-1" title="Bedrooms">
                <Bed className="w-4 h-4 text-stone-400" />
                <span className="font-medium text-stone-800 dark:text-stone-200">{property.bedrooms}</span>
              </div>
            )}
            {property.bathrooms > 0 && (
              <div className="flex items-center gap-1" title="Bathrooms">
                <Bath className="w-4 h-4 text-stone-400" />
                <span className="font-medium text-stone-800 dark:text-stone-200">{property.bathrooms}</span>
              </div>
            )}
            {property.parkingSpaces > 0 && (
              <div className="flex items-center gap-1" title="Parking Spaces">
                <Car className="w-4 h-4 text-stone-400" />
                <span className="font-medium text-stone-800 dark:text-stone-200">{property.parkingSpaces}</span>
              </div>
            )}
            {property.propertySize > 0 && (
              <div className="flex items-center gap-1" title="Area">
                <Maximize2 className="w-4 h-4 text-stone-400" />
                <span className="font-medium text-stone-800 dark:text-stone-200">
                  {formatArea(property.propertySize, property.sizeUnit)}
                </span>
              </div>
            )}
          </div>

          <div className="flex items-center gap-1 text-[11px] text-stone-400">
            <Eye className="w-3.5 h-3.5" />
            <span>{property.viewsCount}</span>
          </div>
        </div>
      </div>
    </article>
  );
};
