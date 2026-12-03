import React, { useState, useEffect, useCallback } from 'react';
import {
  Star,
  Send,
  CheckCircle2,
  Clock,
  XCircle,
  Trash2,
  Building2,
  Award
} from 'lucide-react';
import { api } from '../lib/api.ts';
import { useAuth } from '../context/AuthContext.tsx';
import type { Property, TestimonialItem } from '../types/index.ts';

interface ClientReviewsSectionProps {
  onNotify: (type: 'success' | 'error', text: string) => void;
}

export const ClientReviewsSection: React.FC<ClientReviewsSectionProps> = ({ onNotify }) => {
  const { user } = useAuth();

  const [myReviews, setMyReviews] = useState<TestimonialItem[]>([]);
  const [properties, setProperties] = useState<Property[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  // Submission Form State
  const [rating, setRating] = useState(5);
  const [quote, setQuote] = useState('');
  const [role, setRole] = useState('');
  const [location, setLocation] = useState('');
  const [transactionType, setTransactionType] = useState('Buyer');
  const [propertyId, setPropertyId] = useState('');
  const [confirmWithdrawId, setConfirmWithdrawId] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [revRes, propRes] = await Promise.all([
        api.getMyTestimonials(),
        api.getProperties({ limit: '50' }).catch(() => ({ properties: [] as Property[] }))
      ]);
      setMyReviews(revRes.testimonials || []);
      setProperties(propRes.properties || []);
    } catch (err: any) {
      onNotify('error', err?.message || 'Failed to load your reviews.');
    } finally {
      setLoading(false);
    }
  }, [onNotify]);

  useEffect(() => {
    if (user) loadData();
  }, [user?.id, loadData]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (quote.trim().length < 15) {
      onNotify('error', 'Please enter at least 15 characters describing your experience.');
      return;
    }

    setSubmitting(true);
    try {
      const selectedProp = properties.find(p => p.id === propertyId);
      const res = await api.submitClientTestimonial({
        quote: quote.trim(),
        rating,
        role: role.trim() || `${transactionType} Client`,
        location: location.trim(),
        transactionType,
        propertyId: selectedProp?.id,
        propertyTitle: selectedProp?.title,
        author: user?.name
      });
      onNotify('success', res.message || 'Review submitted for admin approval.');
      setQuote('');
      setRole('');
      setLocation('');
      setPropertyId('');
      setRating(5);
      await loadData();
    } catch (err: any) {
      onNotify('error', err?.message || 'Failed to submit review.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleWithdraw = async (id: string) => {
    if (confirmWithdrawId !== id) {
      setConfirmWithdrawId(id);
      return;
    }
    try {
      await api.deleteMyTestimonial(id);
      setConfirmWithdrawId(null);
      onNotify('success', 'Review removed.');
      await loadData();
    } catch (err: any) {
      onNotify('error', err?.message || 'Could not remove review.');
    }
  };

  const renderStatusLabel = (item: TestimonialItem) => {
    if (item.status === 'rejected') {
      return (
        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-red-600 dark:text-red-400">
          <XCircle className="w-3.5 h-3.5" />
          <span>Not Approved</span>
        </span>
      );
    }
    if (item.active !== false && item.status !== 'pending') {
      return (
        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
          <CheckCircle2 className="w-3.5 h-3.5" />
          <span>Approved &amp; Published on Homepage</span>
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-700 dark:text-amber-400">
        <Clock className="w-3.5 h-3.5" />
        <span>Pending Admin Approval</span>
      </span>
    );
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
      {/* Left: Submission Form */}
      <form
        onSubmit={handleSubmit}
        className="lg:col-span-5 bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 p-6 space-y-5 text-xs"
      >
        <div className="space-y-1 border-b border-stone-100 dark:border-stone-800 pb-4">
          <p className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-amber-700 dark:text-amber-400">
            <Award className="w-3.5 h-3.5" />
            <span>Client Reviews Showcase</span>
          </p>
          <h2 className="font-serif text-xl font-bold text-stone-900 dark:text-white">
            Share Your Experience
          </h2>
          <p className="text-stone-500 dark:text-stone-400 leading-relaxed">
            Your testimonial is reviewed by our editorial desk before publishing to the Homepage Client Reviews section.
          </p>
        </div>

        {/* Rating Picker */}
        <div className="space-y-1.5">
          <label className="block font-semibold text-stone-800 dark:text-stone-200">Overall Rating</label>
          <div className="flex items-center gap-1.5" role="radiogroup" aria-label="Experience rating">
            {[1, 2, 3, 4, 5].map(val => (
              <button
                key={val}
                type="button"
                role="radio"
                aria-checked={rating === val}
                aria-label={`${val} out of 5 stars`}
                onClick={() => setRating(val)}
                className="p-1.5 rounded-lg hover:bg-stone-100 dark:hover:bg-stone-800 transition-colors cursor-pointer"
              >
                <Star
                  className={`w-5 h-5 ${
                    val <= rating
                      ? 'fill-amber-400 text-amber-500'
                      : 'text-stone-300 dark:text-stone-700'
                  }`}
                />
              </button>
            ))}
            <span className="ml-2 font-mono text-stone-600 dark:text-stone-400 tabular-nums">
              {rating} / 5
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block font-semibold text-stone-800 dark:text-stone-200 mb-1">
              Engagement Type
            </label>
            <select
              value={transactionType}
              onChange={(e) => setTransactionType(e.target.value)}
              className="w-full px-3 py-2 bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-lg text-stone-900 dark:text-white"
            >
              <option value="Buyer">Property Buyer</option>
              <option value="Seller">Property Seller</option>
              <option value="Tenant">Executive Lease / Tenant</option>
              <option value="Advisory">Private Wealth Advisory</option>
            </select>
          </div>
          <div>
            <label className="block font-semibold text-stone-800 dark:text-stone-200 mb-1">
              City / Market
            </label>
            <input
              type="text"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder="e.g., Zurich & London"
              className="w-full px-3 py-2 bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-lg text-stone-900 dark:text-white"
            />
          </div>
        </div>

        <div>
          <label className="block font-semibold text-stone-800 dark:text-stone-200 mb-1">
            Role / Profile Title (Optional)
          </label>
          <input
            type="text"
            value={role}
            onChange={(e) => setRole(e.target.value)}
            placeholder="e.g., Managing Principal, Family Office"
            className="w-full px-3 py-2 bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-lg text-stone-900 dark:text-white"
          />
        </div>

        <div>
          <label className="block font-semibold text-stone-800 dark:text-stone-200 mb-1">
            Associated Residence / Asset (Optional)
          </label>
          <select
            value={propertyId}
            onChange={(e) => setPropertyId(e.target.value)}
            className="w-full px-3 py-2 bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-lg text-stone-900 dark:text-white"
          >
            <option value="">General Brokerage Experience</option>
            {properties.map(p => (
              <option key={p.id} value={p.id}>
                {p.title} ({p.city})
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block font-semibold text-stone-800 dark:text-stone-200 mb-1">
            Your Review *
          </label>
          <textarea
            rows={4}
            required
            minLength={15}
            maxLength={1000}
            value={quote}
            onChange={(e) => setQuote(e.target.value)}
            placeholder="Describe your acquisition, viewing, concierge, or advisory experience..."
            className="w-full px-3 py-2.5 bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-xl text-stone-900 dark:text-white resize-none"
          />
          <p className="text-[11px] text-stone-400 mt-1 tabular-nums">{quote.trim().length} / 1000 characters</p>
        </div>

        <button
          type="submit"
          disabled={submitting}
          className="w-full inline-flex items-center justify-center gap-2 bg-stone-900 dark:bg-amber-600 hover:bg-stone-800 dark:hover:bg-amber-500 text-amber-300 dark:text-stone-950 font-bold py-3 px-4 rounded-xl uppercase tracking-wider text-xs transition-colors cursor-pointer disabled:opacity-60"
        >
          <Send className="w-3.5 h-3.5" />
          <span>{submitting ? 'Submitting...' : 'Submit Review for Approval'}</span>
        </button>
      </form>

      {/* Right: Client's Submitted Reviews History */}
      <div className="lg:col-span-7 space-y-4">
        <div className="flex items-center justify-between border-b border-stone-200 dark:border-stone-800 pb-3">
          <div>
            <h3 className="font-serif text-xl font-bold text-stone-900 dark:text-white">
              My Submitted Reviews
            </h3>
            <p className="text-xs text-stone-500 dark:text-stone-400">
              Track moderation status and live homepage publication.
            </p>
          </div>
          <span className="text-xs font-mono text-stone-500 tabular-nums">
            {myReviews.length} {myReviews.length === 1 ? 'review' : 'reviews'}
          </span>
        </div>

        {loading ? (
          <div className="space-y-3">
            {[1, 2].map(i => (
              <div key={i} className="h-32 rounded-2xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 animate-pulse" />
            ))}
          </div>
        ) : myReviews.length === 0 ? (
          <div className="bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 p-10 text-center space-y-2">
            <Award className="w-8 h-8 text-stone-300 dark:text-stone-700 mx-auto" />
            <p className="font-serif text-base font-bold text-stone-900 dark:text-white">
              No Reviews Submitted Yet
            </p>
            <p className="text-xs text-stone-500 dark:text-stone-400 max-w-md mx-auto">
              Use the form to share feedback on your property search, private viewing, or closing journey.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {myReviews.map(item => (
              <article
                key={item.id}
                className="bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 p-5 space-y-3 text-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-3">
                    {renderStatusLabel(item)}
                    <span aria-hidden="true" className="text-stone-300 dark:text-stone-700">·</span>
                    <div className="flex items-center gap-0.5" aria-label={`Rated ${item.rating ?? 5} out of 5`}>
                      {[1, 2, 3, 4, 5].map(star => (
                        <Star
                          key={star}
                          className={`w-3.5 h-3.5 ${
                            star <= (item.rating ?? 5)
                              ? 'fill-amber-400 text-amber-500'
                              : 'text-stone-300 dark:text-stone-700'
                          }`}
                        />
                      ))}
                    </div>
                  </div>

                  {confirmWithdrawId === item.id ? (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleWithdraw(item.id)}
                        className="px-2.5 py-1 rounded bg-red-600 text-white font-semibold cursor-pointer"
                      >
                        Confirm Remove
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmWithdrawId(null)}
                        className="px-2 py-1 rounded bg-stone-200 dark:bg-stone-800 text-stone-700 dark:text-stone-300 cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => handleWithdraw(item.id)}
                      className="inline-flex items-center gap-1 text-stone-400 hover:text-red-600 dark:hover:text-red-400 cursor-pointer"
                      title="Remove review"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Remove</span>
                    </button>
                  )}
                </div>

                <blockquote className="text-sm text-stone-800 dark:text-stone-200 italic leading-relaxed">
                  &ldquo;{item.quote}&rdquo;
                </blockquote>

                <div className="flex flex-wrap items-center gap-2 text-[11px] text-stone-500 dark:text-stone-400 pt-2 border-t border-stone-100 dark:border-stone-800">
                  {item.propertyTitle && (
                    <span className="inline-flex items-center gap-1 text-stone-700 dark:text-stone-300 font-medium">
                      <Building2 className="w-3 h-3 text-amber-600 dark:text-amber-400" />
                      <span>{item.propertyTitle}</span>
                    </span>
                  )}
                  {item.propertyTitle && <span aria-hidden="true">·</span>}
                  <span>{[item.role, item.location].filter(Boolean).join(' · ')}</span>
                  {item.submittedAt && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">
                        Submitted {new Date(item.submittedAt).toLocaleDateString()}
                      </span>
                    </>
                  )}
                </div>

                {item.status === 'rejected' && item.rejectionReason && (
                  <p className="text-[11px] text-red-600 dark:text-red-400 pt-1">
                    Editorial note: {item.rejectionReason}
                  </p>
                )}
              </article>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
