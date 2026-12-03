import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Compass,
  Maximize2,
  Minimize2,
  Play,
  Pause,
  ZoomIn,
  ZoomOut,
  RotateCcw,
  ExternalLink,
  Video,
  MoveHorizontal,
  Sparkles,
  Globe,
  X
} from 'lucide-react';
import type { Property } from '../types/index.ts';

interface PropertyVirtualTourProps {
  property: Property;
  onRequestVideoViewing?: () => void;
}

interface TourScene {
  id: string;
  title: string;
  imageUrl: string;
  subtitle: string;
}

const FALLBACK_ARCHITECTURAL_LABELS = [
  'Grand Arrival & Facade',
  'Principal Living Salon',
  'Panoramic Terrace & Vista',
  'Primary Suite Wing',
  'Culinary Atelier & Dining',
  'Private Grounds & Pavilion'
];

function sanitizeExternalUrl(raw?: string): string | null {
  if (!raw || !raw.trim()) return null;
  try {
    const parsed = new URL(raw.trim());
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

function toEmbedUrl(validUrl: string): { embedUrl: string; providerLabel: string } {
  try {
    const u = new URL(validUrl);
    const host = u.hostname.toLowerCase();

    if (host.includes('youtube.com')) {
      const vid = u.searchParams.get('v');
      if (vid) {
        return {
          embedUrl: `https://www.youtube.com/embed/${encodeURIComponent(vid)}?rel=0`,
          providerLabel: 'YouTube 360° Tour'
        };
      }
      if (u.pathname.startsWith('/embed/')) {
        return { embedUrl: validUrl, providerLabel: 'YouTube 360° Tour' };
      }
    }
    if (host === 'youtu.be') {
      const vid = u.pathname.replace(/^\//, '').split('/')[0];
      if (vid) {
        return {
          embedUrl: `https://www.youtube.com/embed/${encodeURIComponent(vid)}?rel=0`,
          providerLabel: 'YouTube 360° Tour'
        };
      }
    }
    if (host.includes('vimeo.com') && !host.includes('player.vimeo.com')) {
      const id = u.pathname.replace(/^\//, '').split('/')[0];
      if (id && /^\d+$/.test(id)) {
        return {
          embedUrl: `https://player.vimeo.com/video/${id}`,
          providerLabel: 'Vimeo Architectural Tour'
        };
      }
    }
    if (host.includes('matterport.com')) {
      return { embedUrl: validUrl, providerLabel: 'Matterport 3D Space' };
    }
    if (host.includes('kuula.co')) {
      return { embedUrl: validUrl, providerLabel: 'Kuula 360° Panorama' };
    }
    if (host.includes('cloudpano.com')) {
      return { embedUrl: validUrl, providerLabel: 'CloudPano 360° Tour' };
    }
    return { embedUrl: validUrl, providerLabel: 'Embedded 360° Virtual Tour' };
  } catch {
    return { embedUrl: validUrl, providerLabel: 'Embedded 360° Virtual Tour' };
  }
}

export const PropertyVirtualTour: React.FC<PropertyVirtualTourProps> = ({
  property,
  onRequestVideoViewing
}) => {
  // Detect any configured 360° tour URL across virtualTourUrl, specifications, or embed videos
  const detectedEmbed = useMemo(() => {
    const specCandidates = Object.entries(property.specifications || {})
      .filter(([k]) => /virtual|360|matterport|kuula|tour/i.test(k))
      .map(([, v]) => v);
    const videoCandidates = (property.videos || [])
      .filter(v => v.type === 'youtube' || v.type === 'vimeo' || /matterport|kuula|cloudpano|360/i.test(v.url))
      .map(v => v.url);

    const candidates = [property.virtualTourUrl, ...specCandidates, ...videoCandidates];
    for (const raw of candidates) {
      const safe = sanitizeExternalUrl(raw);
      if (safe) return { rawUrl: safe, ...toEmbedUrl(safe) };
    }
    return null;
  }, [property]);

  const scenes: TourScene[] = useMemo(() => {
    const imgs = property.images || [];
    if (imgs.length > 0) {
      return imgs.map((img, idx) => ({
        id: img.id || `scene-${idx}`,
        title: img.caption || FALLBACK_ARCHITECTURAL_LABELS[idx % FALLBACK_ARCHITECTURAL_LABELS.length],
        imageUrl: img.url,
        subtitle: `${property.city}, ${property.country}`
      }));
    }
    return [
      {
        id: 'scene-placeholder',
        title: 'Architectural Overview',
        imageUrl: '',
        subtitle: `${property.city}, ${property.country}`
      }
    ];
  }, [property]);

  const hotspots = useMemo(() => {
    const feats = (property.features || []).slice(0, 4);
    const anchors = [
      { x: 24, y: 58 },
      { x: 52, y: 46 },
      { x: 74, y: 62 },
      { x: 38, y: 36 }
    ];
    return feats.map((label, idx) => ({
      id: `hs-${idx}`,
      label,
      x: anchors[idx % anchors.length].x,
      y: anchors[idx % anchors.length].y
    }));
  }, [property.features]);

  const [mode, setMode] = useState<'embed' | 'interactive'>(detectedEmbed ? 'embed' : 'interactive');
  const [activeSceneIndex, setActiveSceneIndex] = useState(0);
  const [panX, setPanX] = useState(0); // -35 to +35 (%)
  const [panY, setPanY] = useState(0); // -15 to +15 (%)
  const [zoom, setZoom] = useState(1.18);
  const [autoOrbit, setAutoOrbit] = useState(true);
  const [isDragging, setIsDragging] = useState(false);
  const [activeHotspotId, setActiveHotspotId] = useState<string | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const dragOriginRef = useRef<{ x: number; y: number; panX: number; panY: number } | null>(null);

  useEffect(() => {
    setMode(detectedEmbed ? 'embed' : 'interactive');
    setActiveSceneIndex(0);
    setPanX(0);
    setPanY(0);
    setActiveHotspotId(null);
  }, [property.id, detectedEmbed?.embedUrl]);

  // Smooth auto-orbit pan when interactive mode & autoOrbit active
  useEffect(() => {
    if (mode !== 'interactive' || !autoOrbit || isDragging) return;
    let frameId: number;
    let startTime = performance.now();
    const initialPan = panX;

    const step = (now: number) => {
      const elapsed = (now - startTime) / 1000;
      // Gentle sinusoidal sweep across panorama (-24% to +24%)
      const next = Math.max(-28, Math.min(28, Math.sin(elapsed * 0.35 + initialPan * 0.05) * 24));
      setPanX(next);
      frameId = requestAnimationFrame(step);
    };
    frameId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frameId);
  }, [mode, autoOrbit, isDragging]);

  useEffect(() => {
    if (!isFullscreen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsFullscreen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKey);
    };
  }, [isFullscreen]);

  const currentScene = scenes[activeSceneIndex] || scenes[0];
  const compassHeading = Math.round(((panX + 35) / 70) * 360) % 360;

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (mode !== 'interactive') return;
    setIsDragging(true);
    setAutoOrbit(false);
    dragOriginRef.current = { x: e.clientX, y: e.clientY, panX, panY };
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDragging || !dragOriginRef.current) return;
    const dx = e.clientX - dragOriginRef.current.x;
    const dy = e.clientY - dragOriginRef.current.y;
    const nextX = Math.max(-34, Math.min(34, dragOriginRef.current.panX + dx * 0.08));
    const nextY = Math.max(-14, Math.min(14, dragOriginRef.current.panY + dy * 0.06));
    setPanX(nextX);
    setPanY(nextY);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    setIsDragging(false);
    dragOriginRef.current = null;
    try {
      (e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId);
    } catch {
      // ignore if already released
    }
  };

  const handleResetCamera = () => {
    setPanX(0);
    setPanY(0);
    setZoom(1.18);
    setActiveHotspotId(null);
  };

  const renderViewerStage = (fullscreenView: boolean) => (
    <div className="space-y-4">
      {/* Header Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-amber-400 shrink-0">
            <Compass className="w-4 h-4" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h3 className="font-serif text-lg sm:text-xl font-bold text-stone-900 dark:text-white">
                {fullscreenView ? `${property.title} — 360° Virtual Tour` : '360° Virtual Tour & Spatial Walkthrough'}
              </h3>
            </div>
            <p className="text-xs text-stone-500 dark:text-stone-400">
              {mode === 'embed' && detectedEmbed
                ? `${detectedEmbed.providerLabel} · Interactive spatial embed`
                : `Interactive drag-to-explore architectural panorama · ${scenes.length} ${scenes.length === 1 ? 'vantage' : 'vantages'}`}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {detectedEmbed && (
            <div className="flex items-center bg-stone-100 dark:bg-stone-800 p-1 rounded-lg border border-stone-200 dark:border-stone-700 text-xs">
              <button
                type="button"
                onClick={() => setMode('embed')}
                className={`px-3 py-1 rounded-md font-semibold transition-colors cursor-pointer ${
                  mode === 'embed'
                    ? 'bg-stone-900 text-amber-300 dark:bg-amber-600 dark:text-stone-950'
                    : 'text-stone-600 dark:text-stone-300'
                }`}
              >
                360° Embed
              </button>
              <button
                type="button"
                onClick={() => setMode('interactive')}
                className={`px-3 py-1 rounded-md font-semibold transition-colors cursor-pointer ${
                  mode === 'interactive'
                    ? 'bg-stone-900 text-amber-300 dark:bg-amber-600 dark:text-stone-950'
                    : 'text-stone-600 dark:text-stone-300'
                }`}
              >
                Panorama Stage
              </button>
            </div>
          )}

          {onRequestVideoViewing && (
            <button
              type="button"
              onClick={onRequestVideoViewing}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-amber-500/40 bg-amber-500/10 hover:bg-amber-500/20 text-amber-700 dark:text-amber-300 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
            >
              <Video className="w-3.5 h-3.5" />
              <span>Book Live Agent Tour</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setIsFullscreen(!fullscreenView)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 hover:border-amber-500 text-stone-700 dark:text-stone-200 text-xs font-semibold cursor-pointer"
            title={fullscreenView ? 'Exit Fullscreen' : 'Fullscreen Tour'}
          >
            {fullscreenView ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
            <span>{fullscreenView ? 'Exit' : 'Fullscreen'}</span>
          </button>

          {fullscreenView && (
            <button
              type="button"
              onClick={() => setIsFullscreen(false)}
              className="p-2 rounded-lg text-stone-400 hover:text-white hover:bg-stone-800 cursor-pointer"
              aria-label="Close fullscreen tour"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Stage Viewport */}
      {mode === 'embed' && detectedEmbed ? (
        <div className="space-y-3">
          <div
            className={`relative w-full rounded-2xl overflow-hidden bg-stone-950 border border-stone-200 dark:border-stone-800 shadow-inner ${
              fullscreenView ? 'h-[72vh]' : 'aspect-[16/9]'
            }`}
          >
            <iframe
              src={detectedEmbed.embedUrl}
              title={`${property.title} 360 Virtual Tour`}
              className="w-full h-full border-0"
              allow="xr-spatial-tracking; vr; gyroscope; accelerometer; fullscreen; autoplay"
              allowFullScreen
              loading="lazy"
            />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-stone-500 dark:text-stone-400">
            <span className="inline-flex items-center gap-1.5">
              <Globe className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
              <span>If your browser restricts third-party embeds, launch the native 360° experience directly.</span>
            </span>
            <a
              href={detectedEmbed.rawUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-amber-700 dark:text-amber-400 font-semibold hover:underline"
            >
              <span>Open 360° Tour in New Tab</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          <div
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            className={`relative w-full rounded-2xl overflow-hidden bg-stone-950 border border-stone-800 select-none touch-none shadow-2xl ${
              isDragging ? 'cursor-grabbing' : 'cursor-grab'
            } ${fullscreenView ? 'h-[68vh]' : 'aspect-[16/9]'}`}
          >
            {/* Interactive Panoramic Backdrop */}
            {currentScene.imageUrl ? (
              <div
                className="absolute inset-0 transition-transform duration-150 ease-out"
                style={{
                  transform: `scale(${zoom}) translate3d(${panX * 0.45}%, ${panY * 0.45}%, 0)`
                }}
              >
                <img
                  src={currentScene.imageUrl}
                  alt={currentScene.title}
                  referrerPolicy="no-referrer"
                  draggable={false}
                  className="w-full h-full object-cover object-center pointer-events-none"
                />
              </div>
            ) : (
              <div className="w-full h-full flex flex-col items-center justify-center bg-gradient-to-br from-stone-900 via-stone-950 to-amber-950/30 text-stone-300 p-8 text-center">
                <Compass className="w-12 h-12 text-amber-400 mb-3" />
                <p className="font-serif text-xl font-bold text-white">{property.title}</p>
                <p className="text-xs text-stone-400 mt-1 max-w-md">
                  Interactive 360° architectural showcase ready for spatial walkthrough scheduling.
                </p>
              </div>
            )}

            <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-black/45 pointer-events-none" />

            {/* Top HUD: Scene Title & Compass Azimuth */}
            <div className="absolute top-3.5 left-3.5 right-3.5 flex items-center justify-between gap-2 pointer-events-none">
              <div className="bg-stone-950/80 backdrop-blur-md border border-white/15 rounded-xl px-3.5 py-2 text-white pointer-events-auto">
                <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-amber-400">
                  Interactive 360° Walkthrough
                </p>
                <p className="font-serif text-sm font-bold leading-snug">{currentScene.title}</p>
              </div>

              <div className="hidden sm:flex items-center gap-2 bg-stone-950/80 backdrop-blur-md border border-white/15 rounded-xl px-3 py-1.5 text-xs text-stone-200 font-mono tabular-nums">
                <Compass className="w-3.5 h-3.5 text-amber-400" />
                <span>{compassHeading}°</span>
                <span className="text-stone-500">·</span>
                <span>{zoom.toFixed(2)}x</span>
              </div>
            </div>

            {/* Interactive Feature Hotspots */}
            {hotspots.map(hs => {
              const isOpen = activeHotspotId === hs.id;
              return (
                <div
                  key={hs.id}
                  style={{
                    left: `calc(${hs.x}% + ${panX * 0.4}%)`,
                    top: `calc(${hs.y}% + ${panY * 0.35}%)`
                  }}
                  className="absolute -translate-x-1/2 -translate-y-1/2 z-10"
                  onPointerDown={(e) => e.stopPropagation()}
                >
                  <button
                    type="button"
                    onClick={() => setActiveHotspotId(isOpen ? null : hs.id)}
                    className={`group flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold backdrop-blur-md border transition-all cursor-pointer shadow-lg ${
                      isOpen
                        ? 'bg-amber-500 text-stone-950 border-amber-300 scale-105'
                        : 'bg-stone-950/80 text-white border-white/25 hover:border-amber-400'
                    }`}
                  >
                    <Sparkles className="w-3 h-3 shrink-0" />
                    <span className="whitespace-nowrap">{hs.label}</span>
                  </button>

                  {isOpen && (
                    <div className="mt-2 w-52 bg-stone-950/95 backdrop-blur-xl border border-amber-500/40 rounded-xl p-3 text-left text-white shadow-2xl">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-amber-400">
                        Featured Highlight
                      </p>
                      <p className="font-serif text-xs font-bold mt-0.5">{hs.label}</p>
                      <p className="text-[11px] text-stone-300 mt-1 leading-snug">
                        Part of {property.title} in {property.city}.
                      </p>
                    </div>
                  )}
                </div>
              );
            })}

            {/* Bottom Controls Bar */}
            <div
              onPointerDown={(e) => e.stopPropagation()}
              className="absolute bottom-3.5 left-3.5 right-3.5 flex flex-wrap items-center justify-between gap-2"
            >
              <div className="inline-flex items-center gap-1.5 bg-stone-950/80 backdrop-blur-md border border-white/15 rounded-lg px-3 py-1.5 text-[11px] text-stone-300">
                <MoveHorizontal className="w-3.5 h-3.5 text-amber-400" />
                <span>Drag view to explore room angle</span>
              </div>

              <div className="flex items-center gap-1.5 bg-stone-950/85 backdrop-blur-md border border-white/15 rounded-xl p-1">
                <button
                  type="button"
                  onClick={() => setAutoOrbit(prev => !prev)}
                  className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold cursor-pointer transition-colors ${
                    autoOrbit ? 'bg-amber-600 text-stone-950' : 'text-stone-200 hover:bg-stone-800'
                  }`}
                  title={autoOrbit ? 'Pause auto-orbit' : 'Start auto-orbit'}
                >
                  {autoOrbit ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
                  <span>{autoOrbit ? 'Auto' : 'Paused'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setZoom(z => Math.min(2.1, Number((z + 0.2).toFixed(2))))}
                  className="p-1.5 rounded-lg text-stone-200 hover:bg-stone-800 cursor-pointer"
                  title="Zoom In"
                >
                  <ZoomIn className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setZoom(z => Math.max(1.0, Number((z - 0.2).toFixed(2))))}
                  className="p-1.5 rounded-lg text-stone-200 hover:bg-stone-800 cursor-pointer"
                  title="Zoom Out"
                >
                  <ZoomOut className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={handleResetCamera}
                  className="p-1.5 rounded-lg text-stone-200 hover:bg-stone-800 cursor-pointer"
                  title="Reset View"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>

          {/* Room / Vantage Switcher Strip */}
          {scenes.length > 1 && (
            <div className="flex items-center gap-2.5 overflow-x-auto pb-1 scrollbar-none">
              {scenes.map((scene, idx) => {
                const isSelected = activeSceneIndex === idx;
                return (
                  <button
                    key={scene.id}
                    type="button"
                    onClick={() => {
                      setActiveSceneIndex(idx);
                      setPanX(0);
                      setPanY(0);
                      setActiveHotspotId(null);
                    }}
                    className={`flex items-center gap-2.5 p-1.5 pr-3 rounded-xl border text-left transition-all shrink-0 cursor-pointer ${
                      isSelected
                        ? 'bg-stone-900 text-white border-amber-500 dark:bg-amber-600/20 dark:border-amber-500'
                        : 'bg-stone-50 dark:bg-stone-800/80 border-stone-200 dark:border-stone-700 text-stone-700 dark:text-stone-300 hover:border-amber-500/60'
                    }`}
                  >
                    <img
                      src={scene.imageUrl}
                      alt={scene.title}
                      referrerPolicy="no-referrer"
                      className="w-12 h-9 rounded-lg object-cover shrink-0"
                    />
                    <div className="min-w-0 max-w-[140px]">
                      <p className="text-[10px] font-mono opacity-70">Stop 0{idx + 1}</p>
                      <p className="text-[11px] font-semibold truncate">{scene.title}</p>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );

  return (
    <>
      <section className="bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 p-6 sm:p-8 shadow-sm">
        {renderViewerStage(false)}
      </section>

      {isFullscreen &&
        createPortal(
          <div
            className="fixed inset-0 z-[120] bg-black/90 backdrop-blur-md flex items-center justify-center p-4 sm:p-6 overflow-y-auto"
            onClick={() => setIsFullscreen(false)}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="bg-stone-950 text-white border border-stone-800 rounded-2xl w-full max-w-6xl p-5 sm:p-6 shadow-2xl"
            >
              {renderViewerStage(true)}
            </div>
          </div>,
          document.body
        )}
    </>
  );
};
