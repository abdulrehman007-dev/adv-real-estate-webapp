import React, { useState, useEffect } from 'react';
import {
  Sparkles,
  Scale,
  KeyRound,
  Sofa,
  Compass,
  Plane,
  Check,
  Calendar,
  ArrowRight,
  Lock,
  CheckCircle2
} from 'lucide-react';
import { api } from '../lib/api.ts';
import { useAuth } from '../context/AuthContext.tsx';
import type { ConciergeRequest, ConciergeServiceId, Property } from '../types/index.ts';

export const CONCIERGE_SERVICES: Array<{
  id: ConciergeServiceId;
  label: string;
  tagline: string;
  icon: any;
}> = [
  {
    id: 'property_staging',
    label: 'Property Staging Consultation',
    tagline: 'Bespoke architectural interior styling & presentation briefing',
    icon: Sofa
  },
  {
    id: 'private_viewing',
    label: 'Private Viewing Arrangement',
    tagline: 'Chauffeured, NDA-protected private walkthrough with principal advisor',
    icon: KeyRound
  },
  {
    id: 'legal_review',
    label: 'Legal & Title Review',
    tagline: 'Confidential contract, escrow, and cross-border due diligence review',
    icon: Scale
  },
  {
    id: 'architectural_appraisal',
    label: 'Architectural Appraisal',
    tagline: 'Independent valuation, heritage inspection & structural survey',
    icon: Compass
  },
  {
    id: 'relocation_concierge',
    label: 'Relocation & Residency Concierge',
    tagline: 'White-glove settlement logistics, residency desk & utility setup',
    icon: Plane
  }
];

interface PropertyConciergePanelProps {
  property: Property;
  navigate: (path: string) => void;
  openLoginModal?: () => void;
}

