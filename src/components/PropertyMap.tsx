import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { MarkerClusterGroup } from 'leaflet.markercluster';
import 'leaflet.markercluster/dist/MarkerCluster.Default.css';
import {
  APIProvider,
  Map as GoogleMap,
  AdvancedMarker,
  ColorScheme,
  APILoadingStatus,
  useApiLoadingStatus,
  useMap,
  useMapsLibrary
} from '@vis.gl/react-google-maps';
import {
  ZoomIn,
  ZoomOut,
  Maximize2,
  ExternalLink,
  ShieldAlert,
  Navigation,
  Crosshair,
  LocateFixed,
  Bed,
  Bath,
  Car,
  MapPin,
  Calendar,
  Sparkles,
  X,
  Building2,
  Route as RouteIcon,
  Clock,
  Footprints,
  Loader2,
  AlertCircle,
  Lock
} from 'lucide-react';
import type { Property } from '../types/index.ts';
import { api } from '../lib/api.ts';
import { useCompany } from '../context/CompanyContext.tsx';
import { getCategoryLabel, getTransactionLabel } from '../lib/propertyConstants.ts';

declare const google: any;

interface PropertyMapProps {
  properties: Property[];
  onSelectProperty?: (property: Property) => void;
  onHighlightProperty?: (property: Property) => void;
  selectedPropertyId?: string;
  hoveredPropertyId?: string | null;
  height?: string;
  singlePropertyMode?: boolean;
  initialZoom?: number;
  pickerMode?: boolean;
  pickerCoordinates?: { lat: number; lng: number };
  onSelectCoordinates?: (coords: { lat: number; lng: number }) => void;
}

interface LatLng {
  lat: number;
  lng: number;
}

interface RouteMetrics {
  propertyId: string;
  distanceMeters: number;
  durationMillis: number | null;
  travelMode: 'DRIVING' | 'WALKING';
  routeKind: 'road' | 'direct_fallback';
  note?: string;
}

let cachedMapsKeyPromise: Promise<string> | null = null;
async function resolveGoogleMapsKey(): Promise<string> {
  const envKey = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY || '').trim();
  if (envKey && !/^https?:\/\//i.test(envKey)) {
    return envKey;
  }
  if (!cachedMapsKeyPromise) {
    cachedMapsKeyPromise = api
      .getMapsConfig()
      .then((res) => {
        const key = (res?.apiKey || '').trim();
        return key && !/^https?:\/\//i.test(key) ? key : '';
      })
      .catch(() => '');
  }
  return cachedMapsKeyPromise;
}

