import React, { useState } from 'react';
import {
  Sparkles,
  Calendar,
  ExternalLink,
  XCircle,
  Clock,
  CheckCircle2,
  ClipboardCheck,
  MessageSquare
} from 'lucide-react';
import { api } from '../lib/api.ts';
import { CONCIERGE_SERVICES } from './PropertyConciergePanel.tsx';
import type { ConciergeRequest, ConciergeRequestStatus } from '../types/index.ts';

interface ConciergeRequestsSectionProps {
  requests: ConciergeRequest[];
  navigate: (path: string) => void;
  onRefresh: () => Promise<void>;
  onNotify: (type: 'success' | 'error', text: string) => void;
}

const PROGRESS_STEPS: Array<{ key: ConciergeRequestStatus; label: string }> = [
  { key: 'requested', label: 'Requested' },
  { key: 'in_review', label: 'In Review' },
  { key: 'scheduled', label: 'Scheduled' },
  { key: 'in_progress', label: 'In Progress' },
  { key: 'completed', label: 'Completed' }
];

const STATUS_BADGE: Record<ConciergeRequestStatus, string> = {
  requested: 'bg-amber-100 text-amber-900 dark:bg-amber-950/60 dark:text-amber-300',
  in_review: 'bg-sky-100 text-sky-900 dark:bg-sky-950/60 dark:text-sky-300',
  scheduled: 'bg-indigo-100 text-indigo-900 dark:bg-indigo-950/60 dark:text-indigo-300',
  in_progress: 'bg-purple-100 text-purple-900 dark:bg-purple-950/60 dark:text-purple-300',
  completed: 'bg-emerald-100 text-emerald-900 dark:bg-emerald-950/60 dark:text-emerald-300',
  cancelled: 'bg-stone-200 text-stone-700 dark:bg-stone-800 dark:text-stone-400'
};

