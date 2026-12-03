import { Router, Request, Response } from 'express';
import rateLimit from 'express-rate-limit';
import { db } from '../db.ts';
import { authenticateToken, requirePermission, AuthenticatedRequest } from '../auth.ts';
import type {
  HeroSlideAnalytics,
  HeroSlideDailyStat,
  SliderAnalyticsReport,
  SliderDateRangePreset,
  SliderSlideMetric,
  SliderTrendPoint
} from '../../src/types/index.ts';

const router = Router();

export const sliderAnalyticsLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 180,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many analytics tracking requests.' }
});

const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
const FALLBACK_SLIDE_REGEX = /^fallback-slide-\d+$/;
const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const VALID_PRESETS = new Set<SliderDateRangePreset>(['7d', '14d', '30d', 'all', 'custom']);

export function isValidSlideId(slideId: unknown): slideId is string {
  if (typeof slideId !== 'string') return false;
  const trimmed = slideId.trim();
  if (!trimmed || trimmed.length > 64 || FORBIDDEN_KEYS.has(trimmed)) return false;
  const configuredSlides = db.get().customizerSettings.heroSlider || [];
  return configuredSlides.some(s => s.id === trimmed) || FALLBACK_SLIDE_REGEX.test(trimmed);
}

function isValidIsoDate(val: unknown): val is string {
  if (typeof val !== 'string' || !ISO_DATE_REGEX.test(val)) return false;
  const parsed = new Date(`${val}T00:00:00.000Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === val;
}

function shiftUtcDays(dateStr: string, deltaDays: number): string {
  const ms = Date.parse(`${dateStr}T00:00:00.000Z`) + deltaDays * 86400000;
  return new Date(ms).toISOString().slice(0, 10);
}

function enumerateDates(startDate: string, endDate: string, maxDays = 90): string[] {
  const result: string[] = [];
  let cursor = startDate;
  while (cursor <= endDate && result.length < maxDays) {
    result.push(cursor);
    cursor = shiftUtcDays(cursor, 1);
  }
  return result;
}

export interface SliderAnalyticsFilterOptions {
  preset?: SliderDateRangePreset;
  startDate?: string;
  endDate?: string;
}

export function buildSliderAnalyticsReport(options: SliderAnalyticsFilterOptions = {}): SliderAnalyticsReport {
  const data = db.get();
  const analyticsMap = data.heroSlideAnalytics || {};
  const trendsMap = data.heroSlideTrends || {};
  const configuredSlides = data.customizerSettings.heroSlider || [];
  const todayKey = new Date().toISOString().slice(0, 10);

  const preset: SliderDateRangePreset =
    options.preset && VALID_PRESETS.has(options.preset) ? options.preset : 'all';

  let resolvedStart: string | null = null;
  let resolvedEnd: string | null = null;

  if (preset === '7d') {
    resolvedEnd = todayKey;
    resolvedStart = shiftUtcDays(todayKey, -6);
  } else if (preset === '14d') {
    resolvedEnd = todayKey;
    resolvedStart = shiftUtcDays(todayKey, -13);
  } else if (preset === '30d') {
    resolvedEnd = todayKey;
    resolvedStart = shiftUtcDays(todayKey, -29);
  } else if (preset === 'custom' && options.startDate && options.endDate) {
    if (options.startDate <= options.endDate) {
      resolvedStart = options.startDate;
      resolvedEnd = options.endDate;
    } else {
      resolvedStart = options.endDate;
      resolvedEnd = options.startDate;
    }
  }

  const isDateFiltered = Boolean(resolvedStart && resolvedEnd);

  // Build effective per-slide stats map (either filtered by date range or full cumulative)
  const effectiveStatsMap: Record<string, HeroSlideAnalytics> = {};

  if (!isDateFiltered) {
    for (const [slideId, stat] of Object.entries(analyticsMap)) {
      if (!FORBIDDEN_KEYS.has(slideId)) {
        effectiveStatsMap[slideId] = stat;
      }
    }
  } else {
    const anyBucketHasBySlide = Object.values(trendsMap).some(
      b => b && b.bySlide && Object.keys(b.bySlide).length > 0
    );

    if (anyBucketHasBySlide) {
      for (const bucket of Object.values(trendsMap)) {
        if (!bucket || typeof bucket.date !== 'string') continue;
        if (bucket.date < resolvedStart! || bucket.date > resolvedEnd!) continue;
        if (!bucket.bySlide) continue;

        for (const [slideId, slideStat] of Object.entries(bucket.bySlide)) {
          if (FORBIDDEN_KEYS.has(slideId) || !slideStat) continue;
          const prev = effectiveStatsMap[slideId] || {
            slideId,
            impressions: 0,
            clicks: 0,
            primaryClicks: 0,
            secondaryClicks: 0,
            totalDwellMs: 0,
            dwellSamples: 0
          };
          prev.impressions += slideStat.impressions || 0;
          prev.clicks += slideStat.clicks || 0;
          prev.primaryClicks += slideStat.primaryClicks || 0;
          prev.secondaryClicks += slideStat.secondaryClicks || 0;
          prev.totalDwellMs += slideStat.totalDwellMs || 0;
          prev.dwellSamples += slideStat.dwellSamples || 0;
          if (
            slideStat.lastInteractedAt &&
            (!prev.lastInteractedAt || slideStat.lastInteractedAt > prev.lastInteractedAt)
          ) {
            prev.lastInteractedAt = slideStat.lastInteractedAt;
          }
          effectiveStatsMap[slideId] = prev;
        }
      }
    } else if (todayKey >= resolvedStart! && todayKey <= resolvedEnd!) {
      // Legacy fallback for records created before per-slide daily buckets existed
      for (const [slideId, stat] of Object.entries(analyticsMap)) {
        if (!FORBIDDEN_KEYS.has(slideId)) {
          effectiveStatsMap[slideId] = stat;
        }
      }
    }
  }

  const seenIds = new Set<string>();
  const slidesSummary: SliderSlideMetric[] = configuredSlides.map(slide => {
    seenIds.add(slide.id);
    const stat = effectiveStatsMap[slide.id];
    const impressions = stat?.impressions || 0;
    const clicks = stat?.clicks || 0;
    const primaryClicks = stat?.primaryClicks || 0;
    const secondaryClicks = stat?.secondaryClicks || 0;
    const totalDwellMs = stat?.totalDwellMs || 0;
    const dwellSamples = stat?.dwellSamples || 0;
    const ctrPercent = impressions > 0 ? Number(((clicks / impressions) * 100).toFixed(2)) : 0;
    const totalDwellSeconds = Number((totalDwellMs / 1000).toFixed(1));
    const avgDwellSeconds = dwellSamples > 0 ? Number((totalDwellMs / 1000 / dwellSamples).toFixed(1)) : 0;

    return {
      slideId: slide.id,
      title: slide.title,
      imageUrl: slide.imageUrl,
      active: slide.active,
      impressionCount: impressions,
      impressions,
      clicks,
      primaryClicks,
      secondaryClicks,
      clickThroughRate: ctrPercent,
      ctrPercent,
      dwellTime: avgDwellSeconds,
      totalDwellSeconds,
      avgDwellSeconds,
      dwellSamples,
      lastInteractedAt: stat?.lastInteractedAt
    };
  });

  for (const [slideId, stat] of Object.entries(effectiveStatsMap)) {
    if (seenIds.has(slideId) || FORBIDDEN_KEYS.has(slideId)) continue;
    const impressions = stat.impressions || 0;
    const clicks = stat.clicks || 0;
    const totalDwellMs = stat.totalDwellMs || 0;
    const dwellSamples = stat.dwellSamples || 0;
    const ctrPercent = impressions > 0 ? Number(((clicks / impressions) * 100).toFixed(2)) : 0;
    const totalDwellSeconds = Number((totalDwellMs / 1000).toFixed(1));
    const avgDwellSeconds = dwellSamples > 0 ? Number((totalDwellMs / 1000 / dwellSamples).toFixed(1)) : 0;

    slidesSummary.push({
      slideId,
      title: slideId.startsWith('fallback-slide-')
        ? `Default Showcase Slide #${slideId.replace('fallback-slide-', '')}`
        : `Archived Slide (${slideId})`,
      imageUrl: '',
      active: false,
      impressionCount: impressions,
      impressions,
      clicks,
      primaryClicks: stat.primaryClicks || 0,
      secondaryClicks: stat.secondaryClicks || 0,
      clickThroughRate: ctrPercent,
      ctrPercent,
      dwellTime: avgDwellSeconds,
      totalDwellSeconds,
      avgDwellSeconds,
      dwellSamples,
      lastInteractedAt: stat.lastInteractedAt
    });
  }

  const totalImpressions = slidesSummary.reduce((acc, s) => acc + s.impressions, 0);
  const totalClicks = slidesSummary.reduce((acc, s) => acc + s.clicks, 0);
  const totalDwellSec = slidesSummary.reduce((acc, s) => acc + s.totalDwellSeconds, 0);
  const totalDwellSamples = slidesSummary.reduce((acc, s) => acc + s.dwellSamples, 0);
  const overallCtr = totalImpressions > 0 ? Number(((totalClicks / totalImpressions) * 100).toFixed(2)) : 0;
  const overallAvgDwell = totalDwellSamples > 0 ? Number((totalDwellSec / totalDwellSamples).toFixed(1)) : 0;

  let trends: SliderTrendPoint[] = [];

  if (isDateFiltered) {
    const dates = enumerateDates(resolvedStart!, resolvedEnd!, 90);
    trends = dates.map(dateKey => {
      const bucket = trendsMap[dateKey];
      const imp = bucket?.impressions || 0;
      const clk = bucket?.clicks || 0;
      const dwellMs = bucket?.totalDwellMs || 0;
      const samples = bucket?.dwellSamples || 0;
      return {
        date: dateKey,
        impressionCount: imp,
        clicks: clk,
        clickThroughRate: imp > 0 ? Number(((clk / imp) * 100).toFixed(2)) : 0,
        dwellTime: samples > 0 ? Number((dwellMs / 1000 / samples).toFixed(1)) : 0,
        totalDwellSeconds: Number((dwellMs / 1000).toFixed(1))
      };
    });
  } else {
    trends = Object.values(trendsMap)
      .filter(t => t && typeof t.date === 'string')
      .sort((a, b) => a.date.localeCompare(b.date))
      .slice(-90)
      .map(t => {
        const imp = t.impressions || 0;
        const clk = t.clicks || 0;
        const dwellMs = t.totalDwellMs || 0;
        const samples = t.dwellSamples || 0;
        return {
          date: t.date,
          impressionCount: imp,
          clicks: clk,
          clickThroughRate: imp > 0 ? Number(((clk / imp) * 100).toFixed(2)) : 0,
          dwellTime: samples > 0 ? Number((dwellMs / 1000 / samples).toFixed(1)) : 0,
          totalDwellSeconds: Number((dwellMs / 1000).toFixed(1))
        };
      });

    if (trends.length === 0 && (totalImpressions > 0 || totalClicks > 0 || totalDwellSec > 0)) {
      trends = [
        {
          date: todayKey,
          impressionCount: totalImpressions,
          clicks: totalClicks,
          clickThroughRate: overallCtr,
          dwellTime: overallAvgDwell,
          totalDwellSeconds: Number(totalDwellSec.toFixed(1))
        }
      ];
    }
  }

  return {
    slides: slidesSummary,
    trends,
    range: {
      preset,
      startDate: resolvedStart,
      endDate: resolvedEnd
    },
    totals: {
      impressionCount: totalImpressions,
      impressions: totalImpressions,
      clicks: totalClicks,
      clickThroughRate: overallCtr,
      ctrPercent: overallCtr,
      dwellTime: overallAvgDwell,
      totalDwellSeconds: Number(totalDwellSec.toFixed(1)),
      avgDwellSeconds: overallAvgDwell
    }
  };
}

