import React, { useState, useEffect } from 'react';
import { Bell, Mail, PauseCircle, PlayCircle, Trash2, TrendingDown, ExternalLink, AlertCircle, CheckCircle2 } from 'lucide-react';
import { api } from '../lib/api.ts';
import { useCompany } from '../context/CompanyContext.tsx';
import type { PropertyPriceAlert } from '../types/index.ts';

interface ManageSubscriptionsSectionProps {
  navigate: (path: string) => void;
}

export const ManageSubscriptionsSection: React.FC<ManageSubscriptionsSectionProps> = ({ navigate }) => {
  const { formatPrice } = useCompany();
  const [alerts, setAlerts] = useState<PropertyPriceAlert[]>([]);
  const [smtpConfigured, setSmtpConfigured] = useState(false);
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const loadAlerts = async () => {
    setLoading(true);
    try {
      const res = await api.getPriceAlerts();
      setAlerts(res.alerts || []);
      setSmtpConfigured(!!res.smtpConfigured);
    } catch (err: any) {
      setFeedback({ type: 'error', text: err.message || 'Unable to load price alert subscriptions.' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAlerts();
  }, []);

  const handleToggleActive = async (alert: PropertyPriceAlert) => {
    setBusyId(alert.id);
    setFeedback(null);
    try {
      const res = await api.updatePriceAlert(alert.id, { active: !alert.active });
      setAlerts(prev => prev.map(item => (item.id === alert.id ? res.alert : item)));
      setFeedback({ type: 'success', text: res.message });
    } catch (err: any) {
      setFeedback({ type: 'error', text: err.message || 'Failed to update subscription.' });
    } finally {
      setBusyId(null);
    }
  };

  const handleUnsubscribe = async (alertId: string) => {
    setBusyId(alertId);
    setFeedback(null);
    try {
      const res = await api.deletePriceAlert(alertId);
      setAlerts(prev => prev.filter(item => item.id !== alertId));
      setFeedback({ type: 'success', text: res.message });
    } catch (err: any) {
      setFeedback({ type: 'error', text: err.message || 'Failed to unsubscribe.' });
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-serif text-xl font-bold text-stone-900 dark:text-white flex items-center gap-2">
            <Bell className="w-5 h-5 text-amber-600 dark:text-amber-400" />
            <span>Manage Subscriptions — Price Drop Alerts</span>
          </h2>
          <p className="text-xs text-stone-500 dark:text-stone-400 mt-1">
            Receive automated email notifications via SMTP whenever a subscribed listing lowers its asking price.
          </p>
        </div>

        <div
          className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border text-xs font-semibold whitespace-nowrap shrink-0 ${
            smtpConfigured
              ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300'
              : 'bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-800 text-amber-900 dark:text-amber-300'
          }`}
        >
          {smtpConfigured ? <CheckCircle2 className="w-3.5 h-3.5" /> : <AlertCircle className="w-3.5 h-3.5" />}
          <span>{smtpConfigured ? 'SMTP Email Delivery Active' : 'In-App Ready · SMTP Gateway Pending Setup'}</span>
        </div>
      </div>

      {feedback && (
        <div
          className={`p-3 rounded-xl border text-xs flex items-center justify-between ${
            feedback.type === 'success'
              ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200'
              : 'bg-red-50 dark:bg-red-950/40 border-red-200 dark:border-red-800 text-red-700 dark:text-red-300'
          }`}
        >
          <span>{feedback.text}</span>
          <button type="button" onClick={() => setFeedback(null)} className="underline ml-3 cursor-pointer">
            Dismiss
          </button>
        </div>
      )}

      {loading ? (
        <div className="space-y-3">
          {[1, 2].map(i => (
            <div key={i} className="h-28 bg-stone-200 dark:bg-stone-800 rounded-2xl animate-pulse" />
          ))}
        </div>
      ) : alerts.length === 0 ? (
        <div className="bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 p-12 text-center space-y-3">
          <TrendingDown className="w-10 h-10 text-stone-300 dark:text-stone-600 mx-auto" />
          <h3 className="font-serif text-lg font-bold text-stone-900 dark:text-white">
            No Active Price Drop Subscriptions
          </h3>
          <p className="text-xs text-stone-500 dark:text-stone-400 max-w-md mx-auto">
            Open any property detail page and click &ldquo;Price Drop Alert&rdquo; to subscribe to instant email notifications if the price decreases.
          </p>
          <button
            type="button"
            onClick={() => navigate('/properties')}
            className="bg-stone-900 dark:bg-amber-600 text-amber-300 dark:text-stone-950 px-5 py-2.5 rounded-lg text-xs font-bold uppercase tracking-wider cursor-pointer"
          >
            Browse Properties
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          {alerts.map(alert => {
            const current = alert.currentPrice ?? alert.baselinePrice;
            const dropped = current < alert.baselinePrice;
            const dropPct = dropped
              ? Math.max(1, Math.round(((alert.baselinePrice - current) / alert.baselinePrice) * 100))
              : 0;
            const isBusy = busyId === alert.id;

            return (
              <div
                key={alert.id}
                className="bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 p-5 shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-5"
              >
                <div className="flex items-start gap-4 min-w-0">
                  {alert.imageUrl ? (
                    <img
                      src={alert.imageUrl}
                      alt={alert.propertyTitle}
                      referrerPolicy="no-referrer"
                      className="w-24 h-20 rounded-xl object-cover shrink-0 border border-stone-200 dark:border-stone-700"
                    />
                  ) : (
                    <div className="w-24 h-20 rounded-xl bg-stone-100 dark:bg-stone-800 flex items-center justify-center shrink-0">
                      <Bell className="w-6 h-6 text-amber-600" />
                    </div>
                  )}

                  <div className="space-y-1.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-[11px]">
                      <span
                        className={`px-2 py-0.5 rounded font-bold uppercase tracking-wider ${
                          alert.active
                            ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300'
                            : 'bg-stone-200 dark:bg-stone-800 text-stone-700 dark:text-stone-300'
                        }`}
                      >
                        {alert.active ? 'Active' : 'Paused'}
                      </span>
                      {alert.propertyRef && (
                        <span className="font-mono text-stone-500 dark:text-stone-400">
                          Ref: {alert.propertyRef}
                        </span>
                      )}
                      {dropped && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 font-bold">
                          <TrendingDown className="w-3 h-3" />
                          <span>Dropped {dropPct}%</span>
                        </span>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => navigate(`/properties/${alert.propertySlug || alert.propertyId}`)}
                      className="font-serif text-base font-bold text-stone-900 dark:text-white hover:text-amber-700 dark:hover:text-amber-400 text-left cursor-pointer block truncate"
                    >
                      {alert.propertyTitle}
                    </button>

                    {(alert.city || alert.country) && (
                      <p className="text-xs text-stone-500 dark:text-stone-400">
                        {[alert.city, alert.country].filter(Boolean).join(', ')}
                      </p>
                    )}

                    <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-xs pt-0.5 tabular-nums">
                      <span>
                        <span className="text-stone-500 dark:text-stone-400">Subscribed at: </span>
                        <strong className="text-stone-800 dark:text-stone-200">
                          {formatPrice(alert.baselinePrice, undefined, alert.currency)}
                        </strong>
                      </span>
                      <span>
                        <span className="text-stone-500 dark:text-stone-400">Current price: </span>
                        <strong className={dropped ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-700 dark:text-amber-400'}>
                          {formatPrice(current, undefined, alert.currency)}
                        </strong>
                      </span>
                      <span className="inline-flex items-center gap-1 text-stone-500 dark:text-stone-400">
                        <Mail className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                        <span>{alert.email}</span>
                      </span>
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0 justify-end">
                  <button
                    type="button"
                    onClick={() => navigate(`/properties/${alert.propertySlug || alert.propertyId}`)}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-stone-100 dark:bg-stone-800 hover:bg-stone-200 dark:hover:bg-stone-700 text-stone-800 dark:text-stone-200 text-xs font-semibold cursor-pointer whitespace-nowrap"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>View</span>
                  </button>

                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => handleToggleActive(alert)}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-stone-300 dark:border-stone-700 hover:border-amber-500 text-stone-700 dark:text-stone-200 text-xs font-semibold cursor-pointer whitespace-nowrap disabled:opacity-50"
                  >
                    {alert.active ? (
                      <>
                        <PauseCircle className="w-3.5 h-3.5 text-amber-600" />
                        <span>Pause</span>
                      </>
                    ) : (
                      <>
                        <PlayCircle className="w-3.5 h-3.5 text-emerald-600" />
                        <span>Resume</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => handleUnsubscribe(alert.id)}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-red-200 dark:border-red-900/60 hover:bg-red-50 dark:hover:bg-red-950/40 text-red-700 dark:text-red-400 text-xs font-semibold cursor-pointer whitespace-nowrap disabled:opacity-50"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Unsubscribe</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