export const ConciergeRequestsSection: React.FC<ConciergeRequestsSectionProps> = ({
  requests,
  navigate,
  onRefresh,
  onNotify
}) => {
  const [cancellingId, setCancellingId] = useState<string | null>(null);

  const getServiceLabel = (id: string) =>
    CONCIERGE_SERVICES.find(s => s.id === id)?.label || id.replace(/_/g, ' ');

  const handleCancel = async (id: string) => {
    setCancellingId(id);
    try {
      const res = await api.cancelConciergeRequest(id);
      onNotify('success', res.message || 'Concierge request cancelled.');
      await onRefresh();
    } catch (err: any) {
      onNotify('error', err.message || 'Failed to cancel request.');
    } finally {
      setCancellingId(null);
    }
  };

  if (requests.length === 0) {
    return (
      <div className="bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 p-12 text-center space-y-4">
        <div className="w-12 h-12 rounded-2xl bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-400 flex items-center justify-center mx-auto">
          <Sparkles className="w-6 h-6" />
        </div>
        <h3 className="font-serif text-xl font-bold text-stone-900 dark:text-white">
          No White-Glove Concierge Requests Yet
        </h3>
        <p className="text-xs text-stone-500 dark:text-stone-400 max-w-md mx-auto leading-relaxed">
          Visit any property detail page to toggle optional concierge services such as staging consultations, private NDA viewings, or legal review.
        </p>
        <button
          type="button"
          onClick={() => navigate('/properties')}
          className="inline-flex items-center gap-2 bg-stone-900 dark:bg-amber-600 hover:bg-stone-800 text-amber-300 dark:text-stone-950 font-bold px-5 py-2.5 rounded-xl text-xs uppercase tracking-wider cursor-pointer"
        >
          <span>Explore Properties</span>
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-serif text-xl font-bold text-stone-900 dark:text-white">
            White-Glove Concierge Requests ({requests.length})
          </h2>
          <p className="text-xs text-stone-500 dark:text-stone-400">
            Track advisory coordination, scheduling, and fulfillment updates for your selected residences.
          </p>
        </div>
      </div>

      <div className="space-y-4">
        {requests.map(req => {
          const currentStepIdx = PROGRESS_STEPS.findIndex(s => s.key === req.status);
          const isCancelled = req.status === 'cancelled';

          return (
            <div
              key={req.id}
              className="bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 p-5 sm:p-6 shadow-sm space-y-5"
            >
              <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
                <div className="flex items-start gap-4 min-w-0">
                  {req.imageUrl && (
                    <img
                      src={req.imageUrl}
                      alt={req.propertyTitle}
                      referrerPolicy="no-referrer"
                      className="w-24 h-20 rounded-xl object-cover shrink-0 bg-stone-100 dark:bg-stone-800"
                    />
                  )}
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className={`px-2.5 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider ${STATUS_BADGE[req.status]}`}>
                        {req.status.replace(/_/g, ' ')}
                      </span>
                      {req.propertyRef && (
                        <span className="text-[11px] font-mono text-stone-500 dark:text-stone-400">
                          {req.propertyRef}
                        </span>
                      )}
                      {req.assignedAgentName && (
                        <span className="text-[11px] text-stone-500 dark:text-stone-400">
                          · Advisor: <strong className="text-stone-800 dark:text-stone-200">{req.assignedAgentName}</strong>
                        </span>
                      )}
                    </div>

                    <h3 className="font-serif text-lg font-bold text-stone-900 dark:text-white truncate">
                      {req.propertyTitle}
                    </h3>
                    {(req.city || req.country) && (
                      <p className="text-xs text-stone-500 dark:text-stone-400">
                        {[req.city, req.country].filter(Boolean).join(', ')}
                      </p>
                    )}

                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {req.services.map(svcId => (
                        <span
                          key={svcId}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-stone-100 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 text-[11px] font-medium text-stone-800 dark:text-stone-200"
                        >
                          <ClipboardCheck className="w-3 h-3 text-amber-600 dark:text-amber-400" />
                          <span>{getServiceLabel(svcId)}</span>
                        </span>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => navigate(`/properties/${req.propertySlug || req.propertyId}`)}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-stone-200 dark:border-stone-700 hover:border-amber-500 text-xs font-semibold text-stone-800 dark:text-stone-200 cursor-pointer whitespace-nowrap"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>Open Listing</span>
                  </button>
                  {req.status !== 'cancelled' && req.status !== 'completed' && (
                    <button
                      type="button"
                      disabled={cancellingId === req.id}
                      onClick={() => handleCancel(req.id)}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-red-200 dark:border-red-900/60 hover:bg-red-50 dark:hover:bg-red-950/30 text-xs font-semibold text-red-700 dark:text-red-400 cursor-pointer disabled:opacity-50 whitespace-nowrap"
                    >
                      <XCircle className="w-3.5 h-3.5" />
                      <span>{cancellingId === req.id ? 'Cancelling...' : 'Cancel'}</span>
                    </button>
                  )}
                </div>
              </div>

              {/* Status Tracking Pipeline */}
              {!isCancelled && (
                <div className="pt-2">
                  <div className="grid grid-cols-5 gap-2">
                    {PROGRESS_STEPS.map((step, idx) => {
                      const done = currentStepIdx >= idx;
                      const current = currentStepIdx === idx;
                      return (
                        <div key={step.key} className="space-y-1.5">
                          <div
                            className={`h-1.5 rounded-full transition-colors ${
                              done
                                ? 'bg-amber-500'
                                : 'bg-stone-200 dark:bg-stone-800'
                            }`}
                          />
                          <p
                            className={`text-[10px] font-semibold flex items-center gap-1 truncate ${
                              current
                                ? 'text-amber-700 dark:text-amber-400'
                                : done
                                  ? 'text-stone-800 dark:text-stone-200'
                                  : 'text-stone-400 dark:text-stone-600'
                            }`}
                          >
                            {done ? <CheckCircle2 className="w-3 h-3 shrink-0" /> : <Clock className="w-3 h-3 shrink-0" />}
                            <span className="truncate">{step.label}</span>
                          </p>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Notes & Metadata Footer */}
              <div className="pt-3 border-t border-stone-100 dark:border-stone-800 grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                <div className="space-y-1 text-stone-600 dark:text-stone-400">
                  {req.preferredDate && (
                    <p className="flex items-center gap-1.5">
                      <Calendar className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                      <span>Preferred Date: <strong className="text-stone-900 dark:text-stone-200">{req.preferredDate}</strong></span>
                    </p>
                  )}
                  {req.notes && (
                    <p>
                      <span className="font-semibold text-stone-700 dark:text-stone-300">Your Instructions:</span> {req.notes}
                    </p>
                  )}
                  <p className="text-[11px] text-stone-400 tabular-nums">
                    Updated {new Date(req.updatedAt).toLocaleString()}
                  </p>
                </div>

                {req.staffNotes && (
                  <div className="p-3 rounded-xl bg-amber-50/70 dark:bg-amber-950/25 border border-amber-200/80 dark:border-amber-800/60 text-stone-800 dark:text-stone-200">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-amber-800 dark:text-amber-400 flex items-center gap-1 mb-1">
                      <MessageSquare className="w-3 h-3" />
                      <span>Concierge Desk Update</span>
                    </p>
                    <p className="text-xs leading-relaxed">{req.staffNotes}</p>
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
