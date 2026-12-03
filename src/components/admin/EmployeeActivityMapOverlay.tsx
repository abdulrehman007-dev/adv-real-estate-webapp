import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { MarkerClusterGroup } from 'leaflet.markercluster';
import 'leaflet.markercluster/dist/MarkerCluster.Default.css';
import {
  X,
  MapPin,
  Building2,
  Users,
  Calendar,
  Layers,
  RefreshCw,
  Compass
} from 'lucide-react';
import { api } from '../../lib/api.ts';
import { useCompany } from '../../context/CompanyContext.tsx';
import type { StaffActivityMapEvent, StaffActivityMapSummary, StaffActivityType } from '../../types/index.ts';

interface EmployeeActivityMapOverlayProps {
  isOpen: boolean;
  initialEmployeeId?: string;
  onClose: () => void;
}

const TILE_LAYERS = {
  dark: {
    label: 'Dark',
    url: 'https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png',
    attribution: '&copy; OpenStreetMap &copy; CARTO'
  },
  editorial: {
    label: 'Editorial',
    url: 'https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png',
    attribution: '&copy; OpenStreetMap &copy; CARTO'
  },
  street: {
    label: 'Street',
    url: 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',
    attribution: '&copy; OpenStreetMap contributors'
  }
} as const;

type TileStyleKey = keyof typeof TILE_LAYERS;

function createActivityMarkerIcon(event: StaffActivityMapEvent, isSelected: boolean): L.DivIcon {
  const isAssignment = event.activityType === 'property_assignment';
  const initials = event.employeeName
    .split(' ')
    .map(p => p[0] || '')
    .join('')
    .slice(0, 2)
    .toUpperCase();

  const bg = isAssignment ? (isSelected ? '#d97706' : '#059669') : isSelected ? '#d97706' : '#0284c7';
  const ring = isSelected ? '#fef08a' : '#ffffff';

  return L.divIcon({
    className: 'custom-property-pin',
    html: `
      <div style="
        display:flex;
        align-items:center;
        gap:4px;
        background:${bg};
        color:#ffffff;
        border:2px solid ${ring};
        border-radius:9999px;
        padding:3px 8px;
        font-size:10px;
        font-weight:700;
        white-space:nowrap;
        box-shadow:0 6px 16px rgba(0,0,0,0.45);
        transform:${isSelected ? 'scale(1.12)' : 'scale(1)'};
        transition:transform 0.15s ease;
      ">
        <span style="font-family:ui-monospace,monospace;opacity:0.9;">${initials}</span>
        <span>${isAssignment ? 'Listing' : 'Visit'}</span>
      </div>
    `,
    iconSize: [74, 26],
    iconAnchor: [37, 13]
  });
}

