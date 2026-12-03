import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  BarChart3,
  Eye,
  MousePointerClick,
  Clock,
  RefreshCw,
  Trash2,
  TrendingUp,
  Calendar,
  Download
} from 'lucide-react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  LineChart,
  Line,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend
} from 'recharts';
import { api } from '../../lib/api.ts';
import { useCustomizer } from '../../context/CustomizerContext.tsx';
import type {
  SliderAnalyticsReport,
  SliderDateRangePreset,
  SliderSlideMetric
} from '../../types/index.ts';

interface AdminSliderAnalyticsTabProps {
  onNotify: (type: 'success' | 'error', message: string) => void;
  onOpenCustomizer?: () => void;
}

const DARK_TOOLTIP_STYLE = {
  backgroundColor: '#0c0a09',
  border: '1px solid #292524',
  borderRadius: '12px',
  color: '#f5f5f4',
  fontSize: '12px'
};

const LIGHT_TOOLTIP_STYLE = {
  backgroundColor: '#ffffff',
  border: '1px solid #e7e5e4',
  borderRadius: '12px',
  color: '#1c1917',
  fontSize: '12px'
};

const DATE_PRESETS: Array<{ id: SliderDateRangePreset; label: string }> = [
  { id: '7d', label: 'Last 7 Days' },
  { id: '14d', label: 'Last 14 Days' },
  { id: '30d', label: 'Last 30 Days' },
  { id: 'all', label: 'All Time' },
  { id: 'custom', label: 'Custom Range' }
];

function getIsoDateOffset(daysOffset: number): string {
  const dt = new Date(Date.now() + daysOffset * 86400000);
  return dt.toISOString().slice(0, 10);
}

