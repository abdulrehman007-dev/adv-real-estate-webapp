import React, { useState, useEffect, useCallback } from 'react';
import {
  Activity,
  Phone,
  Video,
  Calendar,
  Mail,
  MessageSquare,
  FileText,
  Sparkles,
  Search,
  RefreshCw,
  Send,
  Clock,
  CheckCircle2,
  UserCheck
} from 'lucide-react';
import { api } from '../../lib/api.ts';
import type { InquiryLead } from '../../types/index.ts';

interface ActivityEntry {
  id: string;
  type: string;
  summary: string;
  conductedByUserId: string;
  conductedByName: string;
  timestamp: string;
  outcome?: string;
  automated?: boolean;
  metadata?: Record<string, string | number | boolean>;
  leadId: string;
  leadName: string;
  leadEmail: string;
  leadStatus: string;
  leadPriority?: string;
  propertyId?: string;
  propertyTitle?: string;
  assignedToName?: string;
}

interface AgentActivityLogProps {
  leads: InquiryLead[];
  initialLeadId?: string;
  onActivitySaved?: () => void | Promise<void>;
}

const LOG_TYPES = [
  { id: 'call', label: 'Phone Call', icon: Phone },
  { id: 'video_call', label: 'Video Call', icon: Video },
  { id: 'meeting', label: 'In-Person Meeting', icon: Calendar },
  { id: 'email', label: 'Email Follow-Up', icon: Mail },
  { id: 'whatsapp', label: 'WhatsApp Message', icon: MessageSquare },
  { id: 'note', label: 'Internal Note', icon: FileText }
] as const;

const FILTER_GROUPS = [
  { id: 'all', label: 'All Activity' },
  { id: 'inquiry', label: 'Inquiries' },
  { id: 'call', label: 'Calls' },
  { id: 'meeting', label: 'Meetings' },
  { id: 'email', label: 'Emails' },
  { id: 'whatsapp', label: 'WhatsApp' },
  { id: 'note', label: 'Notes' },
  { id: 'status_change', label: 'Pipeline Updates' },
  { id: 'viewing', label: 'Viewings' }
];

