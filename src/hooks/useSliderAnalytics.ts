import { useEffect, useRef, useState, useCallback, RefObject } from 'react';
import { heroTrackingService } from '../services/heroTrackingService.ts';

export interface SlideSessionStats {
  impressionCount: number;
  clicks: number;
  clickThroughRate: number;
  dwellTime: number; // total active dwell in seconds for current session
}

interface UseSliderAnalyticsOptions {
  containerRef: RefObject<HTMLElement | null>;
  currentSlideId: string | null;
  trackingEnabled?: boolean;
}

/**
 * Custom React hook to track impressionCount, clickThroughRate, and dwellTime
 * per slide in the Hero Showcase Slider. Syncs events cleanly to /api/analytics/slider/track.
 */
export function useSliderAnalytics({
  containerRef,
  currentSlideId,
  trackingEnabled = true
}: UseSliderAnalyticsOptions) {
  const [isInViewport, setIsInViewport] = useState(true);
  const [sessionMetrics, setSessionMetrics] = useState<Record<string, SlideSessionStats>>({});

  const activeSlideIdRef = useRef<string | null>(null);
  const visibleStartTimeRef = useRef<number | null>(null);
  const accumulatedDwellRef = useRef<number>(0);

  // Observe whether Hero section is visible in viewport (>= 25% intersection)
  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;

    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (entry) {
          setIsInViewport(entry.isIntersecting && entry.intersectionRatio >= 0.25);
        }
      },
      { threshold: [0, 0.25, 0.5] }
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, [containerRef]);

  const flushDwell = useCallback(
    (slideId: string | null) => {
      if (!slideId || !trackingEnabled) return;
      let totalMs = accumulatedDwellRef.current;
      if (visibleStartTimeRef.current !== null) {
        totalMs += performance.now() - visibleStartTimeRef.current;
        visibleStartTimeRef.current = null;
      }
      accumulatedDwellRef.current = 0;

      if (totalMs >= 300) {
        const clampedMs = Math.min(Math.round(totalMs), 300000);
        heroTrackingService.trackDwell(slideId, clampedMs);

        setSessionMetrics(prev => {
          const cur = prev[slideId] || {
            impressionCount: 0,
            clicks: 0,
            clickThroughRate: 0,
            dwellTime: 0
          };
          return {
            ...prev,
            [slideId]: {
              ...cur,
              dwellTime: Number((cur.dwellTime + clampedMs / 1000).toFixed(1))
            }
          };
        });
      }
    },
    [trackingEnabled]
  );

  // Pause/resume dwell accumulation when viewport visibility changes
  useEffect(() => {
    if (!trackingEnabled || !currentSlideId) return;
    const docVisible = typeof document === 'undefined' || document.visibilityState === 'visible';
    if (isInViewport && docVisible) {
      if (visibleStartTimeRef.current === null) {
        visibleStartTimeRef.current = performance.now();
      }
    } else if (visibleStartTimeRef.current !== null) {
      accumulatedDwellRef.current += performance.now() - visibleStartTimeRef.current;
      visibleStartTimeRef.current = null;
    }
  }, [isInViewport, trackingEnabled, currentSlideId]);

  // Track slide impressions & dwell windows when slide changes or unmounts
  useEffect(() => {
    if (!currentSlideId || !trackingEnabled) return;

    const prevId = activeSlideIdRef.current;
    if (prevId && prevId !== currentSlideId) {
      flushDwell(prevId);
    }

    activeSlideIdRef.current = currentSlideId;
    accumulatedDwellRef.current = 0;
    const docVisible = typeof document === 'undefined' || document.visibilityState === 'visible';
    visibleStartTimeRef.current = isInViewport && docVisible ? performance.now() : null;

    const recorded = heroTrackingService.trackImpression(currentSlideId);
    if (recorded) {
      setSessionMetrics(prev => {
        const cur = prev[currentSlideId] || {
          impressionCount: 0,
          clicks: 0,
          clickThroughRate: 0,
          dwellTime: 0
        };
        const nextImpressions = cur.impressionCount + 1;
        return {
          ...prev,
          [currentSlideId]: {
            ...cur,
            impressionCount: nextImpressions,
            clickThroughRate: nextImpressions > 0 ? Number(((cur.clicks / nextImpressions) * 100).toFixed(2)) : 0
          }
        };
      });
    }

    return () => {
      flushDwell(currentSlideId);
    };
  }, [currentSlideId, trackingEnabled, flushDwell]);

  // Pause dwell accumulation on hidden tabs and flush on pagehide
  useEffect(() => {
    if (typeof document === 'undefined' || !trackingEnabled) return;

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        if (visibleStartTimeRef.current !== null) {
          accumulatedDwellRef.current += performance.now() - visibleStartTimeRef.current;
          visibleStartTimeRef.current = null;
        }
      } else if (document.visibilityState === 'visible' && isInViewport) {
        if (visibleStartTimeRef.current === null && activeSlideIdRef.current) {
          visibleStartTimeRef.current = performance.now();
        }
      }
    };

    const handlePageHide = () => {
      flushDwell(activeSlideIdRef.current);
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('pagehide', handlePageHide);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('pagehide', handlePageHide);
    };
  }, [flushDwell, trackingEnabled, isInViewport]);

  const trackClick = useCallback(
    (ctaType: 'primary' | 'secondary' = 'primary', slideIdOverride?: string) => {
      const targetId = slideIdOverride || activeSlideIdRef.current || currentSlideId;
      if (!targetId || !trackingEnabled) return;

      heroTrackingService.trackClick(targetId, ctaType);
      flushDwell(targetId);

      setSessionMetrics(prev => {
        const cur = prev[targetId] || {
          impressionCount: 1,
          clicks: 0,
          clickThroughRate: 0,
          dwellTime: 0
        };
        const nextClicks = cur.clicks + 1;
        const denom = Math.max(1, cur.impressionCount);
        return {
          ...prev,
          [targetId]: {
            ...cur,
            clicks: nextClicks,
            clickThroughRate: Number(((nextClicks / denom) * 100).toFixed(2))
          }
        };
      });
    },
    [currentSlideId, trackingEnabled, flushDwell]
  );

  return {
    trackClick,
    flushDwell,
    sessionMetrics,
    isInViewport
  };
}