export const EmployeeActivityMapOverlay: React.FC<EmployeeActivityMapOverlayProps> = ({
  isOpen,
  initialEmployeeId = 'all',
  onClose
}) => {
  const { selectedCurrency, formatPrice, formatOriginalPrice } = useCompany();

  const [events, setEvents] = useState<StaffActivityMapEvent[]>([]);
  const [summaries, setSummaries] = useState<StaffActivityMapSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');

  const [employeeFilter, setEmployeeFilter] = useState<string>(initialEmployeeId);
  const [typeFilter, setTypeFilter] = useState<'all' | StaffActivityType>('all');
  const [tileStyle, setTileStyle] = useState<TileStyleKey>('dark');
  const [selectedEvent, setSelectedEvent] = useState<StaffActivityMapEvent | null>(null);

  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const tileLayerRef = useRef<L.TileLayer | null>(null);
  const clusterGroupRef = useRef<MarkerClusterGroup | null>(null);

  useEffect(() => {
    setEmployeeFilter(initialEmployeeId || 'all');
  }, [initialEmployeeId, isOpen]);

  const loadMapData = useCallback(async () => {
    setLoading(true);
    setErrorMsg('');
    try {
      const res = await api.getEmployeeActivityMap();
      setEvents(res.events || []);
      setSummaries(res.summaries || []);
    } catch (err: any) {
      setErrorMsg(err.message || 'Unable to load staff spatial activity.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (isOpen) {
      loadMapData();
    }
  }, [isOpen, loadMapData]);

  useEffect(() => {
    if (!isOpen) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [isOpen, onClose]);

  const filteredEvents = useMemo(() => {
    return events.filter(ev => {
      if (employeeFilter !== 'all' && ev.employeeId !== employeeFilter) return false;
      if (typeFilter !== 'all' && ev.activityType !== typeFilter) return false;
      return true;
    });
  }, [events, employeeFilter, typeFilter]);

  useEffect(() => {
    if (selectedEvent && !filteredEvents.some(e => e.id === selectedEvent.id)) {
      setSelectedEvent(null);
    }
  }, [filteredEvents, selectedEvent]);

  // Initialize Leaflet Map instance cleanly inside modal container
  useEffect(() => {
    if (!isOpen || !mapContainerRef.current) return;

    const map = L.map(mapContainerRef.current, {
      center: [25.2, 45.0],
      zoom: 2,
      minZoom: 2,
      worldCopyJump: true,
      zoomControl: false
    });

    L.control.zoom({ position: 'topright' }).addTo(map);

    const tileCfg = TILE_LAYERS[tileStyle];
    const layer = L.tileLayer(tileCfg.url, {
      attribution: tileCfg.attribution,
      maxZoom: 19
    }).addTo(map);

    const clusterGroup = new MarkerClusterGroup({
      showCoverageOnHover: false,
      spiderfyOnMaxZoom: true,
      maxClusterRadius: 52,
      iconCreateFunction: (cluster: { getChildCount: () => number }) => {
        const count = cluster.getChildCount();
        const tier = count >= 10 ? 'cluster-tier-lg' : count >= 4 ? 'cluster-tier-md' : '';
        const dim = count >= 10 ? 46 : count >= 4 ? 40 : 34;
        return L.divIcon({
          html: `<div class="luxury-cluster-badge ${tier}" style="width:${dim}px;height:${dim}px;">${count}</div>`,
          className: 'custom-cluster-pin',
          iconSize: L.point(dim, dim)
        });
      }
    });

    map.addLayer(clusterGroup as unknown as L.Layer);

    mapInstanceRef.current = map;
    tileLayerRef.current = layer;
    clusterGroupRef.current = clusterGroup;

    const ro = new ResizeObserver(() => {
      map.invalidateSize();
    });
    ro.observe(mapContainerRef.current);

    setTimeout(() => {
      map.invalidateSize();
    }, 180);

    return () => {
      ro.disconnect();
      map.remove();
      mapInstanceRef.current = null;
      tileLayerRef.current = null;
      clusterGroupRef.current = null;
    };
  }, [isOpen]);

  // Swap map tiles cleanly when user picks Dark / Editorial / Street
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map) return;
    if (tileLayerRef.current) {
      map.removeLayer(tileLayerRef.current);
    }
    const cfg = TILE_LAYERS[tileStyle];
    tileLayerRef.current = L.tileLayer(cfg.url, {
      attribution: cfg.attribution,
      maxZoom: 19
    }).addTo(map);
  }, [tileStyle]);

  // Render activity markers & clusters on filter or event change
  useEffect(() => {
    const map = mapInstanceRef.current;
    const group = clusterGroupRef.current;
    if (!map || !group) return;

    group.clearLayers();
    const bounds: L.LatLngTuple[] = [];

    filteredEvents.forEach(ev => {
      if (!Number.isFinite(ev.latitude) || !Number.isFinite(ev.longitude)) return;
      bounds.push([ev.latitude, ev.longitude]);
      const marker = L.marker([ev.latitude, ev.longitude], {
        icon: createActivityMarkerIcon(ev, selectedEvent?.id === ev.id)
      });
      marker.on('click', () => {
        setSelectedEvent(ev);
      });
      group.addLayer(marker);
    });

    if (bounds.length > 0 && !selectedEvent) {
      map.fitBounds(bounds, { padding: [50, 50], maxZoom: 12 });
    }
  }, [filteredEvents, selectedEvent]);

  if (!isOpen) return null;

  const assignmentsCount = filteredEvents.filter(e => e.activityType === 'property_assignment').length;
  const visitsCount = filteredEvents.filter(e => e.activityType === 'client_visit').length;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-2 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-label="Employee Field Activity Map Overlay"
    >
      <div className="w-full h-full max-w-7xl max-h-[92vh] bg-white dark:bg-stone-950 border border-stone-300 dark:border-stone-800 rounded-2xl shadow-2xl flex flex-col overflow-hidden">
        {/* Overlay Header Bar */}
        <div className="px-4 sm:px-6 py-3.5 border-b border-stone-200 dark:border-stone-800 flex flex-wrap items-center justify-between gap-3 bg-white dark:bg-stone-950">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-amber-600/15 text-amber-700 dark:text-amber-400 border border-amber-500/30 flex items-center justify-center shrink-0">
              <Compass className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-serif text-lg font-bold text-stone-900 dark:text-white">
                Staff Activity Cluster Map Overlay
              </h3>
              <p className="text-[11px] text-stone-600 dark:text-stone-400 tabular-nums">
                {assignmentsCount} property assignments · {visitsCount} client visits &amp; viewings across global territories
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <select
              value={employeeFilter}
              onChange={(e) => {
                setSelectedEvent(null);
                setEmployeeFilter(e.target.value);
              }}
              aria-label="Filter map by employee"
              className="bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg px-3 py-1.5 text-stone-900 dark:text-white cursor-pointer"
            >
              <option value="all">All Staff ({events.length})</option>
              {summaries.map(s => (
                <option key={s.employeeId} value={s.employeeId}>
                  {s.employeeName} ({s.totalActivities})
                </option>
              ))}
            </select>

            <div className="inline-flex rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-100 dark:bg-stone-900 p-0.5">
              {(
                [
                  { id: 'all', label: 'All' },
                  { id: 'property_assignment', label: 'Assignments' },
                  { id: 'client_visit', label: 'Client Visits' }
                ] as const
              ).map(opt => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => {
                    setSelectedEvent(null);
                    setTypeFilter(opt.id);
                  }}
                  className={`px-2.5 py-1 rounded-md font-semibold cursor-pointer ${
                    typeFilter === opt.id
                      ? 'bg-amber-600 text-stone-950'
                      : 'text-stone-600 dark:text-stone-300 hover:text-stone-950 dark:hover:text-white'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <div className="inline-flex items-center gap-1 rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-100 dark:bg-stone-900 p-0.5">
              <Layers className="w-3.5 h-3.5 text-stone-500 ml-1.5" />
              {(Object.keys(TILE_LAYERS) as TileStyleKey[]).map(key => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setTileStyle(key)}
                  className={`px-2 py-1 rounded-md font-semibold cursor-pointer ${
                    tileStyle === key
                      ? 'bg-white dark:bg-stone-950 text-stone-900 dark:text-amber-400 shadow-sm'
                      : 'text-stone-600 dark:text-stone-400'
                  }`}
                >
                  {TILE_LAYERS[key].label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={loadMapData}
              title="Reload spatial clusters"
              className="p-2 rounded-lg border border-stone-300 dark:border-stone-700 text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-900 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            </button>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close staff activity map overlay"
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-stone-900 dark:bg-stone-800 hover:bg-stone-800 dark:hover:bg-stone-700 text-white font-semibold cursor-pointer"
            >
              <X className="w-4 h-4" />
              <span>Close</span>
            </button>
          </div>
        </div>

        {/* Main Split Overlay Body */}
        <div className="flex-1 flex flex-col lg:flex-row min-h-0">
          {/* Left Rail: Staff Activity Cluster Breakdown */}
          <aside className="lg:w-80 border-b lg:border-b-0 lg:border-r border-stone-200 dark:border-stone-800 bg-stone-50 dark:bg-stone-900/60 overflow-y-auto p-3.5 space-y-2.5 max-h-56 lg:max-h-none shrink-0">
            <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-stone-500 dark:text-stone-400 px-1">
              <span>Staff Coverage ({summaries.length})</span>
              {employeeFilter !== 'all' && (
                <button
                  type="button"
                  onClick={() => {
                    setSelectedEvent(null);
                    setEmployeeFilter('all');
                  }}
                  className="text-amber-700 dark:text-amber-400 hover:underline cursor-pointer normal-case font-semibold"
                >
                  Show All
                </button>
              )}
            </div>

            {summaries.map(staff => {
              const active = employeeFilter === staff.employeeId;
              return (
                <button
                  key={staff.employeeId}
                  type="button"
                  onClick={() => {
                    setSelectedEvent(null);
                    setEmployeeFilter(active ? 'all' : staff.employeeId);
                  }}
                  className={`w-full text-left p-3 rounded-xl border transition-colors cursor-pointer space-y-1.5 ${
                    active
                      ? 'bg-amber-50 dark:bg-amber-950/40 border-amber-500/70'
                      : 'bg-white dark:bg-stone-950 border-stone-200 dark:border-stone-800 hover:border-amber-500/40'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-xs text-stone-900 dark:text-white truncate">
                      {staff.employeeName}
                    </span>
                    <span className="font-mono text-[11px] font-bold text-amber-700 dark:text-amber-400 tabular-nums">
                      {staff.totalActivities} pins
                    </span>
                  </div>
                  <p className="text-[11px] text-stone-500 dark:text-stone-400 truncate">
                    {staff.designation} · {staff.department}
                  </p>
                  <div className="flex items-center gap-3 text-[11px] tabular-nums pt-0.5">
                    <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400 font-semibold">
                      <Building2 className="w-3 h-3" />
                      {staff.assignmentCount} assigned
                    </span>
                    <span className="inline-flex items-center gap-1 text-sky-700 dark:text-sky-400 font-semibold">
                      <Users className="w-3 h-3" />
                      {staff.visitCount} visits
                    </span>
                  </div>
                </button>
              );
            })}
          </aside>

          {/* Interactive Leaflet Cluster Map */}
          <div className="relative flex-1 min-h-[380px]">
            <div ref={mapContainerRef} className="w-full h-full" />

            {/* Legend */}
            <div className="absolute bottom-4 left-4 z-30 bg-stone-950/90 backdrop-blur-md border border-stone-800 rounded-xl px-3.5 py-2 text-[11px] text-stone-200 flex flex-wrap items-center gap-4 shadow-xl">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 inline-block" />
                <span>Property Assignment</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-sky-500 inline-block" />
                <span>Client Visit / Viewing</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3.5 h-3.5 rounded-full bg-amber-500 text-stone-950 font-bold text-[9px] inline-flex items-center justify-center">n</span>
                <span>Activity Cluster</span>
              </span>
            </div>

            {errorMsg && (
              <div className="absolute top-4 left-4 z-30 bg-rose-950/95 border border-rose-700 text-rose-100 px-4 py-2 rounded-xl text-xs">
                {errorMsg}
              </div>
            )}

            {/* Selected Pin Inspector Drawer */}
            {selectedEvent && (
              <div className="absolute top-4 left-4 z-30 w-80 max-w-[calc(100%-2rem)] bg-white dark:bg-stone-950 border border-stone-300 dark:border-stone-800 rounded-2xl p-4 shadow-2xl space-y-2.5 text-xs">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className={`text-[10px] font-bold uppercase tracking-wider ${
                      selectedEvent.activityType === 'property_assignment'
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : 'text-sky-700 dark:text-sky-400'
                    }`}>
                      {selectedEvent.activityType === 'property_assignment' ? 'Property Assignment' : 'Client Visit / Engagement'}
                    </span>
                    <h4 className="font-serif text-sm font-bold text-stone-900 dark:text-white mt-0.5">
                      {selectedEvent.title}
                    </h4>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedEvent(null)}
                    className="p-1 rounded text-stone-400 hover:text-stone-900 dark:hover:text-white cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <p className="text-[11px] text-stone-600 dark:text-stone-400">
                  {selectedEvent.subtitle}
                </p>

                <div className="pt-2 border-t border-stone-200 dark:border-stone-800 space-y-1 text-[11px] text-stone-700 dark:text-stone-300 tabular-nums">
                  <div className="flex items-center gap-1.5">
                    <Users className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
                    <span className="font-semibold">{selectedEvent.employeeName}</span>
                    <span className="text-stone-500">({selectedEvent.department})</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <MapPin className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
                    <span>{selectedEvent.city}{selectedEvent.country ? `, ${selectedEvent.country}` : ''}</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Calendar className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
                    <span>{new Date(selectedEvent.date).toLocaleDateString()} · Status: {selectedEvent.status}</span>
                  </div>
                  {selectedEvent.price !== undefined && selectedEvent.currency && (
                    <div className="pt-1">
                      <div className="font-serif font-bold text-sm text-amber-700 dark:text-amber-400">
                        {formatPrice(selectedEvent.price, undefined, selectedEvent.currency)}
                      </div>
                      {selectedEvent.currency.toUpperCase() !== (selectedCurrency || 'USD').toUpperCase() && (
                        <div className="text-[10px] font-mono text-stone-500 dark:text-stone-400">
                          Native: {formatOriginalPrice(selectedEvent.price, selectedEvent.currency)}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