export function handleTrackSliderEvent(req: Request, res: Response): void {
  const { slideId, eventType, ctaType, dwellMs } = req.body || {};

  if (!isValidSlideId(slideId)) {
    res.status(400).json({ error: 'Invalid or unknown hero slideId.' });
    return;
  }

  if (eventType !== 'impression' && eventType !== 'click' && eventType !== 'dwell') {
    res.status(400).json({ error: 'Invalid eventType. Expected impression, click, or dwell.' });
    return;
  }

  if (eventType === 'click' && ctaType !== undefined && ctaType !== 'primary' && ctaType !== 'secondary') {
    res.status(400).json({ error: 'Invalid ctaType. Expected primary or secondary.' });
    return;
  }

  let validatedDwellMs = 0;
  if (eventType === 'dwell') {
    if (typeof dwellMs !== 'number' || !Number.isFinite(dwellMs) || dwellMs < 0) {
      res.status(400).json({ error: 'Invalid dwellMs duration.' });
      return;
    }
    if (dwellMs < 250) {
      res.json({ success: true, ignored: true });
      return;
    }
    validatedDwellMs = Math.min(Math.round(dwellMs), 300000);
  }

  const nowIso = new Date().toISOString();
  const todayKey = nowIso.slice(0, 10);

  db.update(d => {
    if (!d.heroSlideAnalytics || typeof d.heroSlideAnalytics !== 'object') {
      d.heroSlideAnalytics = {};
    }
    const existing: HeroSlideAnalytics = d.heroSlideAnalytics[slideId] || {
      slideId,
      impressions: 0,
      clicks: 0,
      primaryClicks: 0,
      secondaryClicks: 0,
      totalDwellMs: 0,
      dwellSamples: 0
    };

    if (eventType === 'impression') {
      existing.impressions += 1;
    } else if (eventType === 'click') {
      existing.clicks += 1;
      if (ctaType === 'secondary') {
        existing.secondaryClicks += 1;
      } else {
        existing.primaryClicks += 1;
      }
    } else if (eventType === 'dwell') {
      existing.totalDwellMs += validatedDwellMs;
      existing.dwellSamples += 1;
    }

    existing.lastInteractedAt = nowIso;
    d.heroSlideAnalytics[slideId] = existing;

    // Accumulate daily trend bucket + per-slide daily stats
    if (!d.heroSlideTrends || typeof d.heroSlideTrends !== 'object') {
      d.heroSlideTrends = {};
    }
    const trend = d.heroSlideTrends[todayKey] || {
      date: todayKey,
      impressions: 0,
      clicks: 0,
      totalDwellMs: 0,
      dwellSamples: 0,
      bySlide: {}
    };
    if (!trend.bySlide || typeof trend.bySlide !== 'object') {
      trend.bySlide = {};
    }

    const slideBucket: HeroSlideDailyStat = trend.bySlide[slideId] || {
      impressions: 0,
      clicks: 0,
      primaryClicks: 0,
      secondaryClicks: 0,
      totalDwellMs: 0,
      dwellSamples: 0
    };

    if (eventType === 'impression') {
      trend.impressions += 1;
      slideBucket.impressions += 1;
    } else if (eventType === 'click') {
      trend.clicks += 1;
      slideBucket.clicks += 1;
      if (ctaType === 'secondary') {
        slideBucket.secondaryClicks += 1;
      } else {
        slideBucket.primaryClicks += 1;
      }
    } else if (eventType === 'dwell') {
      trend.totalDwellMs += validatedDwellMs;
      trend.dwellSamples += 1;
      slideBucket.totalDwellMs += validatedDwellMs;
      slideBucket.dwellSamples += 1;
    }

    slideBucket.lastInteractedAt = nowIso;
    trend.bySlide[slideId] = slideBucket;
    d.heroSlideTrends[todayKey] = trend;
  });

  res.json({ success: true });
}