export const PropertyConciergePanel: React.FC<PropertyConciergePanelProps> = ({
  property,
  navigate,
  openLoginModal
}) => {
  const { user } = useAuth();
  const [selectedServices, setSelectedServices] = useState<ConciergeServiceId[]>(['private_viewing']);
  const [preferredDate, setPreferredDate] = useState('');
  const [notes, setNotes] = useState('');
  const [existingRequest, setExistingRequest] = useState<ConciergeRequest | null>(null);
  const [loadingExisting, setLoadingExisting] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    if (!user || !property?.id) {
      setExistingRequest(null);
      return;
    }
    let active = true;
    setLoadingExisting(true);
    api
      .getPropertyConciergeRequest(property.id)
      .then(res => {
        if (!active) return;
        if (res.request) {
          setExistingRequest(res.request);
          setSelectedServices(res.request.services || ['private_viewing']);
          setPreferredDate(res.request.preferredDate || '');
          setNotes(res.request.notes || '');
        } else {
          setExistingRequest(null);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoadingExisting(false);
      });
    return () => {
      active = false;
    };
  }, [user?.id, property.id]);

  const toggleService = (id: ConciergeServiceId) => {
    setSelectedServices(prev =>
      prev.includes(id) ? prev.filter(item => item !== id) : [...prev, id]
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      openLoginModal?.();
      return;
    }
    if (selectedServices.length === 0) {
      setFeedback({ type: 'error', text: 'Please select at least one concierge service.' });
      return;
    }
    setSubmitting(true);
    setFeedback(null);
    try {
      const res = await api.submitConciergeRequest({
        propertyId: property.id,
        services: selectedServices,
        preferredDate: preferredDate || undefined,
        notes: notes.trim() || undefined
      });
      setExistingRequest(res.request);
      setFeedback({ type: 'success', text: res.message });
    } catch (err: any) {
      setFeedback({ type: 'error', text: err.message || 'Unable to submit concierge request.' });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 p-6 sm:p-8 shadow-sm space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-stone-100 dark:border-stone-800 pb-4">
        <div className="space-y-1">
          <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-amber-700 dark:text-amber-400 flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5" />
            <span>Private Client Desk</span>
          </p>
          <h3 className="font-serif text-xl sm:text-2xl font-bold text-stone-900 dark:text-white">
            White-Glove Concierge Services
          </h3>
          <p className="text-xs text-stone-500 dark:text-stone-400">
            Toggle optional bespoke services for {property.title} and track live fulfillment status in your Client Dashboard.
          </p>
        </div>

        {existingRequest && (
          <div className="flex items-center gap-2 shrink-0">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-amber-100 dark:bg-amber-950/60 border border-amber-300 dark:border-amber-700/60 text-amber-900 dark:text-amber-300 text-[11px] font-bold uppercase tracking-wider">
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>Status: {existingRequest.status.replace(/_/g, ' ')}</span>
            </span>
          </div>
        )}
      </div>

      {!user ? (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 opacity-85">
            {CONCIERGE_SERVICES.map(svc => {
              const Icon = svc.icon;
              return (
                <div
                  key={svc.id}
                  className="p-3.5 rounded-xl border border-stone-200 dark:border-stone-800 bg-stone-50 dark:bg-stone-950 flex items-start gap-3"
                >
                  <div className="w-8 h-8 rounded-lg bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-400 flex items-center justify-center shrink-0">
                    <Icon className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-stone-900 dark:text-white">{svc.label}</p>
                    <p className="text-[11px] text-stone-500 dark:text-stone-400 mt-0.5 leading-snug">
                      {svc.tagline}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
          <div className="p-4 rounded-xl bg-stone-50 dark:bg-stone-950 border border-stone-200 dark:border-stone-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 text-xs text-stone-700 dark:text-stone-300">
              <Lock className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
              <span>Sign in to toggle private concierge services and monitor live progress.</span>
            </div>
            <button
              type="button"
              onClick={() => openLoginModal?.()}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-stone-900 dark:bg-amber-600 hover:bg-stone-800 dark:hover:bg-amber-500 text-amber-300 dark:text-stone-950 text-xs font-bold uppercase tracking-wider cursor-pointer whitespace-nowrap shrink-0"
            >
              <span>Sign In to Request</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      ) : loadingExisting ? (
        <div className="py-8 flex items-center justify-center text-xs text-stone-500 gap-2">
          <div className="w-4 h-4 border-2 border-amber-600 border-t-transparent rounded-full animate-spin" />
          <span>Loading your concierge dossier...</span>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-5">
          {feedback && (
            <div
              className={`p-3.5 rounded-xl border text-xs flex flex-wrap items-center justify-between gap-2 ${
                feedback.type === 'success'
                  ? 'bg-emerald-50 dark:bg-emerald-950/35 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200'
                  : 'bg-red-50 dark:bg-red-950/35 border-red-200 dark:border-red-800 text-red-700 dark:text-red-300'
              }`}
            >
              <span>{feedback.text}</span>
              {feedback.type === 'success' && (
                <button
                  type="button"
                  onClick={() => navigate('/client?tab=concierge')}
                  className="inline-flex items-center gap-1 font-bold underline cursor-pointer shrink-0"
                >
                  <span>Track Status</span>
                  <ArrowRight className="w-3 h-3" />
                </button>
              )}
            </div>
          )}

          {/* Toggleable White-Glove Service Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {CONCIERGE_SERVICES.map(svc => {
              const Icon = svc.icon;
              const active = selectedServices.includes(svc.id);
              return (
                <button
                  key={svc.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => toggleService(svc.id)}
                  className={`text-left p-3.5 rounded-xl border transition-all cursor-pointer flex items-start justify-between gap-3 ${
                    active
                      ? 'bg-amber-50/80 dark:bg-amber-950/35 border-amber-500 dark:border-amber-600 shadow-sm'
                      : 'bg-stone-50 dark:bg-stone-950 border-stone-200 dark:border-stone-800 hover:border-stone-400 dark:hover:border-stone-600'
                  }`}
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <div
                      className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                        active
                          ? 'bg-amber-600 text-stone-950'
                          : 'bg-stone-200 dark:bg-stone-800 text-stone-600 dark:text-stone-300'
                      }`}
                    >
                      <Icon className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-stone-900 dark:text-white leading-snug">
                        {svc.label}
                      </p>
                      <p className="text-[11px] text-stone-500 dark:text-stone-400 mt-0.5 leading-snug">
                        {svc.tagline}
                      </p>
                    </div>
                  </div>
                  <div
                    className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 mt-0.5 ${
                      active
                        ? 'bg-amber-600 border-amber-600 text-stone-950'
                        : 'border-stone-300 dark:border-stone-600 bg-white dark:bg-stone-900'
                    }`}
                  >
                    {active && <Check className="w-3.5 h-3.5 stroke-[2.5]" />}
                  </div>
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <div>
              <label className="block font-semibold text-stone-700 dark:text-stone-300 mb-1 flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                <span>Preferred Date (Optional)</span>
              </label>
              <input
                type="date"
                value={preferredDate}
                onChange={(e) => setPreferredDate(e.target.value)}
                className="w-full px-3 py-2 bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-lg text-stone-900 dark:text-white focus:outline-none focus:border-amber-600"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block font-semibold text-stone-700 dark:text-stone-300 mb-1">
                Bespoke Instructions / Notes (Optional)
              </label>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="e.g., Requesting NDA dossier, staging designer quote, or counsel call..."
                className="w-full px-3 py-2 bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-lg text-stone-900 dark:text-white focus:outline-none focus:border-amber-600"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <span className="text-[11px] text-stone-500 dark:text-stone-400 tabular-nums">
              {selectedServices.length} white-glove {selectedServices.length === 1 ? 'service' : 'services'} selected
            </span>
            <div className="flex flex-wrap items-center gap-2.5">
              {existingRequest && (
                <button
                  type="button"
                  onClick={() => navigate('/client?tab=concierge')}
                  className="px-4 py-2.5 rounded-xl border border-stone-300 dark:border-stone-700 hover:border-amber-500 text-stone-800 dark:text-stone-200 text-xs font-semibold cursor-pointer whitespace-nowrap"
                >
                  View in Client Dashboard
                </button>
              )}
              <button
                type="submit"
                disabled={submitting || selectedServices.length === 0}
                className="btn-luxury inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-stone-900 hover:bg-stone-800 dark:bg-amber-600 dark:hover:bg-amber-500 text-amber-300 dark:text-stone-950 font-bold text-xs uppercase tracking-wider cursor-pointer shadow-md disabled:opacity-50 whitespace-nowrap"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>
                  {submitting
                    ? 'Dispatching...'
                    : existingRequest
                      ? 'Update Concierge Request'
                      : 'Request White-Glove Concierge'}
                </span>
              </button>
            </div>
          </div>
        </form>
      )}
    </div>
  );
};
