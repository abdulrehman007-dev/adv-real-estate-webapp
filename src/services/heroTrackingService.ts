import { api } from '../lib/api.ts';

/**
 * Dedicated Hero Showcase Slider tracking service.
 * Captures slide impressions, CTA click-through events, and active visible dwell durations
 * while preventing duplicate counting from rapid React StrictMode remounts or out-of-viewport scrolling.
 */
class HeroTrackingService {
  private lastImpression: { slideId: string; timestamp: number } | null = null;

  trackImpression(slideId: string): boolean {
    if (!slideId) return false;
    const now = Date.now();
    if (
      this.lastImpression &&
      this.lastImpression.slideId === slideId &&
      now - this.lastImpression.timestamp < 800
    ) {
      return false;
    }
    this.lastImpression = { slideId, timestamp: now };
    api.trackSliderEvent({ slideId, eventType: 'impression' });
    return true;
  }

  trackClick(slideId: string, ctaType: 'primary' | 'secondary' = 'primary'): void {
    if (!slideId) return;
    api.trackSliderEvent({
      slideId,
      eventType: 'click',
      ctaType
    });
  }

  trackDwell(slideId: string, dwellMs: number): void {
    if (!slideId || !Number.isFinite(dwellMs) || dwellMs < 300) return;
    api.trackSliderEvent({
      slideId,
      eventType: 'dwell',
      dwellMs: Math.min(Math.round(dwellMs), 300000)
    });
  }
}

export const heroTrackingService = new HeroTrackingService();