function getTypeMeta(type: string): { label: string; icon: React.ComponentType<{ className?: string }>; tone: string } {
  switch (type) {
    case 'call':
      return { label: 'Phone Call', icon: Phone, tone: 'bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500/30' };
    case 'video_call':
      return { label: 'Video Call', icon: Video, tone: 'bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border-indigo-500/30' };
    case 'meeting':
      return { label: 'Meeting', icon: Calendar, tone: 'bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-500/30' };
    case 'email':
      return { label: 'Email', icon: Mail, tone: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30' };
    case 'whatsapp':
      return { label: 'WhatsApp', icon: MessageSquare, tone: 'bg-green-500/15 text-green-700 dark:text-green-300 border-green-500/30' };
    case 'inquiry':
      return { label: 'Buyer Inquiry', icon: Sparkles, tone: 'bg-amber-600/20 text-amber-800 dark:text-amber-300 border-amber-500/40' };
    case 'viewing':
      return { label: 'Viewing Event', icon: Calendar, tone: 'bg-purple-500/15 text-purple-700 dark:text-purple-300 border-purple-500/30' };
    case 'status_change':
      return { label: 'Pipeline Update', icon: UserCheck, tone: 'bg-stone-500/15 text-stone-700 dark:text-stone-300 border-stone-500/30' };
    case 'task':
      return { label: 'Follow-Up Task', icon: CheckCircle2, tone: 'bg-teal-500/15 text-teal-700 dark:text-teal-300 border-teal-500/30' };
    default:
      return { label: 'Note', icon: FileText, tone: 'bg-stone-500/15 text-stone-700 dark:text-stone-300 border-stone-500/30' };
  }
}

export const AgentActivityLog: React.FC<AgentActivityLogProps> = ({
  leads,
  initialLeadId = '',
  onActivitySaved
}) => {
  const [activities, setActivities] = useState<ActivityEntry[]>([]);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [leadFilter, setLeadFilter] = useState(initialLeadId);
  const [typeFilter, setTypeFilter] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');

  // Quick logger state
  const [logLeadId, setLogLeadId] = useState(initialLeadId || leads[0]?.id || '');
  const [logType, setLogType] = useState<(typeof LOG_TYPES)[number]['id']>('call');
  const [logSummary, setLogSummary] = useState('');
  const [logOutcome, setLogOutcome] = useState('');
  const [logNextFollowUp, setLogNextFollowUp] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [saveFeedback, setSaveFeedback] = useState('');

  useEffect(() => {
    if (initialLeadId) {
      setLeadFilter(initialLeadId);
      setLogLeadId(initialLeadId);
    } else if (!logLeadId && leads.length > 0) {
      setLogLeadId(leads[0].id);
    }
  }, [initialLeadId, leads]);

  const fetchActivityLog = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.getCrmActivityLog({
        leadId: leadFilter || undefined,
        type: typeFilter !== 'all' ? typeFilter : undefined,
        search: searchQuery.trim() || undefined,
        limit: 150
      });
      setActivities(res.activities || []);
      setCounts(res.counts || {});
      setTotal(res.total || 0);
    } catch (err: any) {
      setError(err?.message || 'Unable to load CRM activity log.');
    } finally {
      setLoading(false);
    }
  }, [leadFilter, typeFilter, searchQuery]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      fetchActivityLog();
    }, 180);
    return () => window.clearTimeout(timer);
  }, [fetchActivityLog]);

  const handleLogSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!logLeadId || !logSummary.trim()) return;
    setSubmitting(true);
    setSaveFeedback('');
    setError('');
    try {
      await api.recordLeadInteraction(logLeadId, {
        type: logType,
        summary: logSummary.trim(),
        outcome: logOutcome.trim() || undefined,
        nextFollowUpDate: logNextFollowUp || undefined
      });
      setLogSummary('');
      setLogOutcome('');
      setLogNextFollowUp('');
      setSaveFeedback('Interaction logged and lead timeline updated.');
      await fetchActivityLog();
      if (onActivitySaved) await onActivitySaved();
    } catch (err: any) {
      setError(err?.message || 'Failed to save interaction.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Left Column: Quick Follow-Up & Interaction Logger */}
      <div className="lg:col-span-4 bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 p-5 sm:p-6 space-y-4 shadow-sm lg:sticky lg:top-24">
        <div className="flex items-center justify-between border-b border-stone-100 dark:border-stone-800 pb-3">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-widest text-amber-700 dark:text-amber-400">
              CRM Interaction Entry
            </p>
            <h3 className="font-serif text-lg font-bold">Record Follow-Up</h3>
          </div>
          <Activity className="w-5 h-5 text-amber-600 dark:text-amber-400" />
        </div>

        {saveFeedback && (
          <div className="p-2.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200 text-xs flex items-center justify-between gap-2">
            <span>{saveFeedback}</span>
            <button type="button" onClick={() => setSaveFeedback('')} className="underline cursor-pointer shrink-0">
              Dismiss
            </button>
          </div>
        )}

        {leads.length === 0 ? (
          <p className="text-xs text-stone-500 dark:text-stone-400 py-4">
            No active leads assigned yet. New inquiries and scheduled viewings will appear here automatically.
          </p>
        ) : (
          <form onSubmit={handleLogSubmit} className="space-y-3.5 text-xs">
            <div>
              <label className="block font-semibold mb-1">Lead / Client *</label>
              <select
                required
                value={logLeadId}
                onChange={(e) => setLogLeadId(e.target.value)}
                className="w-full px-3 py-2 bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-lg"
              >
                {leads.map(lead => (
                  <option key={lead.id} value={lead.id}>
                    {lead.name} ({lead.status.replace(/_/g, ' ')})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block font-semibold mb-1.5">Channel</label>
              <div className="grid grid-cols-2 gap-1.5">
                {LOG_TYPES.map(item => {
                  const Icon = item.icon;
                  const active = logType === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setLogType(item.id)}
                      className={`px-2.5 py-2 rounded-lg border text-left flex items-center gap-1.5 font-medium transition-colors cursor-pointer whitespace-nowrap ${
                        active
                          ? 'bg-stone-900 text-amber-300 border-stone-900 dark:bg-amber-600 dark:text-stone-950 dark:border-amber-600 font-semibold'
                          : 'bg-stone-50 dark:bg-stone-800 border-stone-200 dark:border-stone-700 text-stone-700 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-700'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">{item.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <label className="block font-semibold mb-1">Interaction Summary &amp; Notes *</label>
              <textarea
                rows={4}
                required
                value={logSummary}
                onChange={(e) => setLogSummary(e.target.value)}
                placeholder="Key discussion points, client requirements, feedback from viewing..."
                className="w-full px-3 py-2 bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-lg resize-none"
              />
            </div>

            <div>
              <label className="block font-semibold mb-1">Outcome / Next Step (Optional)</label>
              <input
                type="text"
                value={logOutcome}
                onChange={(e) => setLogOutcome(e.target.value)}
                placeholder="e.g. Requested floor plans & private tour"
                className="w-full px-3 py-2 bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-lg"
              />
            </div>

            <div>
              <label className="block font-semibold mb-1">Schedule Next Follow-Up (Optional)</label>
              <input
                type="date"
                value={logNextFollowUp}
                onChange={(e) => setLogNextFollowUp(e.target.value)}
                className="w-full px-3 py-2 bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-lg"
              />
            </div>

            <button
              type="submit"
              disabled={submitting || !logLeadId || !logSummary.trim()}
              className="w-full inline-flex items-center justify-center gap-2 bg-stone-900 hover:bg-stone-800 dark:bg-amber-600 dark:hover:bg-amber-500 text-amber-300 dark:text-stone-950 font-bold py-2.5 px-4 rounded-xl uppercase tracking-wider text-xs transition-colors cursor-pointer disabled:opacity-50"
            >
              <Send className="w-3.5 h-3.5" />
              <span>{submitting ? 'Saving Activity...' : 'Log Interaction'}</span>
            </button>
          </form>
        )}
      </div>

      {/* Right Column: Unified Automated & Manual Activity Stream */}
      <div className="lg:col-span-8 space-y-4">
        <div className="bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 p-4 sm:p-5 space-y-4 shadow-sm">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="font-serif text-lg font-bold">Chronological CRM Activity Log</h3>
              <p className="text-xs text-stone-500 dark:text-stone-400 tabular-nums">
                Showing {activities.length} of {total} recorded lead interactions, inquiries, viewing events, and pipeline updates.
              </p>
            </div>
            <button
              type="button"
              onClick={fetchActivityLog}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-stone-200 dark:border-stone-700 text-xs font-semibold hover:bg-stone-50 dark:hover:bg-stone-800 cursor-pointer self-start sm:self-auto"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search by lead name, property, or summary..."
                className="w-full pl-9 pr-3 py-2 bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-lg"
              />
            </div>

            <select
              value={leadFilter}
              onChange={(e) => setLeadFilter(e.target.value)}
              className="w-full px-3 py-2 bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-lg"
            >
              <option value="">All Assigned Leads ({leads.length})</option>
              {leads.map(l => (
                <option key={l.id} value={l.id}>
                  {l.name} — {l.propertyTitle || l.email}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
            {FILTER_GROUPS.map(fg => {
              const count = fg.id === 'all' ? total : counts[fg.id] || 0;
              const active = typeFilter === fg.id;
              return (
                <button
                  key={fg.id}
                  type="button"
                  onClick={() => setTypeFilter(fg.id)}
                  className={`px-3 py-1.5 rounded-lg text-[11px] font-semibold border whitespace-nowrap transition-colors cursor-pointer tabular-nums ${
                    active
                      ? 'bg-stone-900 text-amber-300 border-stone-900 dark:bg-amber-600 dark:text-stone-950 dark:border-amber-600'
                      : 'bg-stone-50 dark:bg-stone-800 text-stone-600 dark:text-stone-300 border-stone-200 dark:border-stone-700 hover:bg-stone-100 dark:hover:bg-stone-700'
                  }`}
                >
                  {fg.label} ({count})
                </button>
              );
            })}
          </div>
        </div>

        {error && (
          <div className="p-3.5 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-xs text-red-700 dark:text-red-300">
            {error}
          </div>
        )}

        {loading ? (
          <div className="space-y-3">
            {[1, 2, 3, 4].map(i => (
              <div key={i} className="h-24 rounded-xl bg-stone-200/60 dark:bg-stone-800 animate-pulse" />
            ))}
          </div>
        ) : activities.length === 0 ? (
          <div className="bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 p-10 text-center space-y-2">
            <Activity className="w-8 h-8 text-stone-400 mx-auto" />
            <p className="font-serif text-base font-bold">No Matching Activity Entries</p>
            <p className="text-xs text-stone-500 dark:text-stone-400">
              Try clearing your filters or log a follow-up call, meeting, or note on the left.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {activities.map((entry, idx) => {
              const meta = getTypeMeta(entry.type);
              const Icon = meta.icon;
              const dt = new Date(entry.timestamp);
              const dateLabel = Number.isNaN(dt.getTime())
                ? entry.timestamp
                : dt.toLocaleString(undefined, {
                    year: 'numeric',
                    month: 'short',
                    day: 'numeric',
                    hour: '2-digit',
                    minute: '2-digit'
                  });

              return (
                <div
                  key={`${entry.leadId}-${entry.id}-${idx}`}
                  className="bg-white dark:bg-stone-900 rounded-xl border border-stone-200 dark:border-stone-800 p-4 sm:p-5 space-y-2.5 shadow-sm transition-all duration-200 hover:border-amber-500/50"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border text-[11px] font-semibold ${meta.tone}`}>
                        <Icon className="w-3 h-3 shrink-0" />
                        <span>{meta.label}</span>
                      </span>

                      <span className="text-xs font-bold text-stone-900 dark:text-white">
                        {entry.leadName}
                      </span>

                      <span className="text-[11px] font-mono text-stone-500 dark:text-stone-400 capitalize">
                        · {entry.leadStatus.replace(/_/g, ' ')}
                      </span>

                      {entry.automated && (
                        <span className="px-2 py-0.5 rounded-md bg-stone-100 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 text-[10px] font-mono uppercase tracking-wider text-stone-600 dark:text-stone-300">
                          Auto-Logged
                        </span>
                      )}
                    </div>

                    <div className="inline-flex items-center gap-1.5 text-[11px] text-stone-500 dark:text-stone-400 font-mono tabular-nums">
                      <Clock className="w-3 h-3" />
                      <span>{dateLabel}</span>
                    </div>
                  </div>

                  <p className="text-xs text-stone-700 dark:text-stone-200 leading-relaxed">
                    {entry.summary}
                  </p>

                  {entry.outcome && (
                    <div className="text-[11px] text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/40 rounded-lg px-3 py-1.5">
                      <span className="font-semibold">Outcome:</span> {entry.outcome}
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[11px] text-stone-500 dark:text-stone-400 border-t border-stone-100 dark:border-stone-800/80">
                    <span>
                      Conducted by <strong className="text-stone-700 dark:text-stone-200">{entry.conductedByName}</strong>
                      {entry.propertyTitle ? ` · ${entry.propertyTitle}` : ''}
                    </span>

                    <button
                      type="button"
                      onClick={() => {
                        setLogLeadId(entry.leadId);
                        setLeadFilter(entry.leadId);
                      }}
                      className="text-amber-700 dark:text-amber-400 font-semibold hover:underline cursor-pointer"
                    >
                      Filter / Follow up on {entry.leadName.split(' ')[0]}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