export const AdminSliderAnalyticsTab: React.FC<AdminSliderAnalyticsTabProps> = ({
  onNotify,
  onOpenCustomizer
}) => {
  const { effectiveMode } = useCustomizer();
  const isDark = effectiveMode === 'dark';
  const tooltipStyle = isDark ? DARK_TOOLTIP_STYLE : LIGHT_TOOLTIP_STYLE;
  const gridStroke = isDark ? '#292524' : '#e7e5e4';
  const axisStroke = isDark ? '#78716c' : '#57534e';
  const todayIso = getIsoDateOffset(0);

  const [report, setReport] = useState<SliderAnalyticsReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [slideFilter, setSlideFilter] = useState<'all' | 'active'>('all');
  const [datePreset, setDatePreset] = useState<SliderDateRangePreset>('30d');
  const [customStartDate, setCustomStartDate] = useState<string>(() => getIsoDateOffset(-6));
  const [customEndDate, setCustomEndDate] = useState<string>(() => getIsoDateOffset(0));
  const [confirmReset, setConfirmReset] = useState(false);

  const loadAnalytics = useCallback(async () => {
    if (datePreset === 'custom' && (!customStartDate || !customEndDate)) {
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const data = await api.getSliderAnalytics(
        datePreset === 'custom'
          ? { range: 'custom', startDate: customStartDate, endDate: customEndDate }
          : { range: datePreset }
      );
      setReport(data);
    } catch (err: any) {
      setError(err?.message || 'Unable to load slider analytics.');
    } finally {
      setLoading(false);
    }
  }, [datePreset, customStartDate, customEndDate]);

  useEffect(() => {
    loadAnalytics();
  }, [loadAnalytics]);

  const handleReset = async () => {
    if (!confirmReset) {
      setConfirmReset(true);
      return;
    }
    try {
      await api.resetSliderAnalytics();
      setConfirmReset(false);
      await loadAnalytics();
      onNotify('success', 'Hero Showcase slider analytics cleared.');
    } catch (err: any) {
      onNotify('error', err?.message || 'Failed to reset slider analytics.');
    }
  };

  const handleExportCsv = () => {
    const rows = report?.trends || [];
    if (!report || rows.length === 0) {
      onNotify('error', 'No performance trend data available to export for the selected range.');
      return;
    }

    const csvEscape = (value: string | number): string => {
      const str = String(value ?? '');
      if (/[",\n\r]/.test(str)) {
        return `"${str.replace(/"/g, '""')}"`;
      }
      return str;
    };

    const headers = [
      'Date',
      'Impressions',
      'CTA Clicks',
      'CTR (%)',
      'Avg Dwell Time (s)',
      'Total Dwell Time (s)'
    ];

    const dataLines = rows.map(row => [
      csvEscape(row.date),
      csvEscape(row.impressionCount),
      csvEscape(row.clicks),
      csvEscape(Number(row.clickThroughRate || 0).toFixed(2)),
      csvEscape(Number(row.dwellTime || 0).toFixed(1)),
      csvEscape(Number(row.totalDwellSeconds || 0).toFixed(1))
    ].join(','));

    const summaryLine = [
      csvEscape('Total / Average'),
      csvEscape(summaryMetrics.totalImpressions),
      csvEscape(summaryMetrics.totalClicks),
      csvEscape(summaryMetrics.avgClickThroughRate.toFixed(2)),
      csvEscape(summaryMetrics.avgDwellTime.toFixed(1)),
      csvEscape(summaryMetrics.totalDwellSeconds.toFixed(1))
    ].join(',');

    const csvContent = '\uFEFF' + [headers.map(csvEscape).join(','), ...dataLines, summaryLine].join('\r\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `analytics-performance-${datePreset}-${todayIso}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);

    onNotify('success', `Exported ${rows.length}-day performance data to CSV.`);
  };

  const slides: SliderSlideMetric[] = useMemo(
    () => (report?.slides || []).filter(s => (slideFilter === 'active' ? s.active : true)),
    [report?.slides, slideFilter]
  );

  const summaryMetrics = useMemo(() => {
    if (slideFilter === 'all' && report?.totals) {
      const totalPrimary = slides.reduce((sum, s) => sum + s.primaryClicks, 0);
      const totalSecondary = slides.reduce((sum, s) => sum + s.secondaryClicks, 0);
      return {
        totalImpressions: report.totals.impressionCount,
        totalClicks: report.totals.clicks,
        totalPrimary,
        totalSecondary,
        avgClickThroughRate: report.totals.clickThroughRate,
        avgDwellTime: report.totals.dwellTime,
        totalDwellSeconds: report.totals.totalDwellSeconds
      };
    }

    const totalImpressions = slides.reduce((sum, s) => sum + s.impressionCount, 0);
    const totalClicks = slides.reduce((sum, s) => sum + s.clicks, 0);
    const totalPrimary = slides.reduce((sum, s) => sum + s.primaryClicks, 0);
    const totalSecondary = slides.reduce((sum, s) => sum + s.secondaryClicks, 0);
    const totalDwellSeconds = Number(slides.reduce((sum, s) => sum + s.totalDwellSeconds, 0).toFixed(1));
    const totalDwellSamples = slides.reduce((sum, s) => sum + s.dwellSamples, 0);
    const avgClickThroughRate = totalImpressions > 0 ? Number(((totalClicks / totalImpressions) * 100).toFixed(2)) : 0;
    const avgDwellTime = totalDwellSamples > 0 ? Number((totalDwellSeconds / totalDwellSamples).toFixed(1)) : 0;

    return {
      totalImpressions,
      totalClicks,
      totalPrimary,
      totalSecondary,
      avgClickThroughRate,
      avgDwellTime,
      totalDwellSeconds
    };
  }, [slides, slideFilter, report?.totals]);

  const slideChartData = slides.map((s, idx) => ({
    name: `Slide ${idx + 1}`,
    fullTitle: s.title,
    impressionCount: s.impressionCount,
    clicks: s.clicks,
    clickThroughRate: s.clickThroughRate,
    dwellTime: s.dwellTime
  }));

  const trendData = (report?.trends || []).map(t => ({
    ...t,
    label: t.date.slice(5)
  }));

  const rangeSummaryLabel = report?.range?.startDate && report?.range?.endDate
    ? `${report.range.startDate} to ${report.range.endDate}`
    : 'All Recorded History';

  return (
    <div className="space-y-6 text-xs">
      {/* Header Bar */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
        <div>
          <h2 className="font-serif text-2xl font-bold text-stone-900 dark:text-white">Slider Analytics &amp; Trends</h2>
          <p className="text-xs text-stone-600 dark:text-stone-400">
            Visualizing Hero Showcase <span className="font-mono text-stone-800 dark:text-stone-300">impressionCount</span>, <span className="font-mono text-stone-800 dark:text-stone-300">clickThroughRate</span>, and <span className="font-mono text-stone-800 dark:text-stone-300">dwellTime</span>.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center p-1 bg-white dark:bg-stone-950 border border-stone-200 dark:border-stone-800 rounded-lg">
            <button
              type="button"
              onClick={() => setSlideFilter('all')}
              className={`px-3 py-1 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                slideFilter === 'all' ? 'bg-amber-600 text-stone-950' : 'text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-white'
              }`}
            >
              All Slides
            </button>
            <button
              type="button"
              onClick={() => setSlideFilter('active')}
              className={`px-3 py-1 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                slideFilter === 'active' ? 'bg-amber-600 text-stone-950' : 'text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-white'
              }`}
            >
              Active Only
            </button>
          </div>

          <button
            type="button"
            onClick={loadAnalytics}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white hover:bg-stone-100 dark:bg-stone-950 dark:hover:bg-stone-800 border border-stone-200 dark:border-stone-800 text-stone-700 dark:text-stone-200 font-semibold cursor-pointer whitespace-nowrap shrink-0"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>

          <button
            type="button"
            onClick={handleExportCsv}
            disabled={loading || !report || trendData.length === 0}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-amber-600 hover:bg-amber-500 text-stone-950 font-bold cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-50 shadow-sm"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export to CSV</span>
          </button>

          {confirmReset ? (
            <div className="inline-flex items-center gap-1.5">
              <button
                type="button"
                onClick={handleReset}
                className="px-3 py-2 rounded-lg bg-red-600 hover:bg-red-500 text-white font-semibold cursor-pointer whitespace-nowrap shrink-0"
              >
                Confirm Reset
              </button>
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="px-3 py-2 rounded-lg bg-stone-200 dark:bg-stone-800 text-stone-800 dark:text-stone-300 cursor-pointer whitespace-nowrap shrink-0"
              >
                Cancel
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={handleReset}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white hover:bg-red-50 dark:bg-stone-950 dark:hover:bg-red-950/50 border border-stone-200 dark:border-stone-800 hover:border-red-300 dark:hover:border-red-800 text-red-600 dark:text-red-400 font-semibold cursor-pointer whitespace-nowrap shrink-0"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Reset Metrics</span>
            </button>
          )}
        </div>
      </div>

      {/* Date Range Picker Toolbar */}
      <div className="bg-white dark:bg-stone-950 p-4 rounded-2xl border border-stone-200 dark:border-stone-800 flex flex-col lg:flex-row lg:items-center justify-between gap-3 shadow-sm">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5 text-stone-500 dark:text-stone-400 pr-1">
            <Calendar className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
            <span className="font-semibold text-stone-800 dark:text-stone-300">Date Range:</span>
          </div>

          <div className="flex flex-wrap items-center gap-1 p-1 bg-stone-100 dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-lg">
            {DATE_PRESETS.map(preset => (
              <button
                key={preset.id}
                type="button"
                onClick={() => setDatePreset(preset.id)}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  datePreset === preset.id
                    ? 'bg-amber-600 text-stone-950'
                    : 'text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-white'
                }`}
              >
                {preset.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 tabular-nums">
          {datePreset === 'custom' ? (
            <div className="flex flex-wrap items-center gap-2">
              <label className="flex items-center gap-1.5 text-stone-600 dark:text-stone-400">
                <span>From</span>
                <input
                  type="date"
                  aria-label="Start date"
                  max={customEndDate || todayIso}
                  value={customStartDate}
                  onChange={(e) => setCustomStartDate(e.target.value)}
                  className="bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg px-2.5 py-1.5 text-stone-900 dark:text-white font-mono text-xs"
                />
              </label>
              <label className="flex items-center gap-1.5 text-stone-600 dark:text-stone-400">
                <span>To</span>
                <input
                  type="date"
                  aria-label="End date"
                  min={customStartDate}
                  max={todayIso}
                  value={customEndDate}
                  onChange={(e) => setCustomEndDate(e.target.value)}
                  className="bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg px-2.5 py-1.5 text-stone-900 dark:text-white font-mono text-xs"
                />
              </label>
            </div>
          ) : (
            <span className="text-[11px] font-mono text-stone-500 dark:text-stone-400">
              Window: <span className="text-stone-800 dark:text-stone-200">{rangeSummaryLabel}</span>
            </span>
          )}
        </div>
      </div>

      {/* Loading Skeleton */}
      {loading && !report && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {[1, 2, 3, 4].map(i => (
              <div key={i} className="h-24 rounded-2xl bg-white dark:bg-stone-950 border border-stone-200 dark:border-stone-800 animate-pulse" />
            ))}
          </div>
          <div className="h-72 rounded-2xl bg-white dark:bg-stone-950 border border-stone-200 dark:border-stone-800 animate-pulse" />
        </div>
      )}

      {/* Error State */}
      {error && (
        <div className="bg-red-50 dark:bg-red-950/30 border border-red-300 dark:border-red-800 rounded-2xl p-6 text-red-700 dark:text-red-200 flex items-center justify-between gap-4">
          <span>{error}</span>
          <button
            type="button"
            onClick={loadAnalytics}
            className="px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-500 text-white font-semibold cursor-pointer"
          >
            Retry
          </button>
        </div>
      )}

      {/* Populated State */}
      {report && (
        <>
          {/* KPI Summary Cards Across Selected Date Range */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 tabular-nums">
            <div className="bg-white dark:bg-stone-950 p-5 rounded-2xl border border-stone-200 dark:border-stone-800 space-y-1.5 shadow-sm">
              <div className="flex items-center justify-between text-stone-500 dark:text-stone-400">
                <span className="text-[11px] font-semibold uppercase tracking-wider">Total Impressions</span>
                <Eye className="w-4 h-4 text-amber-600 dark:text-amber-400" />
              </div>
              <p className="font-serif text-2xl font-bold text-stone-900 dark:text-white">
                {summaryMetrics.totalImpressions.toLocaleString()}
              </p>
              <p className="text-[10px] text-stone-500">
                {slides.length} slide{slides.length === 1 ? '' : 's'} · {rangeSummaryLabel}
              </p>
            </div>

            <div className="bg-white dark:bg-stone-950 p-5 rounded-2xl border border-stone-200 dark:border-stone-800 space-y-1.5 shadow-sm">
              <div className="flex items-center justify-between text-stone-500 dark:text-stone-400">
                <span className="text-[11px] font-semibold uppercase tracking-wider">Total CTA Clicks</span>
                <MousePointerClick className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              </div>
              <p className="font-serif text-2xl font-bold text-stone-900 dark:text-white">
                {summaryMetrics.totalClicks.toLocaleString()}
              </p>
              <p className="text-[10px] text-stone-500">
                {summaryMetrics.totalPrimary.toLocaleString()} primary · {summaryMetrics.totalSecondary.toLocaleString()} secondary
              </p>
            </div>

            <div className="bg-white dark:bg-stone-950 p-5 rounded-2xl border border-stone-200 dark:border-stone-800 space-y-1.5 shadow-sm">
              <div className="flex items-center justify-between text-stone-500 dark:text-stone-400">
                <span className="text-[11px] font-semibold uppercase tracking-wider">Average Click-Through Rate</span>
                <TrendingUp className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              </div>
              <p className="font-serif text-2xl font-bold text-emerald-600 dark:text-emerald-400">
                {summaryMetrics.avgClickThroughRate.toFixed(2)}%
              </p>
              <p className="text-[10px] text-stone-500">
                Avg. conversions per impression ({rangeSummaryLabel})
              </p>
            </div>

            <div className="bg-white dark:bg-stone-950 p-5 rounded-2xl border border-stone-200 dark:border-stone-800 space-y-1.5 shadow-sm">
              <div className="flex items-center justify-between text-stone-500 dark:text-stone-400">
                <span className="text-[11px] font-semibold uppercase tracking-wider">Total Average Dwell Time</span>
                <Clock className="w-4 h-4 text-amber-600 dark:text-amber-300" />
              </div>
              <p className="font-serif text-2xl font-bold text-amber-600 dark:text-amber-300">
                {summaryMetrics.avgDwellTime.toFixed(1)}s
              </p>
              <p className="text-[10px] text-stone-500">
                {summaryMetrics.totalDwellSeconds.toFixed(1)}s cumulative view ({rangeSummaryLabel})
              </p>
            </div>
          </div>

          {/* Recharts Trend Charts: Impression Count, Click-Through Rate, and Dwell Time */}
          <div className="space-y-6">
            {/* 1. Impression Count & CTA Clicks Trend Chart */}
            <div className="bg-white dark:bg-stone-950 p-6 rounded-2xl border border-stone-200 dark:border-stone-800 space-y-4 shadow-sm">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <h3 className="font-serif text-base font-bold text-stone-900 dark:text-white">
                    Impression Count Trend ({rangeSummaryLabel})
                  </h3>
                  <p className="text-[11px] text-stone-600 dark:text-stone-400">
                    Daily Hero Showcase impressions alongside recorded CTA engagement clicks.
                  </p>
                </div>
                <span className="text-[11px] font-mono text-amber-700 dark:text-amber-400 tabular-nums">
                  {summaryMetrics.totalImpressions.toLocaleString()} impressions
                </span>
              </div>

              {trendData.length === 0 ? (
                <div className="h-56 flex items-center justify-center border border-dashed border-stone-300 dark:border-stone-800 rounded-xl text-stone-500 dark:text-stone-400">
                  Visit the homepage Hero Showcase to populate daily impression trend points.
                </div>
              ) : (
                <div className="w-full h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={trendData} margin={{ top: 10, right: 18, left: 0, bottom: 0 }}>
                      <defs>
                        <linearGradient id="amberAreaGrad" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="#f59e0b" stopOpacity={0.4} />
                          <stop offset="95%" stopColor="#f59e0b" stopOpacity={0.02} />
                        </linearGradient>
                        <linearGradient id="emeraldAreaGrad" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="#10b981" stopOpacity={0.35} />
                          <stop offset="95%" stopColor="#10b981" stopOpacity={0.02} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} />
                      <XAxis dataKey="label" stroke={axisStroke} fontSize={11} />
                      <YAxis stroke={axisStroke} fontSize={11} allowDecimals={false} />
                      <Tooltip
                        contentStyle={tooltipStyle}
                        labelFormatter={(_label, payload) => payload?.[0]?.payload?.date || _label}
                      />
                      <Legend wrapperStyle={{ fontSize: '11px' }} />
                      <Area
                        type="monotone"
                        dataKey="impressionCount"
                        name="Impression Count"
                        stroke="#f59e0b"
                        strokeWidth={2}
                        fillOpacity={1}
                        fill="url(#amberAreaGrad)"
                      />
                      <Area
                        type="monotone"
                        dataKey="clicks"
                        name="CTA Clicks"
                        stroke="#10b981"
                        strokeWidth={2}
                        fillOpacity={1}
                        fill="url(#emeraldAreaGrad)"
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>

            {/* 2 & 3. Dedicated CTR % Trend and Average Dwell Time Trend Charts */}
            <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
              <div className="bg-white dark:bg-stone-950 p-6 rounded-2xl border border-stone-200 dark:border-stone-800 space-y-4 shadow-sm">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h3 className="font-serif text-base font-bold text-stone-900 dark:text-white">
                      Click-Through Rate Trend (%)
                    </h3>
                    <p className="text-[11px] text-stone-600 dark:text-stone-400">
                      Daily CTA conversion efficiency ({rangeSummaryLabel}).
                    </p>
                  </div>
                  <span className="text-xs font-mono font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
                    Avg {summaryMetrics.avgClickThroughRate.toFixed(2)}%
                  </span>
                </div>

                {trendData.length === 0 ? (
                  <div className="h-56 flex items-center justify-center border border-dashed border-stone-300 dark:border-stone-800 rounded-xl text-stone-500 dark:text-stone-400">
                    No CTR trend data recorded in this period.
                  </div>
                ) : (
                  <div className="w-full h-64">
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart data={trendData} margin={{ top: 10, right: 16, left: 0, bottom: 0 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} />
                        <XAxis dataKey="label" stroke={axisStroke} fontSize={11} />
                        <YAxis stroke={axisStroke} fontSize={11} unit="%" />
                        <Tooltip
                          contentStyle={tooltipStyle}
                          formatter={(val: any) => [`${Number(val).toFixed(2)}%`, 'Click-Through Rate']}
                          labelFormatter={(_label, payload) => payload?.[0]?.payload?.date || _label}
                        />
                        <Legend wrapperStyle={{ fontSize: '11px' }} />
                        <Line
                          type="monotone"
                          dataKey="clickThroughRate"
                          name="Click-Through Rate (%)"
                          stroke="#10b981"
                          strokeWidth={2.5}
                          dot={{ r: 2.5 }}
                          activeDot={{ r: 5 }}
                        />
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                )}
              </div>

              <div className="bg-white dark:bg-stone-950 p-6 rounded-2xl border border-stone-200 dark:border-stone-800 space-y-4 shadow-sm">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h3 className="font-serif text-base font-bold text-stone-900 dark:text-white">
                      Dwell Time Trend (Seconds)
                    </h3>
                    <p className="text-[11px] text-stone-600 dark:text-stone-400">
                      Average viewer attention duration per day ({rangeSummaryLabel}).
                    </p>
                  </div>
                  <span className="text-xs font-mono font-bold text-amber-600 dark:text-amber-300 tabular-nums">
                    Avg {summaryMetrics.avgDwellTime.toFixed(1)}s
                  </span>
                </div>

                {trendData.length === 0 ? (
                  <div className="h-56 flex items-center justify-center border border-dashed border-stone-300 dark:border-stone-800 rounded-xl text-stone-500 dark:text-stone-400">
                    No dwell time data recorded in this period.
                  </div>
                ) : (
                  <div className="w-full h-64">
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={trendData} margin={{ top: 10, right: 16, left: 0, bottom: 0 }}>
                        <defs>
                          <linearGradient id="dwellAreaGrad" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor="#d97706" stopOpacity={0.42} />
                            <stop offset="95%" stopColor="#d97706" stopOpacity={0.03} />
                          </linearGradient>
                        </defs>
                        <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} />
                        <XAxis dataKey="label" stroke={axisStroke} fontSize={11} />
                        <YAxis stroke={axisStroke} fontSize={11} unit="s" />
                        <Tooltip
                          contentStyle={tooltipStyle}
                          formatter={(val: any) => [`${Number(val).toFixed(1)}s`, 'Dwell Time']}
                          labelFormatter={(_label, payload) => payload?.[0]?.payload?.date || _label}
                        />
                        <Legend wrapperStyle={{ fontSize: '11px' }} />
                        <Area
                          type="monotone"
                          dataKey="dwellTime"
                          name="Avg. Dwell Time (s)"
                          stroke="#d97706"
                          strokeWidth={2.5}
                          fillOpacity={1}
                          fill="url(#dwellAreaGrad)"
                        />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                )}
              </div>
            </div>
          </div>

          {slides.length === 0 ? (
            <div className="bg-white dark:bg-stone-950 border border-stone-200 dark:border-stone-800 rounded-2xl p-10 text-center space-y-3 shadow-sm">
              <BarChart3 className="w-8 h-8 text-stone-400 dark:text-stone-600 mx-auto" />
              <h3 className="font-serif text-lg font-bold text-stone-900 dark:text-white">No Slider Data Matching Filter</h3>
              <p className="text-stone-600 dark:text-stone-400 max-w-md mx-auto">
                Publish active showcase slides in Website Customizer and view the homepage to record impressions, CTR, and dwell durations.
              </p>
              {onOpenCustomizer && (
                <button
                  type="button"
                  onClick={onOpenCustomizer}
                  className="px-4 py-2 rounded-lg bg-amber-600 text-stone-950 font-bold uppercase tracking-wider cursor-pointer"
                >
                  Open Website Customizer
                </button>
              )}
            </div>
          ) : (
            <>
              {/* Recharts Per-Slide Bar Charts */}
              <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
                <div className="bg-white dark:bg-stone-950 p-6 rounded-2xl border border-stone-200 dark:border-stone-800 space-y-4 shadow-sm">
                  <div>
                    <h3 className="font-serif text-base font-bold text-stone-900 dark:text-white">Impressions vs. Clicks per Slide</h3>
                    <p className="text-[11px] text-stone-600 dark:text-stone-400">
                      Grouped bar comparison across Hero slides ({rangeSummaryLabel}).
                    </p>
                  </div>
                  <div className="w-full h-72">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={slideChartData} margin={{ top: 10, right: 12, left: 0, bottom: 0 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} />
                        <XAxis dataKey="name" stroke={axisStroke} fontSize={11} />
                        <YAxis stroke={axisStroke} fontSize={11} />
                        <Tooltip
                          contentStyle={tooltipStyle}
                          labelFormatter={(label, payload) => payload?.[0]?.payload?.fullTitle || label}
                        />
                        <Legend wrapperStyle={{ fontSize: '11px' }} />
                        <Bar dataKey="impressionCount" name="Impressions" fill="#f59e0b" radius={[6, 6, 0, 0]} />
                        <Bar dataKey="clicks" name="CTA Clicks" fill="#10b981" radius={[6, 6, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                <div className="bg-white dark:bg-stone-950 p-6 rounded-2xl border border-stone-200 dark:border-stone-800 space-y-4 shadow-sm">
                  <div>
                    <h3 className="font-serif text-base font-bold text-stone-900 dark:text-white">CTR (%) &amp; Avg. Dwell Time (s) by Slide</h3>
                    <p className="text-[11px] text-stone-600 dark:text-stone-400">
                      Conversion efficiency and viewer attention per slide ({rangeSummaryLabel}).
                    </p>
                  </div>
                  <div className="w-full h-72">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={slideChartData} margin={{ top: 10, right: 12, left: 0, bottom: 0 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} />
                        <XAxis dataKey="name" stroke={axisStroke} fontSize={11} />
                        <YAxis stroke={axisStroke} fontSize={11} />
                        <Tooltip
                          contentStyle={tooltipStyle}
                          labelFormatter={(label, payload) => payload?.[0]?.payload?.fullTitle || label}
                        />
                        <Legend wrapperStyle={{ fontSize: '11px' }} />
                        <Bar dataKey="clickThroughRate" name="CTR (%)" fill="#10b981" radius={[6, 6, 0, 0]} />
                        <Bar dataKey="dwellTime" name="Avg. Dwell (s)" fill="#f59e0b" radius={[6, 6, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              </div>

              {/* Per-Slide Breakdown Table */}
              <div className="bg-white dark:bg-stone-950 rounded-2xl border border-stone-200 dark:border-stone-800 overflow-x-auto shadow-sm">
                <div className="p-4 border-b border-stone-200 dark:border-stone-800 flex items-center justify-between">
                  <h3 className="font-serif text-base font-bold text-stone-900 dark:text-white">Slide Engagement Breakdown</h3>
                  <span className="text-[11px] text-stone-600 dark:text-stone-400 tabular-nums">{slides.length} slide(s) · {rangeSummaryLabel}</span>
                </div>
                <table className="w-full text-left border-collapse min-w-[700px] tabular-nums">
                  <thead className="bg-stone-100 dark:bg-stone-900 text-stone-600 dark:text-stone-400 uppercase text-[10px] tracking-wider border-b border-stone-200 dark:border-stone-800">
                    <tr>
                      <th className="p-3.5">Slide</th>
                      <th className="p-3.5 text-right">Impressions</th>
                      <th className="p-3.5 text-right">CTA Clicks (P / S)</th>
                      <th className="p-3.5 text-right">CTR</th>
                      <th className="p-3.5 text-right">Avg. Dwell</th>
                      <th className="p-3.5 text-right">Total Dwell</th>
                      <th className="p-3.5 text-right">Last Event</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-200 dark:divide-stone-800">
                    {slides.map(sl => (
                      <tr key={sl.slideId} className="hover:bg-stone-50 dark:hover:bg-stone-900/60">
                        <td className="p-3.5">
                          <div className="flex items-center gap-3">
                            {sl.imageUrl ? (
                              <img
                                src={sl.imageUrl}
                                alt=""
                                referrerPolicy="no-referrer"
                                className="w-12 h-8 object-cover rounded border border-stone-200 dark:border-stone-800 shrink-0"
                              />
                            ) : (
                              <div className="w-12 h-8 rounded bg-stone-100 dark:bg-stone-900 border border-stone-200 dark:border-stone-800 shrink-0" />
                            )}
                            <div className="min-w-0">
                              <span className="font-semibold text-stone-900 dark:text-white block truncate max-w-[240px]">{sl.title}</span>
                              <span className="text-[10px] font-mono text-stone-500 dark:text-stone-400">
                                {sl.slideId} · {sl.active ? 'Active' : 'Archived'}
                              </span>
                            </div>
                          </div>
                        </td>
                        <td className="p-3.5 text-right font-mono font-bold text-stone-900 dark:text-white">
                          {sl.impressionCount.toLocaleString()}
                        </td>
                        <td className="p-3.5 text-right font-mono text-stone-700 dark:text-stone-300">
                          {sl.clicks.toLocaleString()}{' '}
                          <span className="text-stone-500">({sl.primaryClicks}/{sl.secondaryClicks})</span>
                        </td>
                        <td className="p-3.5 text-right font-mono font-bold text-emerald-600 dark:text-emerald-400">
                          {sl.clickThroughRate.toFixed(2)}%
                        </td>
                        <td className="p-3.5 text-right font-mono font-bold text-amber-600 dark:text-amber-300">
                          {sl.dwellTime.toFixed(1)}s
                        </td>
                        <td className="p-3.5 text-right font-mono text-stone-600 dark:text-stone-400">
                          {sl.totalDwellSeconds.toFixed(1)}s
                        </td>
                        <td className="p-3.5 text-right text-stone-500 dark:text-stone-400">
                          {sl.lastInteractedAt ? new Date(sl.lastInteractedAt).toLocaleString() : '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </>
      )}
    </div>
  );
};