// PUBLIC: Track Hero Showcase slide impressions, clicks, and dwell time
router.post('/slider/track', sliderAnalyticsLimiter, handleTrackSliderEvent);

// ADMIN: Retrieve aggregated & per-slide metrics with optional date range filtering
router.get('/slider', authenticateToken, requirePermission('customizer', 'read'), (req: AuthenticatedRequest, res: Response): void => {
  const rawRange = typeof req.query.range === 'string' ? req.query.range.trim() : undefined;
  const rawStart = typeof req.query.startDate === 'string' ? req.query.startDate.trim() : undefined;
  const rawEnd = typeof req.query.endDate === 'string' ? req.query.endDate.trim() : undefined;

  if (rawRange && !VALID_PRESETS.has(rawRange as SliderDateRangePreset)) {
    res.status(400).json({ error: 'Invalid date range preset. Expected 7d, 14d, 30d, all, or custom.' });
    return;
  }

  if (rawStart !== undefined && !isValidIsoDate(rawStart)) {
    res.status(400).json({ error: 'Invalid startDate format. Expected YYYY-MM-DD.' });
    return;
  }

  if (rawEnd !== undefined && !isValidIsoDate(rawEnd)) {
    res.status(400).json({ error: 'Invalid endDate format. Expected YYYY-MM-DD.' });
    return;
  }

  const preset: SliderDateRangePreset =
    rawStart && rawEnd
      ? (rawRange as SliderDateRangePreset) || 'custom'
      : (rawRange as SliderDateRangePreset) || 'all';

  if (preset === 'custom' && (!rawStart || !rawEnd)) {
    res.status(400).json({ error: 'Both startDate and endDate are required for custom range.' });
    return;
  }

  res.json(
    buildSliderAnalyticsReport({
      preset,
      startDate: rawStart,
      endDate: rawEnd
    })
  );
});

// ADMIN: Reset slider analytics
router.delete('/slider', authenticateToken, requirePermission('customizer', 'manage'), (req: AuthenticatedRequest, res: Response): void => {
  const user = req.user!;
  db.update(d => {
    d.heroSlideAnalytics = {};
    d.heroSlideTrends = {};
  });
  db.logAudit(user.name, 'RESET_SLIDER_ANALYTICS', 'customizer', 'Cleared Hero Showcase slider impression, CTR, and dwell-time analytics', user.id);
  res.json({ success: true, message: 'Hero slider analytics reset successfully.' });
});

export default router;