function escapeHtml(text: string): string {
  return String(text || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

const WORLD_FALLBACK_CENTER: LatLng = { lat: 25.2048, lng: 55.2708 };

function hasValidCoords(coords?: { lat?: number; lng?: number } | null): coords is LatLng {
  if (!coords) return false;
  const lat = Number(coords.lat);
  const lng = Number(coords.lng);
  return (
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    Math.abs(lat) <= 90 &&
    Math.abs(lng) <= 180 &&
    !(lat === 0 && lng === 0)
  );
}

function hasPlottablePin(p?: Property | null): p is Property & { coordinates: LatLng } {
  return Boolean(p && p.publicPinAvailable !== false && hasValidCoords(p.coordinates));
}

function haversineMeters(a: LatLng, b: LatLng): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371000;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const sin1 = Math.sin(dLat / 2);
  const sin2 = Math.sin(dLng / 2);
  const h = sin1 * sin1 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * sin2 * sin2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

function formatDistanceLabel(meters: number): string {
  if (!Number.isFinite(meters) || meters <= 0) return '0 m';
  const km = meters / 1000;
  const miles = meters / 1609.344;
  if (meters < 1000) {
    return `${Math.round(meters)} m (${miles.toFixed(2)} mi)`;
  }
  if (km >= 100) {
    return `${Math.round(km).toLocaleString()} km (${Math.round(miles).toLocaleString()} mi)`;
  }
  return `${km.toFixed(1)} km (${miles.toFixed(1)} mi)`;
}

function formatDurationLabel(millis: number | null): string {
  if (!millis || !Number.isFinite(millis) || millis <= 0) return 'Direct distance';
  const totalMinutes = Math.max(1, Math.round(millis / 60000));
  if (totalMinutes < 60) return `${totalMinutes} min`;
  const hours = Math.floor(totalMinutes / 60);
  const mins = totalMinutes % 60;
  if (hours >= 24) {
    const days = Math.floor(hours / 24);
    const remHours = hours % 24;
    return remHours > 0 ? `${days}d ${remHours}h` : `${days}d`;
  }
  return mins > 0 ? `${hours}h ${mins}m` : `${hours}h`;
}

function getPinPalette(type: string, isHighlighted: boolean) {
  let bg = '#1c1917';
  let border = '#d4af37';
  let text = '#f5eedc';

  switch (type) {
    case 'sale':
    case 'residential':
    case 'luxury':
    case 'house_villa':
      bg = isHighlighted ? '#b45309' : '#d97706';
      border = '#fde68a';
      text = '#0c0a09';
      break;
    case 'rent':
    case 'rental':
    case 'apartment':
      bg = isHighlighted ? '#0369a1' : '#0284c7';
      border = '#bae6fd';
      text = '#ffffff';
      break;
    case 'land':
    case 'land_plot':
      bg = isHighlighted ? '#047857' : '#059669';
      border = '#a7f3d0';
      text = '#ffffff';
      break;
    case 'commercial':
    case 'office_retail':
    case 'industrial':
      bg = isHighlighted ? '#7e22ce' : '#9333ea';
      border = '#e9d5ff';
      text = '#ffffff';
      break;
    default:
      bg = isHighlighted ? '#44403c' : '#292524';
      border = '#d6d3d1';
      text = '#ffffff';
  }

  return { bg, border, text };
}

function isQuotaError(err: unknown): boolean {
  const msg = String((err as any)?.message || (err as any)?.code || err || '').toLowerCase();
  return (
    msg.includes('429') ||
    msg.includes('resource_exhausted') ||
    msg.includes('over_query_limit') ||
    msg.includes('overquotamaperror') ||
    msg.includes('quota')
  );
}

/* ------------------------------------------------------------------
   Google Maps Internal Controller: Routes API + Bounds + OverlayView
------------------------------------------------------------------- */
interface GmpMapControllerProps {
  properties: Property[];
  activePin: Property | null;
  selectedPropertyId?: string;
  hoveredPropertyId?: string | null;
  singlePropertyMode: boolean;
  pickerMode?: boolean;
  pickerCoordinates?: LatLng;
  initialZoom?: number;
  userLocation: LatLng | null;
  directionsTarget: Property | null;
  travelMode: 'DRIVING' | 'WALKING';
  resetNonce: number;
  zoomDeltaRequest: { seq: number; delta: number };
  mapContainerEl: HTMLDivElement | null;
  onRouteLoadingChange: (loading: boolean) => void;
  onRouteComputed: (metrics: RouteMetrics | null) => void;
  onSyncHoverPointFromProjection: (pt: { x: number; y: number } | null) => void;
}

const GmpStatusMonitor: React.FC<{ onMapsFailure: () => void }> = ({ onMapsFailure }) => {
  const status = useApiLoadingStatus();

  useEffect(() => {
    if (status === APILoadingStatus.AUTH_FAILURE) {
      window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
      onMapsFailure();
    } else if (status === APILoadingStatus.FAILED) {
      onMapsFailure();
    }
  }, [status, onMapsFailure]);

  return null;
};

const GmpMapController: React.FC<GmpMapControllerProps> = ({
  properties,
  activePin,
  selectedPropertyId,
  hoveredPropertyId,
  singlePropertyMode,
  pickerMode = false,
  pickerCoordinates,
  initialZoom,
  userLocation,
  directionsTarget,
  travelMode,
  resetNonce,
  zoomDeltaRequest,
  mapContainerEl,
  onRouteLoadingChange,
  onRouteComputed,
  onSyncHoverPointFromProjection
}) => {
  const map = useMap();
  const routesLib = useMapsLibrary('routes');
  const polylinesRef = useRef<any[]>([]);
  const privacyCirclesRef = useRef<any[]>([]);
  const overlayRef = useRef<any>(null);
  const prevZoomSeqRef = useRef(0);
  const prevSelectedIdRef = useRef<string | undefined>(selectedPropertyId);
  const hasFittedInitialRef = useRef(false);

  // Persistent OverlayView for accurate LatLng -> viewport pixel projection
  useEffect(() => {
    if (!map || typeof google === 'undefined' || !google.maps?.OverlayView) return;
    const overlay = new google.maps.OverlayView();
    overlay.onAdd = () => {};
    overlay.draw = () => {};
    overlay.onRemove = () => {};
    overlay.setMap(map);
    overlayRef.current = overlay;

    return () => {
      overlay.setMap(null);
      overlayRef.current = null;
    };
  }, [map]);

  // Project hoveredPropertyId (from sidebar list) onto map viewport coordinates
  useEffect(() => {
    if (!hoveredPropertyId || !overlayRef.current || !mapContainerEl) {
      return;
    }
    const prop = properties.find((p) => p.id === hoveredPropertyId);
    if (!hasPlottablePin(prop)) return;
    const proj = overlayRef.current.getProjection();
    const rect = mapContainerEl.getBoundingClientRect();
    if (!proj || rect.width === 0 || rect.height === 0) {
      onSyncHoverPointFromProjection({ x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 });
      return;
    }
    const coords = prop.coordinates;
    const px = proj.fromLatLngToContainerPixel(new google.maps.LatLng(coords.lat, coords.lng));
    if (px) {
      onSyncHoverPointFromProjection({
        x: Math.max(rect.left + 20, Math.min(rect.right - 20, rect.left + px.x)),
        y: Math.max(rect.top + 20, Math.min(rect.bottom - 20, rect.top + px.y))
      });
    }
  }, [hoveredPropertyId, properties, mapContainerEl, onSyncHoverPointFromProjection]);

  // Pan to updated picker coordinates when editing lat/lng inputs
  useEffect(() => {
    if (!map || !pickerMode || !hasValidCoords(pickerCoordinates)) return;
    map.panTo(pickerCoordinates);
  }, [map, pickerMode, pickerCoordinates?.lat, pickerCoordinates?.lng]);

  // Fit bounds on initial portfolio load or explicit reset
  useEffect(() => {
    if (!map || properties.length === 0) return;
    if (hasFittedInitialRef.current && resetNonce === 0) return;

    const plottable = properties.filter(hasPlottablePin);
    if (plottable.length === 0) return;

    if (plottable.length === 1) {
      const p = plottable[0];
      map.panTo(p.coordinates);
      map.setZoom(initialZoom || (p.hideExactAddress ? 12 : 14));
      hasFittedInitialRef.current = true;
      return;
    }

    const bounds = new google.maps.LatLngBounds();
    plottable.forEach((p) => bounds.extend(p.coordinates));
    map.fitBounds(bounds, { top: 60, right: 55, bottom: 70, left: 55 });
    hasFittedInitialRef.current = true;
  }, [map, properties, initialZoom, resetNonce]);

  // Render confidential enclave radius circles for discreet listings
  useEffect(() => {
    privacyCirclesRef.current.forEach((c) => c.setMap(null));
    privacyCirclesRef.current = [];
    if (!map) return;

    properties.forEach((p) => {
      if (!p.hideExactAddress || !hasPlottablePin(p)) return;
      const circle = new google.maps.Circle({
        map,
        center: p.coordinates,
        radius: p.locationPrivacyRadiusMeters || 1200,
        strokeColor: '#d97706',
        strokeOpacity: 0.75,
        strokeWeight: 1.5,
        fillColor: '#d97706',
        fillOpacity: 0.12,
        clickable: false
      });
      privacyCirclesRef.current.push(circle);
    });

    return () => {
      privacyCirclesRef.current.forEach((c) => c.setMap(null));
      privacyCirclesRef.current = [];
    };
  }, [map, properties]);

  // Smooth zoom controls
  useEffect(() => {
    if (!map || zoomDeltaRequest.seq === prevZoomSeqRef.current) return;
    prevZoomSeqRef.current = zoomDeltaRequest.seq;
    const curr = map.getZoom() ?? 10;
    map.setZoom(Math.max(2, Math.min(20, curr + zoomDeltaRequest.delta)));
  }, [map, zoomDeltaRequest]);

  // Pan to externally selected property (only when no active directions route is taking bounds priority)
  useEffect(() => {
    if (!map || !selectedPropertyId) return;
    if (prevSelectedIdRef.current === selectedPropertyId) return;
    prevSelectedIdRef.current = selectedPropertyId;

    const target = properties.find((p) => p.id === selectedPropertyId);
    if (!hasPlottablePin(target) || directionsTarget?.id === target.id) return;
    map.panTo(target.coordinates);
    if ((map.getZoom() ?? 0) < 12) {
      map.setZoom(singlePropertyMode ? initialZoom || 14 : 12);
    }
  }, [map, selectedPropertyId, properties, directionsTarget?.id, singlePropertyMode, initialZoom]);

  // Compute & Render Directions via Modern Google Maps Routes API (Route.computeRoutes)
  useEffect(() => {
    const clearPolylines = () => {
      polylinesRef.current.forEach((pl) => pl.setMap(null));
      polylinesRef.current = [];
    };

    if (!map || !directionsTarget || !userLocation || !hasPlottablePin(directionsTarget)) {
      clearPolylines();
      onRouteLoadingChange(false);
      if (!directionsTarget || !hasPlottablePin(directionsTarget)) onRouteComputed(null);
      return;
    }

    const destCoords = directionsTarget.coordinates;
    const directMeters = haversineMeters(userLocation, destCoords);

    if (!routesLib) {
      return;
    }

    let cancelled = false;
    clearPolylines();
    onRouteLoadingChange(true);

    const drawDirectFallback = (note: string) => {
      const geodesic = new google.maps.Polyline({
        path: [userLocation, destCoords],
        geodesic: true,
        strokeColor: '#f59e0b',
        strokeOpacity: 0,
        icons: [
          {
            icon: {
              path: 'M 0,-1 0,1',
              strokeOpacity: 0.9,
              strokeColor: '#f59e0b',
              scale: 3
            },
            offset: '0',
            repeat: '16px'
          }
        ],
        map
      });
      polylinesRef.current.push(geodesic);
      const b = new google.maps.LatLngBounds();
      b.extend(userLocation);
      b.extend(destCoords);
      map.fitBounds(b, { top: 64, right: 56, bottom: 140, left: 56 });
      onRouteComputed({
        propertyId: directionsTarget.id,
        distanceMeters: directMeters,
        durationMillis: null,
        travelMode,
        routeKind: 'direct_fallback',
        note
      });
    };

    const runComputeRoutes = async () => {
      try {
        const RouteClass = (routesLib as any).Route;
        if (!RouteClass || typeof RouteClass.computeRoutes !== 'function') {
          if (!cancelled) {
            drawDirectFallback('Showing direct geodesic distance from your location.');
          }
          return;
        }

        const result = await RouteClass.computeRoutes({
          origin: userLocation,
          destination: destCoords,
          travelMode,
          fields: ['path', 'distanceMeters', 'durationMillis', 'viewport', 'legs']
        });

        if (cancelled) return;

        const primaryRoute = result?.routes?.[0];
        if (!primaryRoute) {
          drawDirectFallback('No continuous road route found from your location — showing direct distance.');
          return;
        }

        const created: any[] =
          typeof primaryRoute.createPolylines === 'function'
            ? primaryRoute.createPolylines()
            : [];

        if (created.length > 0) {
          created.forEach((pl: any) => {
            pl.setOptions({
              strokeColor: '#f59e0b',
              strokeOpacity: 0.95,
              strokeWeight: 5
            });
            pl.setMap(map);
            polylinesRef.current.push(pl);
          });
        } else if (Array.isArray(primaryRoute.path) && primaryRoute.path.length > 0) {
          const fallbackPl = new google.maps.Polyline({
            path: primaryRoute.path,
            strokeColor: '#f59e0b',
            strokeOpacity: 0.95,
            strokeWeight: 5,
            map
          });
          polylinesRef.current.push(fallbackPl);
        }

        if (primaryRoute.viewport) {
          map.fitBounds(primaryRoute.viewport, { top: 64, right: 56, bottom: 145, left: 56 });
        } else {
          const b = new google.maps.LatLngBounds();
          b.extend(userLocation);
          b.extend(destCoords);
          map.fitBounds(b, { top: 64, right: 56, bottom: 145, left: 56 });
        }

        const distanceMeters = Number(primaryRoute.distanceMeters) || directMeters;
        const rawDuration = primaryRoute.durationMillis;
        const durationMillis =
          typeof rawDuration === 'number' && Number.isFinite(rawDuration)
            ? rawDuration
            : typeof rawDuration === 'string' && rawDuration.trim()
            ? Number(rawDuration.replace(/[^\d.]/g, ''))
            : null;

        onRouteComputed({
          propertyId: directionsTarget.id,
          distanceMeters,
          durationMillis: durationMillis && Number.isFinite(durationMillis) ? durationMillis : null,
          travelMode,
          routeKind: 'road'
        });
      } catch (err) {
        if (cancelled) return;
        if (isQuotaError(err)) {
          window.dispatchEvent(
            new CustomEvent('gmp-quota-exceeded', {
              detail: { message: (err as any)?.message || 'Routes quota reached' }
            })
          );
          drawDirectFallback('Routes quota reached — showing direct distance.');
        } else {
          drawDirectFallback('Cross-region / oceanic destination — showing direct distance.');
        }
      } finally {
        if (!cancelled) onRouteLoadingChange(false);
      }
    };

    runComputeRoutes();

    return () => {
      cancelled = true;
      clearPolylines();
    };
  }, [map, routesLib, directionsTarget?.id, userLocation?.lat, userLocation?.lng, travelMode]);

  return null;
};

/* ------------------------------------------------------------------
   Main PropertyMap Component
------------------------------------------------------------------- */
export const PropertyMap: React.FC<PropertyMapProps> = ({
  properties,
  onSelectProperty,
  onHighlightProperty,
  selectedPropertyId,
  hoveredPropertyId,
  height = '620px',
  singlePropertyMode = false,
  initialZoom,
  pickerMode = false,
  pickerCoordinates,
  onSelectCoordinates
}) => {
  const { settings, formatPrice, formatOriginalPrice, formatArea, selectedCurrency, selectedLanguage, propertyCategories } = useCompany();
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapViewportRef = useRef<HTMLDivElement>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const clusterGroupRef = useRef<(L.LayerGroup & { clearLayers(): void; addLayers(layers: L.Layer[]): void }) | null>(null);
  const markersRef = useRef<L.Marker[]>([]);
  const markersByIdRef = useRef<Map<string, { marker: L.Marker; property: Property }>>(new Map());
  const circlesRef = useRef<L.Circle[]>([]);
  const tileLayerRef = useRef<L.TileLayer | null>(null);
  const leafletRouteLineRef = useRef<L.Polyline | null>(null);
  const leafletUserMarkerRef = useRef<L.Marker | null>(null);
  const prevSelectedIdRef = useRef<string | undefined>(selectedPropertyId);
  const hoverCloseTimerRef = useRef<number | null>(null);

  const [googleApiKey, setGoogleApiKey] = useState<string>(() => {
    const k = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY || '').trim();
    return k && !/^https?:\/\//i.test(k) ? k : '';
  });
  const [mapsKeyChecked, setMapsKeyChecked] = useState<boolean>(() => {
    const k = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY || '').trim();
    return Boolean(k && !/^https?:\/\//i.test(k));
  });
  const [gmpFailed, setGmpFailed] = useState<boolean>(false);

  const plottableProperties = useMemo(() => properties.filter(hasPlottablePin), [properties]);

  const [mapTheme, setMapTheme] = useState<'dark' | 'voyager' | 'satellite'>('dark');
  const [activePin, setActivePin] = useState<Property | null>(
    properties.find((p) => p.id === selectedPropertyId) || properties.find(hasPlottablePin) || properties[0] || null
  );
  const [hoverPopupProp, setHoverPopupProp] = useState<Property | null>(null);
  const [hoverViewportPoint, setHoverViewportPoint] = useState<{ x: number; y: number } | null>(null);

  // Geolocation & Live Directions state
  const [locating, setLocating] = useState(false);
  const [userLocation, setUserLocation] = useState<LatLng | null>(null);
  const [geoError, setGeoError] = useState<string | null>(null);
  const [directionsTarget, setDirectionsTarget] = useState<Property | null>(null);
  const [travelMode, setTravelMode] = useState<'DRIVING' | 'WALKING'>('DRIVING');
  const [routeLoading, setRouteLoading] = useState(false);
  const [routeMetrics, setRouteMetrics] = useState<RouteMetrics | null>(null);
  const [resetNonce, setResetNonce] = useState(0);
  const [zoomDeltaRequest, setZoomDeltaRequest] = useState<{ seq: number; delta: number }>({ seq: 0, delta: 0 });

  useEffect(() => {
    let active = true;
    resolveGoogleMapsKey().then((key) => {
      if (!active) return;
      if (key) setGoogleApiKey(key);
      setMapsKeyChecked(true);
    });
    return () => {
      active = false;
    };
  }, []);

  const handleMapsFailure = useCallback(() => {
    setGmpFailed(true);
  }, []);

  const useGoogleMaps = Boolean(googleApiKey) && !gmpFailed;

  const cartoApiKey = settings?.cartoApiKey || '';
  const TILE_CONFIGS = {
    dark: {
      url: cartoApiKey
        ? `https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}.png?key=${cartoApiKey}`
        : 'https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}.png',
      attribution: '&copy; OpenStreetMap contributors &copy; CARTO',
      subdomains: 'abcd',
      maxZoom: 19
    },
    voyager: {
      url: cartoApiKey
        ? `https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}.png?key=${cartoApiKey}`
        : 'https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}.png',
      attribution: '&copy; OpenStreetMap contributors &copy; CARTO',
      subdomains: 'abcd',
      maxZoom: 19
    },
    satellite: {
      url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
      attribution: '&copy; OpenStreetMap contributors',
      subdomains: 'abc',
      maxZoom: 19
    }
  };

  const getPinStyle = (type: string, isHighlighted: boolean) => {
    const { bg, border, text } = getPinPalette(type, isHighlighted);
    const ring = isHighlighted
      ? 'box-shadow: 0 0 0 4px rgba(217, 119, 6, 0.45), 0 12px 24px rgba(0,0,0,0.65); transform: scale(1.06); font-weight: 800;'
      : 'box-shadow: 0 4px 14px rgba(0,0,0,0.45);';

    return `background-color: ${bg}; border-color: ${border}; color: ${text}; ${ring}`;
  };

  const buildPinHtml = (p: Property, isHighlighted: boolean) => {
    const origCurrency = p.originalCurrency || p.currency || 'USD';
    const formattedPrice = formatPrice(p.originalPrice ?? p.price, p.rentPeriod, origCurrency);
    const shortTitle = p.title.length > 18 ? `${p.title.slice(0, 17)}…` : p.title;
    const confidentialBadge = p.hideExactAddress
      ? `<span title="Confidential enclave location" style="display:inline-flex;align-items:center;opacity:0.9;">&#128274;</span>`
      : '';
    return `
      <div data-pin-badge="true" style="
        display: inline-flex;
        align-items: center;
        gap: 6px;
        padding: 4px 10px;
        border-radius: 9999px;
        font-family: ui-sans-serif, system-ui, -apple-system, sans-serif;
        font-size: 11px;
        font-weight: 700;
        white-space: nowrap;
        border: 2px solid;
        cursor: pointer;
        transition: transform 0.16s cubic-bezier(0.16, 1, 0.3, 1), box-shadow 0.16s ease;
        user-select: none;
        ${getPinStyle(p.category || p.listingType, isHighlighted)}
      ">
        ${confidentialBadge}
        <span style="font-family: ui-monospace, SFMono-Regular, Menlo, monospace;">${escapeHtml(formattedPrice)}</span>
        <span style="opacity: 0.65; font-weight: 400;">·</span>
        <span style="font-weight: 600; max-width: 120px; overflow: hidden; text-overflow: ellipsis;">${escapeHtml(shortTitle)}</span>
      </div>
    `;
  };

  const clearHoverCloseTimer = () => {
    if (hoverCloseTimerRef.current !== null) {
      window.clearTimeout(hoverCloseTimerRef.current);
      hoverCloseTimerRef.current = null;
    }
  };

  const scheduleHoverClose = () => {
    clearHoverCloseTimer();
    hoverCloseTimerRef.current = window.setTimeout(() => {
      setHoverPopupProp(null);
      setHoverViewportPoint(null);
    }, 220);
  };

  const computeViewportCoordsFor = useCallback(
    (p: Property): { x: number; y: number } | null => {
      const containerEl = mapContainerRef.current;
      if (!containerEl) return null;
      const rect = containerEl.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return null;

      if (!useGoogleMaps && mapInstanceRef.current && hasPlottablePin(p)) {
        const pt = mapInstanceRef.current.latLngToContainerPoint([p.coordinates.lat, p.coordinates.lng]);
        return {
          x: Math.max(rect.left + 20, Math.min(rect.right - 20, rect.left + pt.x)),
          y: Math.max(rect.top + 20, Math.min(rect.bottom - 20, rect.top + pt.y))
        };
      }
      return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
    },
    [useGoogleMaps]
  );

  const openHoverDetailsFor = useCallback(
    (p: Property, anchorEl?: HTMLElement | null) => {
      clearHoverCloseTimer();
      setHoverPopupProp(p);
      if (anchorEl) {
        const r = anchorEl.getBoundingClientRect();
        if (r.width > 0 && r.height > 0) {
          setHoverViewportPoint({ x: r.left + r.width / 2, y: r.top + r.height / 2 });
          return;
        }
      }
      setHoverViewportPoint(computeViewportCoordsFor(p));
    },
    [computeViewportCoordsFor]
  );

  const handleClearDirections = useCallback(() => {
    setDirectionsTarget(null);
    setRouteMetrics(null);
    setGeoError(null);
    if (leafletRouteLineRef.current) {
      leafletRouteLineRef.current.remove();
      leafletRouteLineRef.current = null;
    }
  }, []);

  // Request user geolocation & trigger Directions + Distance to target property
  const requestDirectionsTo = useCallback(
    (target: Property) => {
      setActivePin(target);
      if (!hasPlottablePin(target)) {
        handleClearDirections();
        return;
      }
      setDirectionsTarget(target);
      setGeoError(null);

      if (userLocation) {
        return;
      }

      if (typeof navigator === 'undefined' || !navigator.geolocation) {
        setGeoError('Browser geolocation is unavailable on this device.');
        return;
      }

      setLocating(true);
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          setLocating(false);
          setGeoError(null);
          setUserLocation({
            lat: Number(pos.coords.latitude.toFixed(6)),
            lng: Number(pos.coords.longitude.toFixed(6))
          });
        },
        (err) => {
          setLocating(false);
          if (err.code === err.PERMISSION_DENIED) {
            setGeoError('Location permission denied. Allow location access to plot directions from your position.');
          } else {
            setGeoError('Unable to determine your current GPS position.');
          }
        },
        { enableHighAccuracy: true, timeout: 8000, maximumAge: 60000 }
      );
    },
    [userLocation, handleClearDirections]
  );

  // Reposition fixed portal tooltip smoothly on page scroll / resize
  useEffect(() => {
    if (!hoverPopupProp) return;
    const syncPosition = () => {
      const containerEl = mapContainerRef.current;
      if (containerEl) {
        const rect = containerEl.getBoundingClientRect();
        if (rect.bottom < 80 || rect.top > window.innerHeight - 40) {
          setHoverPopupProp(null);
          setHoverViewportPoint(null);
          return;
        }
      }
      if (!useGoogleMaps) {
        setHoverViewportPoint(computeViewportCoordsFor(hoverPopupProp));
      }
    };
    window.addEventListener('scroll', syncPosition, { passive: true });
    window.addEventListener('resize', syncPosition, { passive: true });
    return () => {
      window.removeEventListener('scroll', syncPosition);
      window.removeEventListener('resize', syncPosition);
    };
  }, [hoverPopupProp, computeViewportCoordsFor, useGoogleMaps]);

  // Keep external hoveredPropertyId synced cleanly with map hover tooltip
  useEffect(() => {
    if (!hoveredPropertyId) {
      scheduleHoverClose();
      return;
    }
    const found = properties.find((p) => p.id === hoveredPropertyId);
    if (found) {
      openHoverDetailsFor(found);
    }
  }, [hoveredPropertyId, properties, openHoverDetailsFor]);

  // Keep activePin synced if properties filter removes current activePin
  useEffect(() => {
    if (properties.length === 0) {
      setActivePin(null);
      return;
    }
    const targetFromProp = selectedPropertyId ? properties.find((p) => p.id === selectedPropertyId) : undefined;
    if (targetFromProp) {
      setActivePin(targetFromProp);
      if (directionsTarget && directionsTarget.id !== targetFromProp.id && userLocation) {
        if (hasPlottablePin(targetFromProp)) {
          setDirectionsTarget(targetFromProp);
        } else {
          handleClearDirections();
        }
      }
    } else if (!activePin || !properties.some((p) => p.id === activePin.id)) {
      setActivePin(plottableProperties[0] || properties[0]);
    }
  }, [properties, plottableProperties, selectedPropertyId]);

  /* ----------------------------------------------------------------
     LEAFLET FALLBACK / COORDINATE PICKER INITIALIZATION
  ----------------------------------------------------------------- */
  useEffect(() => {
    if (useGoogleMaps || !mapsKeyChecked) {
      if (mapInstanceRef.current) {
        mapInstanceRef.current.remove();
        mapInstanceRef.current = null;
      }
      return;
    }
    if (!mapContainerRef.current) return;

    if (mapInstanceRef.current) {
      mapInstanceRef.current.remove();
      mapInstanceRef.current = null;
    }

    let center: [number, number] = [WORLD_FALLBACK_CENTER.lat, WORLD_FALLBACK_CENTER.lng];
    let zoom = 2;

    if (pickerMode && hasValidCoords(pickerCoordinates)) {
      center = [pickerCoordinates.lat, pickerCoordinates.lng];
      zoom = initialZoom || 12;
    } else if (plottableProperties.length === 1) {
      center = [plottableProperties[0].coordinates.lat, plottableProperties[0].coordinates.lng];
      zoom = initialZoom || (plottableProperties[0].hideExactAddress ? 12 : 14);
    } else if (plottableProperties.length > 1) {
      center = [plottableProperties[0].coordinates.lat, plottableProperties[0].coordinates.lng];
      zoom = initialZoom || 3;
    }

    const map = L.map(mapContainerRef.current, {
      center,
      zoom,
      zoomControl: false,
      attributionControl: false,
      minZoom: 2,
      maxZoom: 19
    });

    const config = TILE_CONFIGS[mapTheme];
    const tileLayer = L.tileLayer(config.url, {
      attribution: config.attribution,
      maxZoom: config.maxZoom,
      subdomains: config.subdomains
    }).addTo(map);

    tileLayerRef.current = tileLayer;
    mapInstanceRef.current = map;

    if (pickerMode && onSelectCoordinates) {
      map.on('click', (e: L.LeafletMouseEvent) => {
        onSelectCoordinates({
          lat: Number(e.latlng.lat.toFixed(6)),
          lng: Number(e.latlng.lng.toFixed(6))
        });
      });
    }

    map.on('movestart', () => {
      setHoverPopupProp(null);
      setHoverViewportPoint(null);
    });

    const t1 = setTimeout(() => map.invalidateSize(), 120);
    const t2 = setTimeout(() => map.invalidateSize(), 500);

    const resizeObserver = new ResizeObserver(() => {
      if (mapInstanceRef.current) mapInstanceRef.current.invalidateSize();
    });
    resizeObserver.observe(mapContainerRef.current);

    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
      clearHoverCloseTimer();
      resizeObserver.disconnect();
      map.remove();
      mapInstanceRef.current = null;
    };
  }, [pickerMode, useGoogleMaps, mapsKeyChecked]);

  useEffect(() => {
    if (useGoogleMaps || !mapInstanceRef.current || !tileLayerRef.current) return;
    const config = TILE_CONFIGS[mapTheme];
    tileLayerRef.current.setUrl(config.url);
  }, [mapTheme, useGoogleMaps]);

  // Render Leaflet Markers / Clustered Portfolio / Picker Pin when in Leaflet mode
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (useGoogleMaps || !map) return;

    if (clusterGroupRef.current) {
      clusterGroupRef.current.clearLayers();
      map.removeLayer(clusterGroupRef.current);
      clusterGroupRef.current = null;
    }
    markersRef.current.forEach((m) => m.remove());
    markersRef.current = [];
    markersByIdRef.current.clear();
    circlesRef.current.forEach((c) => c.remove());
    circlesRef.current = [];

    if (pickerMode && pickerCoordinates) {
      const pickerIcon = L.divIcon({
        html: `<div style="width:28px;height:28px;border-radius:9999px;background:#d97706;border:3px solid #fff;box-shadow:0 4px 12px rgba(0,0,0,0.5);"></div>`,
        className: 'custom-property-pin',
        iconSize: [28, 28],
        iconAnchor: [14, 14]
      });
      const marker = L.marker([pickerCoordinates.lat, pickerCoordinates.lng], {
        icon: pickerIcon,
        draggable: true
      }).addTo(map);

      marker.on('dragend', () => {
        const pos = marker.getLatLng();
        onSelectCoordinates?.({
          lat: Number(pos.lat.toFixed(6)),
          lng: Number(pos.lng.toFixed(6))
        });
      });
      markersRef.current.push(marker);
      return;
    }

    if (plottableProperties.length === 0) return;

    const bounds = L.latLngBounds([]);
    const useClustering = !singlePropertyMode && plottableProperties.length > 1;
    const clusterGroup = useClustering
      ? (new MarkerClusterGroup({
          maxClusterRadius: (zoom: number) => (zoom <= 4 ? 90 : zoom <= 8 ? 68 : zoom <= 12 ? 48 : 34),
          spiderfyOnMaxZoom: true,
          showCoverageOnHover: true,
          polygonOptions: {
            color: '#d97706',
            weight: 1.5,
            opacity: 0.75,
            fillColor: '#d97706',
            fillOpacity: 0.12
          },
          zoomToBoundsOnClick: true,
          disableClusteringAtZoom: 14,
          chunkedLoading: true,
          animate: true,
          iconCreateFunction: (cluster) => {
            const count = cluster.getChildCount();
            const size = count >= 50 ? 48 : count >= 10 ? 42 : 36;
            const tierClass = count >= 50 ? 'cluster-tier-lg' : count >= 10 ? 'cluster-tier-md' : 'cluster-tier-sm';
            return L.divIcon({
              html: `<div class="luxury-cluster-badge ${tierClass}" style="width:${size}px;height:${size}px;"><span>${count}</span></div>`,
              className: 'custom-cluster-pin',
              iconSize: L.point(size, size),
              iconAnchor: L.point(size / 2, size / 2)
            });
          }
        }) as unknown as L.LayerGroup & { clearLayers(): void; addLayers(layers: L.Layer[]): void })
      : null;

    const markersToCluster: L.Marker[] = [];

    plottableProperties.forEach((p) => {
      const coords = p.coordinates;
      const isHighlighted = activePin?.id === p.id;

      const customIcon = L.divIcon({
        html: buildPinHtml(p, isHighlighted),
        className: 'custom-property-pin',
        iconSize: [190, 32],
        iconAnchor: [95, 16]
      });

      const marker = L.marker([coords.lat, coords.lng], {
        icon: customIcon,
        zIndexOffset: isHighlighted ? 800 : 0
      });

      marker.on('mouseover', () => openHoverDetailsFor(p));
      marker.on('mouseout', () => scheduleHoverClose());
      marker.on('click', () => {
        requestDirectionsTo(p);
        onHighlightProperty?.(p);
        map.flyTo([coords.lat, coords.lng], Math.max(map.getZoom(), 12), { duration: 0.75 });
      });

      if (clusterGroup) {
        markersToCluster.push(marker);
      } else {
        marker.addTo(map);
      }
      markersRef.current.push(marker);
      markersByIdRef.current.set(p.id, { marker, property: p });
      bounds.extend([coords.lat, coords.lng]);

      if (p.hideExactAddress) {
        const circle = L.circle([coords.lat, coords.lng], {
          radius: p.locationPrivacyRadiusMeters || 1200,
          color: '#d97706',
          weight: 1.5,
          opacity: 0.7,
          fillColor: '#d97706',
          fillOpacity: 0.12,
          dashArray: '4, 8'
        }).addTo(map);
        circlesRef.current.push(circle);
      }
    });

    if (clusterGroup && markersToCluster.length > 0) {
      clusterGroup.addLayers(markersToCluster);
      map.addLayer(clusterGroup);
      clusterGroupRef.current = clusterGroup;
    }

    if (plottableProperties.length === 1) {
      const p = plottableProperties[0];
      map.setView([p.coordinates.lat, p.coordinates.lng], initialZoom || (p.hideExactAddress ? 12 : 14));
    } else if (plottableProperties.length > 1 && bounds.isValid()) {
      map.fitBounds(bounds, { padding: [55, 55], maxZoom: 6 });
    }

    map.invalidateSize();
  }, [useGoogleMaps, mapsKeyChecked, plottableProperties, pickerMode, pickerCoordinates?.lat, pickerCoordinates?.lng, formatPrice, singlePropertyMode]);

  // Leaflet Fallback Directions & User Origin Marker
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (useGoogleMaps || !map) return;

    if (leafletRouteLineRef.current) {
      leafletRouteLineRef.current.remove();
      leafletRouteLineRef.current = null;
    }
    if (leafletUserMarkerRef.current) {
      leafletUserMarkerRef.current.remove();
      leafletUserMarkerRef.current = null;
    }

    if (userLocation) {
      const originIcon = L.divIcon({
        html: `<div style="padding:3px 8px;border-radius:9999px;background:#2563eb;color:#fff;border:2px solid #fff;font-size:10px;font-weight:700;box-shadow:0 4px 12px rgba(0,0,0,0.45);white-space:nowrap;">You</div>`,
        className: 'custom-user-origin-pin',
        iconSize: [44, 24],
        iconAnchor: [22, 12]
      });
      leafletUserMarkerRef.current = L.marker([userLocation.lat, userLocation.lng], { icon: originIcon }).addTo(map);
    }

    if (directionsTarget && userLocation && hasPlottablePin(directionsTarget)) {
      const dest = directionsTarget.coordinates;
      const dist = haversineMeters(userLocation, dest);
      const line = L.polyline(
        [
          [userLocation.lat, userLocation.lng],
          [dest.lat, dest.lng]
        ],
        {
          color: '#f59e0b',
          weight: 3.5,
          opacity: 0.9,
          dashArray: '8, 8'
        }
      ).addTo(map);
      leafletRouteLineRef.current = line;
      map.fitBounds(line.getBounds(), { padding: [70, 70] });
      setRouteMetrics({
        propertyId: directionsTarget.id,
        distanceMeters: dist,
        durationMillis: null,
        travelMode,
        routeKind: 'direct_fallback',
        note: 'Direct distance from your location.'
      });
    }
  }, [useGoogleMaps, directionsTarget?.id, userLocation?.lat, userLocation?.lng, travelMode]);

  // Smoothly highlight hovered/active marker DOM element in Leaflet mode
  useEffect(() => {
    if (useGoogleMaps) return;
    const highlightedId = hoverPopupProp?.id || activePin?.id;
    markersByIdRef.current.forEach(({ marker }, id) => {
      const isHighlighted = id === highlightedId;
      marker.setZIndexOffset(isHighlighted ? 900 : 0);
      const badgeEl = marker.getElement()?.querySelector('[data-pin-badge]') as HTMLElement | null;
      if (badgeEl) {
        badgeEl.style.transform = isHighlighted ? 'scale(1.08)' : 'scale(1)';
        badgeEl.style.boxShadow = isHighlighted
          ? '0 0 0 4px rgba(217, 119, 6, 0.45), 0 12px 24px rgba(0,0,0,0.65)'
          : '0 4px 14px rgba(0,0,0,0.45)';
      }
    });
  }, [useGoogleMaps, activePin?.id, hoverPopupProp?.id]);

  // Fly to property when selected externally in Leaflet mode
  useEffect(() => {
    if (useGoogleMaps || !selectedPropertyId || !mapInstanceRef.current) return;
    if (prevSelectedIdRef.current === selectedPropertyId) return;
    prevSelectedIdRef.current = selectedPropertyId;

    const target = plottableProperties.find((p) => p.id === selectedPropertyId);
    if (target) {
      setActivePin(target);
      mapInstanceRef.current.flyTo(
        [target.coordinates.lat, target.coordinates.lng],
        Math.max(mapInstanceRef.current.getZoom(), 13),
        { duration: 0.85 }
      );
    }
  }, [useGoogleMaps, selectedPropertyId, plottableProperties]);

  const handleResetView = () => {
    if (useGoogleMaps) {
      setResetNonce((n) => n + 1);
      return;
    }
    const map = mapInstanceRef.current;
    if (!map || plottableProperties.length === 0) return;
    if (plottableProperties.length === 1) {
      const p = plottableProperties[0];
      map.flyTo([p.coordinates.lat, p.coordinates.lng], initialZoom || (p.hideExactAddress ? 12 : 14), { duration: 0.8 });
    } else {
      const validCoords = plottableProperties.map((p) => [p.coordinates.lat, p.coordinates.lng] as [number, number]);
      const bounds = L.latLngBounds(validCoords);
      if (bounds.isValid()) map.fitBounds(bounds, { padding: [55, 55], maxZoom: 6 });
    }
  };

  const handleLocateMe = () => {
    if (!navigator.geolocation) {
      setGeoError('Browser geolocation is unavailable.');
      return;
    }
    setLocating(true);
    setGeoError(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false);
        const loc: LatLng = {
          lat: Number(pos.coords.latitude.toFixed(6)),
          lng: Number(pos.coords.longitude.toFixed(6))
        };
        setUserLocation(loc);
        if (!useGoogleMaps && mapInstanceRef.current) {
          mapInstanceRef.current.flyTo([loc.lat, loc.lng], 11, { duration: 0.9 });
        }
        if (activePin) {
          setDirectionsTarget(activePin);
        }
      },
      (err) => {
        setLocating(false);
        setGeoError(
          err.code === err.PERMISSION_DENIED
            ? 'Location permission denied. Enable location access to calculate live directions.'
            : 'Unable to detect your current location.'
        );
      },
      { enableHighAccuracy: true, timeout: 7000 }
    );
  };

  // Compute menu-safe, viewport-clamped fixed coordinates for the Portal Hover Tooltip
  const hoverTooltipFixedStyle = useMemo<React.CSSProperties>(() => {
    const vw = typeof window !== 'undefined' ? window.innerWidth : 1440;
    const vh = typeof window !== 'undefined' ? window.innerHeight : 900;
    const headerEl = typeof document !== 'undefined' ? document.querySelector('header') : null;
    const menuBottom = headerEl ? Math.max(0, headerEl.getBoundingClientRect().bottom) : 0;
    const safeTopMin = menuBottom + 12;

    const cardW = Math.min(356, vw - 24);
    const cardH = 385;

    if (!hoverViewportPoint) {
      return {
        position: 'fixed',
        zIndex: 70,
        top: `${safeTopMin}px`,
        left: '16px',
        width: `${cardW}px`
      };
    }

    const centeredLeft = hoverViewportPoint.x - cardW / 2;
    let left = Math.max(12, Math.min(vw - cardW - 12, centeredLeft));

    const aboveTop = hoverViewportPoint.y - cardH - 20;
    const belowTop = hoverViewportPoint.y + 24;
    let top: number;

    if (aboveTop >= safeTopMin) {
      top = aboveTop;
    } else if (belowTop + cardH <= vh - 12) {
      top = belowTop;
    } else {
      const spaceRight = vw - hoverViewportPoint.x - 28;
      const spaceLeft = hoverViewportPoint.x - 28;
      if (spaceRight >= cardW) {
        left = hoverViewportPoint.x + 24;
      } else if (spaceLeft >= cardW) {
        left = hoverViewportPoint.x - cardW - 24;
      }
      top = Math.max(safeTopMin, Math.min(vh - cardH - 12, hoverViewportPoint.y - cardH / 2));
    }

    return {
      position: 'fixed',
      zIndex: 70,
      left: `${Math.round(left)}px`,
      top: `${Math.round(Math.max(safeTopMin, top))}px`,
      width: `${cardW}px`
    };
  }, [hoverViewportPoint, hoverPopupProp?.id]);

  const hoverOrigCurr = hoverPopupProp
    ? (hoverPopupProp.originalCurrency || hoverPopupProp.currency || 'USD').toUpperCase()
    : 'USD';
  const hoverOrigAmt = hoverPopupProp ? (hoverPopupProp.originalPrice ?? hoverPopupProp.price) : 0;

  const hoverPortalNode =
    !pickerMode && hoverPopupProp && typeof document !== 'undefined'
      ? createPortal(
          <div
            role="tooltip"
            aria-label={`${hoverPopupProp.title} quick preview`}
            onMouseEnter={clearHoverCloseTimer}
            onMouseLeave={scheduleHoverClose}
            style={hoverTooltipFixedStyle}
            className="bg-stone-950/95 backdrop-blur-xl border border-amber-500/50 rounded-2xl shadow-2xl overflow-hidden text-white pointer-events-auto animate-fade-in"
          >
            {/* Thumbnail Header + Price Overlay */}
            <div className="relative h-32 bg-stone-900">
              {hoverPopupProp.images?.[0]?.url ? (
                <img
                  src={hoverPopupProp.images[0].url}
                  alt={hoverPopupProp.title}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full flex flex-col items-center justify-center gap-1.5 bg-gradient-to-br from-stone-800 to-stone-950 text-xs text-stone-300 px-4 text-center">
                  <Building2 className="w-5 h-5 text-amber-400" />
                  <span className="font-serif line-clamp-1">{hoverPopupProp.title}</span>
                </div>
              )}
              <div className="absolute inset-0 bg-gradient-to-t from-stone-950 via-stone-950/35 to-transparent" />

              <div className="absolute top-2.5 left-3 right-2.5 flex items-center justify-between gap-2 text-[10px]">
                <span className="text-amber-300 font-semibold uppercase tracking-wider drop-shadow-sm">
                  {getTransactionLabel(hoverPopupProp.transactionType, hoverPopupProp.listingType)} · {getCategoryLabel(hoverPopupProp.category, hoverPopupProp.listingType, propertyCategories)}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setHoverPopupProp(null);
                    setHoverViewportPoint(null);
                  }}
                  className="w-6 h-6 rounded-md bg-black/70 hover:bg-stone-800 text-stone-300 flex items-center justify-center cursor-pointer shrink-0"
                  aria-label="Dismiss popup"
                >
                  <X className="w-3 h-3" />
                </button>
              </div>

              <div className="absolute bottom-2.5 left-3 right-3 flex items-end justify-between gap-2">
                <div>
                  <p className="font-serif text-lg font-bold text-amber-300 leading-none tabular-nums">
                    {formatPrice(hoverOrigAmt, hoverPopupProp.rentPeriod, hoverOrigCurr)}
                  </p>
                  {hoverOrigCurr !== selectedCurrency.toUpperCase() && (
                    <p className="text-[10px] font-mono text-stone-300 mt-0.5 tabular-nums">
                      Orig: {formatOriginalPrice(hoverOrigAmt, hoverOrigCurr, hoverPopupProp.rentPeriod)}
                    </p>
                  )}
                </div>
                <span className="text-[10px] font-mono text-stone-300">
                  {hoverPopupProp.refNumber}
                </span>
              </div>
            </div>

            {/* Body: Thumbnail, Price & Primary Features */}
            <div className="p-3.5 space-y-2.5 max-h-[250px] overflow-y-auto text-xs">
              <div>
                <h4 className="font-serif text-sm font-bold text-white leading-snug">
                  {hoverPopupProp.title}
                </h4>
                <p className="text-[11px] text-stone-400 flex items-center gap-1 mt-0.5">
                  <MapPin className="w-3 h-3 text-amber-400 shrink-0" />
                  <span className="truncate">
                    {hoverPopupProp.hideExactAddress && !hoverPopupProp.exactLocationDisclosed
                      ? `${hoverPopupProp.approximateLocation || hoverPopupProp.city}, ${hoverPopupProp.region}, ${hoverPopupProp.country}`
                      : `${hoverPopupProp.address}, ${hoverPopupProp.city}, ${hoverPopupProp.country}`}
                  </span>
                </p>
                {hoverPopupProp.hideExactAddress && (
                  <p className="text-[10px] text-amber-400/90 flex items-center gap-1 mt-0.5">
                    <ShieldAlert className="w-3 h-3 shrink-0" />
                    <span>
                      {hoverPopupProp.exactLocationDisclosed
                        ? 'Confidential listing (Authorized view)'
                        : hoverPopupProp.publicPinAvailable === false
                          ? 'Locality only · Map pin withheld'
                          : 'Protected enclave (~1.2 km radius)'}
                    </span>
                  </p>
                )}
              </div>

              {/* Primary Structural Specs */}
              <div className="grid grid-cols-4 gap-1.5 bg-stone-900/90 border border-stone-800 rounded-xl p-2 text-center tabular-nums">
                <div>
                  <p className="text-[9px] uppercase text-stone-400 flex items-center justify-center gap-0.5">
                    <Bed className="w-2.5 h-2.5 text-amber-400" /> Beds
                  </p>
                  <p className="font-bold text-xs text-white">{hoverPopupProp.bedrooms || '—'}</p>
                </div>
                <div>
                  <p className="text-[9px] uppercase text-stone-400 flex items-center justify-center gap-0.5">
                    <Bath className="w-2.5 h-2.5 text-amber-400" /> Baths
                  </p>
                  <p className="font-bold text-xs text-white">{hoverPopupProp.bathrooms || '—'}</p>
                </div>
                <div>
                  <p className="text-[9px] uppercase text-stone-400 flex items-center justify-center gap-0.5">
                    <Car className="w-2.5 h-2.5 text-amber-400" /> Park
                  </p>
                  <p className="font-bold text-xs text-white">{hoverPopupProp.parkingSpaces || '—'}</p>
                </div>
                <div>
                  <p className="text-[9px] uppercase text-stone-400 flex items-center justify-center gap-0.5">
                    <Calendar className="w-2.5 h-2.5 text-amber-400" /> Year
                  </p>
                  <p className="font-bold text-xs text-white">{hoverPopupProp.yearBuilt || '—'}</p>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-stone-300 tabular-nums border-b border-stone-800/80 pb-2">
                <span>
                  Area: <strong className="text-white">{hoverPopupProp.propertySize ? formatArea(hoverPopupProp.propertySize, hoverPopupProp.sizeUnit) : '—'}</strong>
                </span>
                <span className="capitalize text-emerald-400 font-semibold">
                  {(hoverPopupProp.availabilityStatus || 'available').replace('_', ' ')} · {hoverPopupProp.condition.replace('_', ' ')}
                </span>
              </div>

              {hoverPopupProp.features && hoverPopupProp.features.length > 0 && (
                <div className="space-y-1">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-amber-400 flex items-center gap-1">
                    <Sparkles className="w-3 h-3" /> Primary Features
                  </p>
                  <p className="text-[11px] text-stone-300 leading-snug">
                    {hoverPopupProp.features.slice(0, 4).join(' · ')}
                    {hoverPopupProp.features.length > 4 ? ` · +${hoverPopupProp.features.length - 4} more` : ''}
                  </p>
                </div>
              )}

              <div className="pt-1 flex items-center gap-2">
                {onSelectProperty && (
                  <button
                    type="button"
                    onClick={() => onSelectProperty(hoverPopupProp)}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 bg-amber-600 hover:bg-amber-500 text-stone-950 font-bold py-2 px-3 rounded-lg text-[11px] cursor-pointer transition-colors"
                  >
                    <span>View Full Details</span>
                    <ExternalLink className="w-3 h-3" />
                  </button>
                )}
                {hasPlottablePin(hoverPopupProp) && (
                  <button
                    type="button"
                    onClick={() => {
                      requestDirectionsTo(hoverPopupProp);
                      setHoverPopupProp(null);
                    }}
                    className="inline-flex items-center justify-center gap-1 border border-stone-700 hover:border-amber-500 text-amber-300 py-2 px-2.5 rounded-lg text-[11px] font-semibold cursor-pointer transition-colors"
                  >
                    <Navigation className="w-3 h-3" />
                    <span>Directions</span>
                  </button>
                )}
              </div>
            </div>
          </div>,
          document.body
        )
      : null;

  const initialCenter = useMemo<LatLng>(() => {
    if (pickerMode && hasValidCoords(pickerCoordinates)) return pickerCoordinates;
    if (plottableProperties.length > 0) return plottableProperties[0].coordinates;
    return WORLD_FALLBACK_CENTER;
  }, [pickerMode, pickerCoordinates?.lat, pickerCoordinates?.lng, plottableProperties]);

  const singleLocalityOnly = Boolean(
    !pickerMode && singlePropertyMode && properties.length > 0 && !hasPlottablePin(properties[0])
  );

  const activeRouteMatchesPin = Boolean(
    directionsTarget &&
      activePin &&
      hasPlottablePin(directionsTarget) &&
      directionsTarget.id === activePin.id &&
      routeMetrics &&
      routeMetrics.propertyId === activePin.id
  );

  const buildExternalGoogleMapsDirUrl = (prop: Property): string | null => {
    if (!hasPlottablePin(prop)) return null;
    const dest = prop.coordinates;
    const mode = travelMode === 'WALKING' ? 'walking' : 'driving';
    if (userLocation) {
      return `https://www.google.com/maps/dir/?api=1&origin=${userLocation.lat},${userLocation.lng}&destination=${dest.lat},${dest.lng}&travelmode=${mode}`;
    }
    return `https://www.google.com/maps/dir/?api=1&destination=${dest.lat},${dest.lng}&travelmode=${mode}`;
  };

  return (
    <div
      style={{ height }}
      className="relative w-full bg-stone-900 rounded-2xl overflow-hidden border border-stone-800 shadow-2xl flex flex-col"
    >
      {/* Top Map Header */}
      <div className="bg-stone-950/95 backdrop-blur-md px-4 py-2.5 sm:px-5 border-b border-stone-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3 z-20 flex-shrink-0">
        <div className="flex items-center gap-3">
          <span className="font-serif font-bold text-white text-xs sm:text-sm tracking-wide flex items-center gap-2">
            {pickerMode ? <Crosshair className="w-4 h-4 text-amber-400" /> : null}
            <span>
              {pickerMode
                ? 'Click map or drag pin to set property coordinates'
                : singlePropertyMode
                ? 'Location & Enclave Context'
                : 'Global Property Map'}
            </span>
          </span>
          {!pickerMode && (
            <span className="text-[11px] text-stone-400 tabular-nums hidden md:inline">
              {plottableProperties.length} {plottableProperties.length === 1 ? 'mapped pin' : 'mapped pins'} ·{' '}
              {plottableProperties.length > 0
                ? 'Click any pin for directions & distance'
                : 'Locality-only privacy mode'}
            </span>
          )}
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto flex-wrap">
          {!singleLocalityOnly && (
            <div className="flex items-center bg-stone-900/90 p-0.5 rounded-lg border border-stone-800 text-[11px]">
              {(['dark', 'voyager', 'satellite'] as const).map((theme) => (
                <button
                  key={theme}
                  type="button"
                  onClick={() => setMapTheme(theme)}
                  className={`px-3 py-1 rounded-md font-medium transition-all duration-200 cursor-pointer ${
                    mapTheme === theme
                      ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30 font-semibold'
                      : 'text-stone-400 hover:text-white border border-transparent'
                  }`}
                >
                  {theme === 'dark' ? 'Dark' : theme === 'voyager' ? 'Editorial' : 'Satellite'}
                </button>
              ))}
            </div>
          )}

          {!pickerMode && activePin && hasPlottablePin(activePin) && (
            <button
              type="button"
              onClick={() => requestDirectionsTo(activePin)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-[11px] font-semibold transition-colors cursor-pointer ${
                directionsTarget?.id === activePin.id
                  ? 'bg-amber-600 text-stone-950 border-amber-500'
                  : 'bg-stone-800 hover:bg-stone-700 text-amber-300 border-stone-700'
              }`}
            >
              {locating || routeLoading ? (
                <Loader2 className="w-3 h-3 animate-spin" />
              ) : (
                <Navigation className="w-3 h-3" />
              )}
              <span>Directions</span>
            </button>
          )}
        </div>
      </div>

      {/* Map Viewport */}
      <div ref={mapViewportRef} className="relative flex-1 min-h-0 w-full h-full bg-stone-950 overflow-hidden">
        <div
          ref={mapContainerRef}
          className="w-full h-full z-10"
          style={{ width: '100%', height: '100%', minHeight: pickerMode ? '260px' : '380px' }}
        >
          {singleLocalityOnly ? (
            <div className="w-full h-full flex flex-col items-center justify-center bg-gradient-to-br from-stone-900 via-stone-950 to-stone-900 text-center px-6 py-10 space-y-3">
              <div className="w-12 h-12 rounded-2xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-amber-400">
                <Lock className="w-6 h-6" />
              </div>
              <div className="space-y-1 max-w-md">
                <p className="text-[11px] font-bold uppercase tracking-wider text-amber-400">
                  Locality Only · Map Pin Withheld
                </p>
                <h4 className="font-serif text-lg sm:text-xl font-bold text-white">
                  {properties[0].publicLocality ||
                    `${properties[0].approximateLocation || properties[0].city}, ${properties[0].country}`}
                </h4>
                <p className="text-xs text-stone-400 leading-relaxed">
                  Exact address, map coordinates, and public routing are withheld to protect seller privacy. Contact the assigned advisor or confirm a private viewing to receive exact location details.
                </p>
              </div>
            </div>
          ) : useGoogleMaps ? (
            <APIProvider
              apiKey={googleApiKey}
              libraries={['routes', 'marker']}
              language={selectedLanguage || 'en'}
            >
              <GmpStatusMonitor onMapsFailure={handleMapsFailure} />
              <GoogleMap
                defaultCenter={initialCenter}
                defaultZoom={pickerMode ? initialZoom || 12 : singlePropertyMode ? initialZoom || 14 : plottableProperties.length > 1 ? 3 : 12}
                mapId="DEMO_MAP_ID"
                internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
                mapTypeId={mapTheme === 'satellite' ? 'hybrid' : 'roadmap'}
                colorScheme={mapTheme === 'dark' ? ColorScheme.DARK : ColorScheme.LIGHT}
                gestureHandling="greedy"
                disableDefaultUI={true}
                clickableIcons={false}
                onClick={(e) => {
                  if (pickerMode && onSelectCoordinates && e.detail.latLng) {
                    onSelectCoordinates({
                      lat: Number(e.detail.latLng.lat.toFixed(6)),
                      lng: Number(e.detail.latLng.lng.toFixed(6))
                    });
                  }
                }}
                style={{ width: '100%', height: '100%' }}
              >
                <GmpMapController
                  properties={plottableProperties}
                  activePin={activePin}
                  selectedPropertyId={selectedPropertyId}
                  hoveredPropertyId={hoveredPropertyId}
                  singlePropertyMode={singlePropertyMode}
                  pickerMode={pickerMode}
                  pickerCoordinates={pickerCoordinates}
                  initialZoom={initialZoom}
                  userLocation={userLocation}
                  directionsTarget={directionsTarget}
                  travelMode={travelMode}
                  resetNonce={resetNonce}
                  zoomDeltaRequest={zoomDeltaRequest}
                  mapContainerEl={mapContainerRef.current}
                  onRouteLoadingChange={setRouteLoading}
                  onRouteComputed={setRouteMetrics}
                  onSyncHoverPointFromProjection={setHoverViewportPoint}
                />

                {/* Coordinate Picker Draggable Marker */}
                {pickerMode && hasValidCoords(pickerCoordinates) && (
                  <AdvancedMarker
                    position={pickerCoordinates}
                    draggable={true}
                    zIndex={1000}
                    onDragEnd={(e) => {
                      if (e.latLng && onSelectCoordinates) {
                        onSelectCoordinates({
                          lat: Number(e.latLng.lat().toFixed(6)),
                          lng: Number(e.latLng.lng().toFixed(6))
                        });
                      }
                    }}
                  >
                    <div className="w-7 h-7 rounded-full bg-amber-600 border-[3px] border-white shadow-xl cursor-grab active:cursor-grabbing" />
                  </AdvancedMarker>
                )}

                {/* User Current Location Origin Pin */}
                {!pickerMode && userLocation && (
                  <AdvancedMarker position={userLocation} zIndex={1000}>
                    <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-blue-600 text-white border-2 border-white shadow-lg text-[11px] font-bold whitespace-nowrap select-none">
                      <span className="w-2 h-2 rounded-full bg-blue-200 animate-pulse" />
                      <span>You</span>
                    </div>
                  </AdvancedMarker>
                )}

                {/* Interactive Property Price & Title Pins */}
                {!pickerMode && plottableProperties.map((p) => {
                  const coords = p.coordinates;
                  const isHighlighted =
                    hoverPopupProp?.id === p.id ||
                    activePin?.id === p.id ||
                    directionsTarget?.id === p.id;
                  const origCurrency = p.originalCurrency || p.currency || 'USD';
                  const formattedPrice = formatPrice(p.originalPrice ?? p.price, p.rentPeriod, origCurrency);
                  const shortTitle = p.title.length > 18 ? `${p.title.slice(0, 17)}…` : p.title;
                  const palette = getPinPalette(p.category || p.listingType, isHighlighted);

                  return (
                    <AdvancedMarker
                      key={p.id}
                      position={coords}
                      zIndex={isHighlighted ? 900 : 10}
                      onClick={() => {
                        requestDirectionsTo(p);
                        onHighlightProperty?.(p);
                      }}
                    >
                      <div
                        data-pin-badge="true"
                        onMouseEnter={(e) => openHoverDetailsFor(p, e.currentTarget)}
                        onMouseLeave={scheduleHoverClose}
                        style={{
                          backgroundColor: palette.bg,
                          borderColor: palette.border,
                          color: palette.text,
                          transform: isHighlighted ? 'scale(1.07)' : 'scale(1)',
                          boxShadow: isHighlighted
                            ? '0 0 0 4px rgba(217, 119, 6, 0.45), 0 12px 24px rgba(0,0,0,0.65)'
                            : '0 4px 14px rgba(0,0,0,0.45)'
                        }}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border-2 text-[11px] font-bold whitespace-nowrap cursor-pointer transition-all duration-150 select-none"
                      >
                        {p.hideExactAddress && <Lock className="w-2.5 h-2.5 shrink-0 opacity-90" />}
                        <span className="font-mono tabular-nums">{formattedPrice}</span>
                        <span className="opacity-65 font-normal">·</span>
                        <span className="font-semibold max-w-[125px] truncate">{shortTitle}</span>
                      </div>
                    </AdvancedMarker>
                  );
                })}
              </GoogleMap>
            </APIProvider>
          ) : null}
        </div>

        {/* Map Zoom & Navigation Controls */}
        {!singleLocalityOnly && (
          <div className="absolute top-4 right-4 z-20 flex flex-col gap-2 pointer-events-auto shadow-xl">
            <button
              type="button"
              onClick={() => {
                if (useGoogleMaps) {
                  setZoomDeltaRequest((r) => ({ seq: r.seq + 1, delta: 1 }));
                } else {
                  mapInstanceRef.current?.zoomIn();
                }
              }}
              className="w-9 h-9 rounded-lg bg-stone-950/90 hover:bg-stone-900 text-stone-200 border border-stone-800 flex items-center justify-center transition-colors cursor-pointer"
              title="Zoom In"
              aria-label="Zoom in"
            >
              <ZoomIn className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => {
                if (useGoogleMaps) {
                  setZoomDeltaRequest((r) => ({ seq: r.seq + 1, delta: -1 }));
                } else {
                  mapInstanceRef.current?.zoomOut();
                }
              }}
              className="w-9 h-9 rounded-lg bg-stone-950/90 hover:bg-stone-900 text-stone-200 border border-stone-800 flex items-center justify-center transition-colors cursor-pointer"
              title="Zoom Out"
              aria-label="Zoom out"
            >
              <ZoomOut className="w-4 h-4" />
            </button>
            {!pickerMode && (
              <>
                <button
                  type="button"
                  onClick={handleResetView}
                  className="w-9 h-9 rounded-lg bg-stone-950/90 hover:bg-stone-900 text-stone-200 border border-stone-800 flex items-center justify-center transition-colors cursor-pointer"
                  title="Fit All Properties"
                  aria-label="Fit all properties"
                >
                  <Maximize2 className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={handleLocateMe}
                  disabled={locating}
                  className="w-9 h-9 rounded-lg bg-stone-950/90 hover:bg-stone-900 text-amber-300 border border-stone-800 flex items-center justify-center transition-colors cursor-pointer disabled:opacity-50"
                  title="Locate Me & Calculate Directions"
                  aria-label="Locate me and calculate directions"
                >
                  {locating ? <Loader2 className="w-4 h-4 animate-spin" /> : <LocateFixed className="w-4 h-4" />}
                </button>
              </>
            )}
          </div>
        )}

        {hoverPortalNode}

        {!pickerMode && singlePropertyMode && !singleLocalityOnly && properties[0]?.hideExactAddress && (
          <div className="absolute top-4 left-4 z-20 pointer-events-auto max-w-sm">
            <div className="bg-stone-950/90 backdrop-blur-md border border-amber-800/40 rounded-xl p-3 text-xs text-amber-200/90 shadow-xl flex items-start gap-2">
              <ShieldAlert className="w-4 h-4 text-amber-400 flex-shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold text-white text-[11px]">
                  {properties[0].exactLocationDisclosed
                    ? 'Confidential Listing · Authorized View'
                    : 'Confidential Location'}
                </p>
                <p className="text-[10px] text-stone-300 leading-snug">
                  {properties[0].exactLocationDisclosed
                    ? 'Exact coordinates shown to authorized viewer. Public visitors only see the neighborhood enclave.'
                    : 'Neighborhood-level enclave (~1.2 km radius) shown to safeguard privacy. Exact address provided upon verified viewing.'}
                </p>
              </div>
            </div>
          </div>
        )}

        {/* Active Directions & Distance HUD Banner (Shown in both single-property and global map mode) */}
        {!pickerMode && directionsTarget && hasPlottablePin(directionsTarget) && (
          <div
            className={`absolute left-4 z-20 pointer-events-auto max-w-md ${
              singlePropertyMode ? 'bottom-4 right-4 sm:right-auto' : 'top-4 right-16 sm:right-auto'
            }`}
          >
            <div className="bg-stone-950/95 backdrop-blur-xl border border-amber-500/45 rounded-xl p-3.5 shadow-2xl text-white space-y-2.5">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-amber-400">
                    <RouteIcon className="w-3.5 h-3.5 shrink-0" />
                    <span>
                      {directionsTarget.hideExactAddress && !directionsTarget.exactLocationDisclosed
                        ? 'Directions to Approximate Enclave'
                        : 'Directions from Your Location'}
                    </span>
                  </div>
                  <p className="font-serif font-bold text-xs sm:text-sm text-white truncate mt-0.5">
                    To: {directionsTarget.title}
                  </p>
                  {directionsTarget.hideExactAddress && !directionsTarget.exactLocationDisclosed && (
                    <p className="text-[10px] text-amber-200/80 leading-snug">
                      Confidential listing: route targets the approximate enclave to protect address privacy.
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={handleClearDirections}
                  aria-label="Clear directions"
                  className="p-1 rounded-md text-stone-400 hover:text-white hover:bg-stone-800 cursor-pointer shrink-0"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>

              {locating ? (
                <div className="flex items-center gap-2 text-xs text-amber-200 py-1">
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-amber-400" />
                  <span>Detecting your current location...</span>
                </div>
              ) : geoError ? (
                <div className="space-y-2 text-xs">
                  <div className="flex items-start gap-2 text-rose-300">
                    <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                    <span className="leading-snug">{geoError}</span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={handleLocateMe}
                      className="px-2.5 py-1 rounded-lg bg-amber-600 hover:bg-amber-500 text-stone-950 font-bold text-[11px] cursor-pointer"
                    >
                      Retry Location
                    </button>
                    {buildExternalGoogleMapsDirUrl(directionsTarget) && (
                      <a
                        href={buildExternalGoogleMapsDirUrl(directionsTarget)!}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-stone-700 hover:border-amber-500 text-amber-300 text-[11px] font-semibold"
                      >
                        <span>Open Google Maps Directions</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                  </div>
                </div>
              ) : routeLoading ? (
                <div className="flex items-center gap-2 text-xs text-amber-200 py-1">
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-amber-400" />
                  <span>Calculating optimal route &amp; distance...</span>
                </div>
              ) : routeMetrics && routeMetrics.propertyId === directionsTarget.id ? (
                <div className="space-y-2">
                  <div className="grid grid-cols-2 gap-2 tabular-nums">
                    <div className="bg-stone-900 border border-stone-800 rounded-lg px-2.5 py-1.5">
                      <p className="text-[10px] uppercase text-stone-400">Distance</p>
                      <p className="text-xs font-bold text-amber-300">
                        {formatDistanceLabel(routeMetrics.distanceMeters)}
                      </p>
                    </div>
                    <div className="bg-stone-900 border border-stone-800 rounded-lg px-2.5 py-1.5">
                      <p className="text-[10px] uppercase text-stone-400 flex items-center gap-1">
                        <Clock className="w-2.5 h-2.5 text-amber-400" /> ETA
                      </p>
                      <p className="text-xs font-bold text-white">
                        {formatDurationLabel(routeMetrics.durationMillis)}
                      </p>
                    </div>
                  </div>

                  {routeMetrics.note && (
                    <p className="text-[10px] text-stone-300 leading-snug">{routeMetrics.note}</p>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                    <div className="inline-flex items-center bg-stone-900 border border-stone-800 rounded-lg p-0.5 text-[10px]">
                      <button
                        type="button"
                        onClick={() => setTravelMode('DRIVING')}
                        className={`inline-flex items-center gap-1 px-2 py-1 rounded-md font-semibold cursor-pointer ${
                          travelMode === 'DRIVING'
                            ? 'bg-amber-600 text-stone-950'
                            : 'text-stone-400 hover:text-white'
                        }`}
                      >
                        <Car className="w-3 h-3" />
                        <span>Drive</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setTravelMode('WALKING')}
                        className={`inline-flex items-center gap-1 px-2 py-1 rounded-md font-semibold cursor-pointer ${
                          travelMode === 'WALKING'
                            ? 'bg-amber-600 text-stone-950'
                            : 'text-stone-400 hover:text-white'
                        }`}
                      >
                        <Footprints className="w-3 h-3" />
                        <span>Walk</span>
                      </button>
                    </div>

                    {buildExternalGoogleMapsDirUrl(directionsTarget) && (
                      <a
                        href={buildExternalGoogleMapsDirUrl(directionsTarget)!}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-300 hover:text-amber-200 underline underline-offset-2"
                      >
                        <span>Turn-by-Turn</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                  </div>
                </div>
              ) : null}
            </div>
          </div>
        )}

        {/* Selected Pin Floating Bottom Summary Card */}
        {!pickerMode && !singlePropertyMode && activePin && (
          <div className="absolute bottom-4 left-4 right-4 sm:left-auto sm:right-4 sm:w-96 z-20 animate-fade-in pointer-events-auto">
            <div className="bg-stone-950/95 backdrop-blur-xl border border-stone-800 rounded-xl p-3.5 shadow-2xl text-white">
              <div className="flex gap-3.5">
                {activePin.images[0]?.url ? (
                  <img
                    src={activePin.images[0].url}
                    alt={activePin.title}
                    referrerPolicy="no-referrer"
                    className="w-20 h-20 rounded-lg object-cover flex-shrink-0"
                  />
                ) : null}
                <div className="flex-1 min-w-0 space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-amber-400 font-semibold uppercase tracking-wider text-[10px]">
                      {getCategoryLabel(activePin.category, activePin.listingType, propertyCategories)}
                    </span>
                    <span className="text-stone-400 text-[10px] font-mono">{activePin.refNumber}</span>
                  </div>
                  <h4
                    onMouseEnter={(e) => openHoverDetailsFor(activePin, e.currentTarget)}
                    onMouseLeave={scheduleHoverClose}
                    className="font-serif font-bold text-sm text-stone-100 hover:text-amber-300 truncate cursor-pointer transition-colors"
                    title="Hover for thumbnail, price & features"
                  >
                    {activePin.title}
                  </h4>
                  <p className="text-xs text-stone-400 truncate">
                    {activePin.hideExactAddress && !activePin.exactLocationDisclosed
                      ? `${activePin.approximateLocation || activePin.city}, ${activePin.country}`
                      : `${activePin.city}, ${activePin.country}`}
                  </p>
                  {activePin.hideExactAddress && (
                    <p className="text-[10px] text-amber-400/90 flex items-center gap-1">
                      <Lock className="w-2.5 h-2.5 shrink-0" />
                      <span>
                        {activePin.exactLocationDisclosed
                          ? 'Confidential listing · Exact view authorized'
                          : activePin.publicPinAvailable === false
                            ? 'Locality only · Map pin withheld'
                            : 'Approximate enclave (~1.2 km radius)'}
                      </span>
                    </p>
                  )}
                  <p className="text-base font-serif font-bold text-amber-300 tabular-nums">
                    {formatPrice(activePin.originalPrice ?? activePin.price, activePin.rentPeriod, activePin.originalCurrency || activePin.currency)}
                  </p>
                </div>
              </div>

              {activeRouteMatchesPin && routeMetrics && (
                <div className="mt-2.5 px-2.5 py-1.5 rounded-lg bg-amber-500/10 border border-amber-500/30 flex items-center justify-between gap-2 text-[11px] tabular-nums">
                  <span className="text-amber-300 font-semibold inline-flex items-center gap-1">
                    <RouteIcon className="w-3 h-3" />
                    {formatDistanceLabel(routeMetrics.distanceMeters)}
                  </span>
                  <span className="text-stone-200 font-medium">
                    {formatDurationLabel(routeMetrics.durationMillis)}
                  </span>
                </div>
              )}

              <div className="mt-3 pt-2.5 border-t border-stone-800/80 flex items-center justify-between gap-2">
                <span className="text-xs text-stone-400 tabular-nums truncate">
                  {activePin.bedrooms > 0 ? `${activePin.bedrooms} Beds · ` : ''}
                  {activePin.propertySize > 0 ? formatArea(activePin.propertySize, activePin.sizeUnit) : ''}
                </span>

                <div className="flex items-center gap-1.5 shrink-0">
                  {hasPlottablePin(activePin) && (
                    <button
                      type="button"
                      onClick={() => requestDirectionsTo(activePin)}
                      className="inline-flex items-center gap-1 border border-stone-700 hover:border-amber-500 text-amber-300 px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer"
                    >
                      <Navigation className="w-3 h-3" />
                      <span>Route</span>
                    </button>
                  )}

                  {onSelectProperty && (
                    <button
                      type="button"
                      onClick={() => onSelectProperty(activePin)}
                      className="inline-flex items-center gap-1.5 bg-amber-600 hover:bg-amber-500 text-stone-950 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer"
                    >
                      <span>Explore</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
