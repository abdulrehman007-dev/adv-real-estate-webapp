import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  Quote,
  Plus,
  Pencil,
  Trash2,
  ArrowUp,
  ArrowDown,
  Star,
  Eye,
  EyeOff,
  Search,
  Check,
  X
} from 'lucide-react';
import { api } from '../../lib/api.ts';
import { useCustomizer } from '../../context/CustomizerContext.tsx';
import type { TestimonialItem } from '../../types/index.ts';

interface AdminTestimonialsManagerProps {
  onNotify: (type: 'success' | 'error', message: string) => void;
  onRefresh?: () => Promise<void>;
}

interface TestimonialFormState {
  quote: string;
  author: string;
  role: string;
  location: string;
  rating: number;
  active: boolean;
}

const EMPTY_FORM: TestimonialFormState = {
  quote: '',
  author: '',
  role: '',
  location: '',
  rating: 5,
  active: true
};

export const AdminTestimonialsManager: React.FC<AdminTestimonialsManagerProps> = ({
  onNotify,
  onRefresh
}) => {
  const { refreshCustomizer } = useCustomizer();

  const [testimonials, setTestimonials] = useState<TestimonialItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [searchQuery, setSearchQuery] = useState('');
  const [visibilityFilter, setVisibilityFilter] = useState<'all' | 'pending' | 'visible' | 'hidden' | 'rejected'>('all');
  const [rejectDraftId, setRejectDraftId] = useState<string | null>(null);
  const [rejectReasonText, setRejectReasonText] = useState('');

  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [confirmBulkDelete, setConfirmBulkDelete] = useState(false);
  const selectAllRef = useRef<HTMLInputElement | null>(null);

  const [showAddForm, setShowAddForm] = useState(false);
  const [newForm, setNewForm] = useState<TestimonialFormState>({ ...EMPTY_FORM });

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editForm, setEditForm] = useState<TestimonialFormState>({ ...EMPTY_FORM });

  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const loadTestimonials = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.getTestimonials();
      setTestimonials(res.testimonials || []);
    } catch (err: any) {
      onNotify('error', err?.message || 'Failed to load testimonials.');
    } finally {
      setLoading(false);
    }
  }, [onNotify]);

  useEffect(() => {
    loadTestimonials();
  }, [loadTestimonials]);

  // Prune any selected IDs that no longer exist
  useEffect(() => {
    const validIds = new Set(testimonials.map(t => t.id));
    setSelectedIds(prev => {
      const next = prev.filter(id => validIds.has(id));
      return next.length === prev.length ? prev : next;
    });
  }, [testimonials]);

  const syncLiveSite = async () => {
    await Promise.all([refreshCustomizer(), onRefresh ? onRefresh() : Promise.resolve()]);
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newForm.quote.trim() || !newForm.author.trim()) {
      onNotify('error', 'Please enter both the testimonial quote and client author name.');
      return;
    }

    setSaving(true);
    try {
      const res = await api.createTestimonial({
        quote: newForm.quote.trim(),
        author: newForm.author.trim(),
        role: newForm.role.trim(),
        location: newForm.location.trim(),
        rating: newForm.rating,
        active: newForm.active
      });
      setTestimonials(res.testimonials || []);
      setNewForm({ ...EMPTY_FORM });
      setShowAddForm(false);
      await syncLiveSite();
      onNotify('success', 'Testimonial added and published live.');
    } catch (err: any) {
      onNotify('error', err?.message || 'Failed to create testimonial.');
    } finally {
      setSaving(false);
    }
  };

  const startEditing = (item: TestimonialItem) => {
    setEditingId(item.id);
    setEditForm({
      quote: item.quote,
      author: item.author,
      role: item.role || '',
      location: item.location || '',
      rating: item.rating ?? 5,
      active: item.active !== false
    });
    setConfirmDeleteId(null);
  };

  const handleSaveEdit = async (id: string) => {
    if (!editForm.quote.trim() || !editForm.author.trim()) {
      onNotify('error', 'Quote and author name cannot be empty.');
      return;
    }

    setSaving(true);
    try {
      const res = await api.updateTestimonial(id, {
        quote: editForm.quote.trim(),
        author: editForm.author.trim(),
        role: editForm.role.trim(),
        location: editForm.location.trim(),
        rating: editForm.rating,
        active: editForm.active
      });
      setTestimonials(res.testimonials || []);
      setEditingId(null);
      await syncLiveSite();
      onNotify('success', 'Testimonial updated and published live.');
    } catch (err: any) {
      onNotify('error', err?.message || 'Failed to update testimonial.');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (item: TestimonialItem) => {
    try {
      const res = await api.updateTestimonial(item.id, { active: item.active === false });
      setTestimonials(res.testimonials || []);
      await syncLiveSite();
      onNotify('success', `Testimonial ${item.active === false ? 'shown' : 'hidden'} on live site.`);
    } catch (err: any) {
      onNotify('error', err?.message || 'Failed to update visibility.');
    }
  };

  const handleMove = async (index: number, direction: -1 | 1) => {
    const targetIdx = index + direction;
    if (targetIdx < 0 || targetIdx >= testimonials.length) return;
    const copy = [...testimonials];
    const [moved] = copy.splice(index, 1);
    copy.splice(targetIdx, 0, moved);
    setTestimonials(copy);

    try {
      const res = await api.reorderTestimonials(copy.map(t => t.id));
      setTestimonials(res.testimonials || copy);
      await syncLiveSite();
    } catch (err: any) {
      onNotify('error', err?.message || 'Failed to reorder testimonials.');
      await loadTestimonials();
    }
  };

  const handleDelete = async (id: string) => {
    if (confirmDeleteId !== id) {
      setConfirmDeleteId(id);
      return;
    }
    setSaving(true);
    try {
      const res = await api.deleteTestimonial(id);
      setTestimonials(res.testimonials || []);
      setConfirmDeleteId(null);
      setSelectedIds(prev => prev.filter(sid => sid !== id));
      await syncLiveSite();
      onNotify('success', 'Testimonial removed from live site.');
    } catch (err: any) {
      onNotify('error', err?.message || 'Failed to delete testimonial.');
    } finally {
      setSaving(false);
    }
  };

  const handleModerate = async (item: TestimonialItem, decision: 'approved' | 'rejected', reason?: string) => {
    setSaving(true);
    try {
      const res = await api.moderateTestimonial(item.id, decision, reason);
      setTestimonials(res.testimonials || []);
      setRejectDraftId(null);
      setRejectReasonText('');
      await syncLiveSite();
      onNotify(
        'success',
        decision === 'approved'
          ? `Approved and published review by ${item.author}.`
          : `Marked review by ${item.author} as rejected.`
      );
    } catch (err: any) {
      onNotify('error', err?.message || 'Moderation action failed.');
    } finally {
      setSaving(false);
    }
  };

  const filtered = testimonials.filter(t => {
    if (visibilityFilter === 'pending' && t.status !== 'pending') return false;
    if (visibilityFilter === 'rejected' && t.status !== 'rejected') return false;
    if (visibilityFilter === 'visible' && (t.active === false || t.status === 'pending' || t.status === 'rejected')) return false;
    if (visibilityFilter === 'hidden' && t.active !== false) return false;
    if (searchQuery.trim()) {
      const q = searchQuery.trim().toLowerCase();
      return (
        (t.quote || '').toLowerCase().includes(q) ||
        (t.author || '').toLowerCase().includes(q) ||
        (t.role || '').toLowerCase().includes(q) ||
        (t.location || '').toLowerCase().includes(q) ||
        (t.propertyTitle || '').toLowerCase().includes(q)
      );
    }
    return true;
  });

  const filteredIds = filtered.map(t => t.id);
  const selectedIdSet = new Set(selectedIds);
  const selectedInFilteredCount = filteredIds.filter(id => selectedIdSet.has(id)).length;
  const allFilteredSelected = filtered.length > 0 && selectedInFilteredCount === filtered.length;
  const someFilteredSelected = selectedInFilteredCount > 0 && !allFilteredSelected;

  useEffect(() => {
    if (selectAllRef.current) {
      selectAllRef.current.indeterminate = someFilteredSelected;
    }
  }, [someFilteredSelected]);

  const toggleSelectOne = (id: string) => {
    setConfirmBulkDelete(false);
    setSelectedIds(prev => (prev.includes(id) ? prev.filter(item => item !== id) : [...prev, id]));
  };

  const toggleSelectAllFiltered = () => {
    setConfirmBulkDelete(false);
    if (allFilteredSelected) {
      const removeSet = new Set(filteredIds);
      setSelectedIds(prev => prev.filter(id => !removeSet.has(id)));
    } else {
      setSelectedIds(prev => Array.from(new Set([...prev, ...filteredIds])));
    }
  };

  const handleBulkStatus = async (active?: boolean) => {
    if (selectedIds.length === 0) return;
    setSaving(true);
    setConfirmBulkDelete(false);
    try {
      const res = await api.bulkUpdateTestimonialsStatus(selectedIds, active);
      setTestimonials(res.testimonials || []);
      await syncLiveSite();
      const actionMsg =
        active === true
          ? `Published ${res.updatedCount} testimonial(s).`
          : active === false
            ? `Unpublished ${res.updatedCount} testimonial(s).`
            : `Toggled publish status for ${res.updatedCount} testimonial(s).`;
      onNotify('success', actionMsg);
    } catch (err: any) {
      onNotify('error', err?.message || 'Failed to update selected testimonials.');
    } finally {
      setSaving(false);
    }
  };

  const handleBulkDelete = async () => {
    if (selectedIds.length === 0) return;
    if (!confirmBulkDelete) {
      setConfirmBulkDelete(true);
      return;
    }
    setSaving(true);
    try {
      const res = await api.bulkDeleteTestimonials(selectedIds);
      setTestimonials(res.testimonials || []);
      setSelectedIds([]);
      setConfirmBulkDelete(false);
      await syncLiveSite();
      onNotify('success', `Deleted ${res.deletedCount} selected testimonial(s).`);
    } catch (err: any) {
      onNotify('error', err?.message || 'Failed to delete selected testimonials.');
    } finally {
      setSaving(false);
    }
  };

  const renderRatingSelector = (value: number, onChange: (rating: number) => void) => (
    <div className="flex items-center gap-1" role="radiogroup" aria-label="Star rating">
      {[1, 2, 3, 4, 5].map(star => (
        <button
          key={star}
          type="button"
          onClick={() => onChange(star)}
          className="p-1 rounded hover:bg-stone-200 dark:hover:bg-stone-800 transition-colors cursor-pointer"
          aria-label={`${star} star${star > 1 ? 's' : ''}`}
          aria-checked={value === star}
          role="radio"
        >
          <Star
            className={`w-4 h-4 ${
              star <= value ? 'fill-amber-400 text-amber-600 dark:text-amber-400' : 'text-stone-600'
            }`}
          />
        </button>
      ))}
      <span className="ml-1.5 text-[11px] font-mono text-stone-600 dark:text-stone-400 tabular-nums">{value}/5</span>
    </div>
  );

  const activeCount = testimonials.filter(t => t.active !== false && t.status !== 'pending' && t.status !== 'rejected').length;
  const pendingCount = testimonials.filter(t => t.status === 'pending').length;

  return (
    <div className="space-y-6 text-xs">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-serif text-2xl font-bold text-stone-900 dark:text-white">Client Reviews &amp; Testimonials Approval</h2>
          <p className="text-xs text-stone-600 dark:text-stone-400">
            Review client-submitted experiences, approve or decline submissions, and manage the Homepage Client Reviews showcase.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setShowAddForm(prev => !prev);
            setEditingId(null);
          }}
          className="inline-flex items-center gap-2 px-5 py-2.5 bg-amber-600 hover:bg-amber-500 text-stone-950 font-bold rounded-xl uppercase tracking-wider cursor-pointer shrink-0 shadow-lg"
        >
          {showAddForm ? <X className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
          <span>{showAddForm ? 'Close Form' : 'Add Testimonial'}</span>
        </button>
      </div>

      {/* Summary, Select All & Search Controls */}
      <div className="bg-white dark:bg-stone-950 p-4 rounded-2xl border border-stone-200 dark:border-stone-800 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3 tabular-nums">
          {filtered.length > 0 && (
            <label className="inline-flex items-center gap-2 pr-2 border-r border-stone-200 dark:border-stone-800 cursor-pointer text-stone-800 dark:text-stone-200 font-semibold select-none">
              <input
                ref={selectAllRef}
                type="checkbox"
                checked={allFilteredSelected}
                onChange={toggleSelectAllFiltered}
                aria-label="Select all visible testimonials"
                className="w-4 h-4 rounded accent-amber-500 cursor-pointer"
              />
              <span>Select All</span>
            </label>
          )}

          <span className="text-stone-700 dark:text-stone-300 font-semibold">
            {testimonials.length} Total · <span className="text-emerald-700 dark:text-emerald-400">{activeCount} Live</span>
            {pendingCount > 0 && (
              <>
                {' '}· <span className="text-amber-700 dark:text-amber-400">{pendingCount} Pending</span>
              </>
            )}
          </span>

          <div className="flex flex-wrap items-center p-1 bg-stone-50 dark:bg-stone-900 rounded-lg border border-stone-200 dark:border-stone-800 gap-0.5">
            {(
              [
                { id: 'all', label: 'All' },
                { id: 'pending', label: `Pending (${pendingCount})` },
                { id: 'visible', label: 'Live' },
                { id: 'hidden', label: 'Hidden' },
                { id: 'rejected', label: 'Rejected' }
              ] as const
            ).map(mode => (
              <button
                key={mode.id}
                type="button"
                onClick={() => setVisibilityFilter(mode.id)}
                className={`px-3 py-1 rounded-md font-semibold cursor-pointer whitespace-nowrap shrink-0 ${
                  visibilityFilter === mode.id
                    ? 'bg-amber-600 text-stone-950'
                    : 'text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-white'
                }`}
              >
                {mode.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center gap-2 w-full lg:w-auto">
          {(searchQuery.trim() || visibilityFilter !== 'all') && (
            <span className="text-[11px] font-medium text-stone-500 dark:text-stone-400 whitespace-nowrap tabular-nums">
              Showing {filtered.length} of {testimonials.length}
            </span>
          )}
          <div className="relative w-full lg:w-80">
            <Search className="w-3.5 h-3.5 text-stone-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              aria-label="Filter testimonials by client name or quote content"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by client name or quote..."
              className="w-full bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg pl-9 pr-8 py-2 text-stone-900 dark:text-white placeholder:text-stone-500 focus:outline-none focus:border-amber-600"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear testimonials search"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-0.5 rounded text-stone-400 hover:text-stone-700 dark:hover:text-stone-200 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Bulk Action Toolbar */}
      {selectedIds.length > 0 && (
        <div
          role="region"
          aria-label="Bulk testimonial actions"
          className="bg-white dark:bg-stone-950 border border-amber-600/50 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-lg"
        >
          <div className="flex items-center gap-3 tabular-nums">
            <span className="font-semibold text-amber-700 dark:text-amber-300">
              {selectedIds.length} testimonial{selectedIds.length === 1 ? '' : 's'} selected
            </span>
            <button
              type="button"
              onClick={() => {
                setSelectedIds([]);
                setConfirmBulkDelete(false);
              }}
              className="text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-white underline cursor-pointer"
            >
              Clear selection
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={saving}
              onClick={() => handleBulkStatus(true)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-emerald-100 dark:bg-emerald-950 hover:bg-emerald-200 dark:hover:bg-emerald-900/80 border border-emerald-800/70 text-emerald-800 dark:text-emerald-300 font-semibold cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              <Eye className="w-3.5 h-3.5" />
              <span>Publish</span>
            </button>

            <button
              type="button"
              disabled={saving}
              onClick={() => handleBulkStatus(false)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-stone-50 dark:bg-stone-900 hover:bg-stone-200 dark:hover:bg-stone-800 border border-stone-300 dark:border-stone-700 text-stone-800 dark:text-stone-200 font-semibold cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              <EyeOff className="w-3.5 h-3.5" />
              <span>Unpublish</span>
            </button>

            <button
              type="button"
              disabled={saving}
              onClick={() => handleBulkStatus(undefined)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-amber-600/20 hover:bg-amber-600/30 border border-amber-500/40 text-amber-700 dark:text-amber-300 font-semibold cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              <span>Toggle Publish Status</span>
            </button>

            {confirmBulkDelete ? (
              <div className="inline-flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={saving}
                  onClick={handleBulkDelete}
                  className="px-3 py-2 rounded-lg bg-red-600 hover:bg-red-500 text-white font-semibold cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
                >
                  Confirm Delete ({selectedIds.length})
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmBulkDelete(false)}
                  className="px-3 py-2 rounded-lg bg-stone-200 dark:bg-stone-800 text-stone-700 dark:text-stone-300 cursor-pointer whitespace-nowrap shrink-0"
                >
                  Cancel
                </button>
              </div>
            ) : (
              <button
                type="button"
                disabled={saving}
                onClick={handleBulkDelete}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-red-100 dark:bg-red-950 hover:bg-red-200 dark:hover:bg-red-900/70 border border-red-800/70 text-red-700 dark:text-red-300 font-semibold cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Delete Selected</span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* Add New Testimonial Form */}
      {showAddForm && (
        <form
          onSubmit={handleCreate}
          className="bg-white dark:bg-stone-950 p-6 rounded-2xl border border-amber-600/40 space-y-4 animate-fade-in"
        >
          <div className="flex items-center justify-between border-b border-stone-200 dark:border-stone-800 pb-3">
            <h3 className="font-serif text-base font-bold text-amber-700 dark:text-amber-300">New Client Testimonial</h3>
            {renderRatingSelector(newForm.rating, (r) => setNewForm(prev => ({ ...prev, rating: r })))}
          </div>

          <div>
            <label className="block text-stone-600 dark:text-stone-400 mb-1 font-semibold">Client Quote *</label>
            <textarea
              rows={3}
              required
              value={newForm.quote}
              onChange={(e) => setNewForm(prev => ({ ...prev, quote: e.target.value }))}
              placeholder="Write the client's testimonial statement..."
              className="w-full bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-xl p-3 text-stone-900 dark:text-white resize-none"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-stone-600 dark:text-stone-400 mb-1 font-semibold">Client / Author Name *</label>
              <input
                required
                value={newForm.author}
                onChange={(e) => setNewForm(prev => ({ ...prev, author: e.target.value }))}
                placeholder="e.g., Eleanor Sterling"
                className="w-full bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg p-2.5 text-stone-900 dark:text-white"
              />
            </div>
            <div>
              <label className="block text-stone-600 dark:text-stone-400 mb-1 font-semibold">Role / Organization</label>
              <input
                value={newForm.role}
                onChange={(e) => setNewForm(prev => ({ ...prev, role: e.target.value }))}
                placeholder="e.g., Managing Partner"
                className="w-full bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg p-2.5 text-stone-900 dark:text-white"
              />
            </div>
            <div>
              <label className="block text-stone-600 dark:text-stone-400 mb-1 font-semibold">Location / Market</label>
              <input
                value={newForm.location}
                onChange={(e) => setNewForm(prev => ({ ...prev, location: e.target.value }))}
                placeholder="e.g., Geneva & London"
                className="w-full bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg p-2.5 text-stone-900 dark:text-white"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
            <label className="flex items-center gap-2 cursor-pointer text-stone-700 dark:text-stone-300">
              <input
                type="checkbox"
                checked={newForm.active}
                onChange={(e) => setNewForm(prev => ({ ...prev, active: e.target.checked }))}
                className="accent-amber-500"
              />
              <span>Publish visible on public website immediately</span>
            </label>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setShowAddForm(false)}
                className="px-4 py-2 rounded-lg bg-stone-200 dark:bg-stone-800 hover:bg-stone-300 dark:hover:bg-stone-700 text-stone-700 dark:text-stone-300 font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-5 py-2 rounded-lg bg-amber-600 hover:bg-amber-500 text-stone-950 font-bold uppercase tracking-wider cursor-pointer disabled:opacity-60"
              >
                {saving ? 'Saving...' : 'Save Testimonial'}
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Loading Skeleton */}
      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {[1, 2, 3, 4].map(i => (
            <div key={i} className="h-44 rounded-2xl bg-white dark:bg-stone-950 border border-stone-200 dark:border-stone-800 animate-pulse" />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="bg-white dark:bg-stone-950 border border-stone-200 dark:border-stone-800 rounded-2xl p-12 text-center space-y-3">
          <Quote className="w-8 h-8 text-stone-600 mx-auto" />
          <h3 className="font-serif text-lg font-bold text-stone-900 dark:text-white">No Testimonials Found</h3>
          <p className="text-stone-600 dark:text-stone-400 max-w-md mx-auto">
            {testimonials.length === 0
              ? 'Add your first verified client accolade to display it on the homepage and CMS pages.'
              : 'Adjust your search query or visibility filter to view matching testimonials.'}
          </p>
          {testimonials.length === 0 && (
            <button
              type="button"
              onClick={() => setShowAddForm(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-amber-600 text-stone-950 font-bold rounded-lg uppercase tracking-wider cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add First Testimonial</span>
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          {filtered.map((item) => {
            const realIndex = testimonials.findIndex(t => t.id === item.id);
            const isEditing = editingId === item.id;
            const isSelected = selectedIdSet.has(item.id);

            return (
              <div
                key={item.id}
                className={`bg-white dark:bg-stone-950 p-5 rounded-2xl border transition-colors space-y-4 ${
                  isSelected ? 'border-amber-600/60 bg-white dark:bg-stone-950/90' : 'border-stone-200 dark:border-stone-800'
                }`}
              >
                {isEditing ? (
                  <div className="space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-200 dark:border-stone-800 pb-3">
                      <span className="font-serif font-bold text-amber-600 dark:text-amber-400">
                        Editing Testimonial #{realIndex + 1}
                      </span>
                      {renderRatingSelector(editForm.rating, (r) => setEditForm(prev => ({ ...prev, rating: r })))}
                    </div>

                    <div>
                      <label className="block text-stone-600 dark:text-stone-400 mb-1 font-semibold">Quote Text *</label>
                      <textarea
                        rows={3}
                        value={editForm.quote}
                        onChange={(e) => setEditForm(prev => ({ ...prev, quote: e.target.value }))}
                        className="w-full bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-xl p-3 text-stone-900 dark:text-white resize-none"
                      />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <label className="block text-stone-600 dark:text-stone-400 mb-1 font-semibold">Client Name *</label>
                        <input
                          value={editForm.author}
                          onChange={(e) => setEditForm(prev => ({ ...prev, author: e.target.value }))}
                          placeholder="Client Name"
                          className="w-full bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg p-2.5 text-stone-900 dark:text-white"
                        />
                      </div>
                      <div>
                        <label className="block text-stone-600 dark:text-stone-400 mb-1 font-semibold">Role / Organization</label>
                        <input
                          value={editForm.role}
                          onChange={(e) => setEditForm(prev => ({ ...prev, role: e.target.value }))}
                          placeholder="Role / Organization"
                          className="w-full bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg p-2.5 text-stone-900 dark:text-white"
                        />
                      </div>
                      <div>
                        <label className="block text-stone-600 dark:text-stone-400 mb-1 font-semibold">Location</label>
                        <input
                          value={editForm.location}
                          onChange={(e) => setEditForm(prev => ({ ...prev, location: e.target.value }))}
                          placeholder="Location"
                          className="w-full bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg p-2.5 text-stone-900 dark:text-white"
                        />
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                      <label className="flex items-center gap-2 cursor-pointer text-stone-700 dark:text-stone-300">
                        <input
                          type="checkbox"
                          checked={editForm.active}
                          onChange={(e) => setEditForm(prev => ({ ...prev, active: e.target.checked }))}
                          className="accent-amber-500"
                        />
                        <span>Visible on public website</span>
                      </label>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setEditingId(null)}
                          className="px-3.5 py-2 rounded-lg bg-stone-200 dark:bg-stone-800 text-stone-700 dark:text-stone-300 font-semibold cursor-pointer"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          disabled={saving}
                          onClick={() => handleSaveEdit(item.id)}
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-amber-600 hover:bg-amber-500 text-stone-950 font-bold uppercase tracking-wider cursor-pointer disabled:opacity-60"
                        >
                          <Check className="w-3.5 h-3.5" />
                          <span>{saving ? 'Saving...' : 'Save Changes'}</span>
                        </button>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
                    <div className="flex items-start gap-3.5 flex-1 min-w-0">
                      <div className="pt-0.5 shrink-0">
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => toggleSelectOne(item.id)}
                          aria-label={`Select testimonial by ${item.author}`}
                          className="w-4 h-4 rounded accent-amber-500 cursor-pointer"
                        />
                      </div>

                      <div className="space-y-2.5 flex-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-3">
                          <div className="flex items-center gap-0.5" aria-label={`Rated ${item.rating ?? 5} out of 5`}>
                            {[1, 2, 3, 4, 5].map(star => (
                              <Star
                                key={star}
                                className={`w-3.5 h-3.5 ${
                                  star <= (item.rating ?? 5)
                                    ? 'fill-amber-400 text-amber-600 dark:text-amber-400'
                                    : 'text-stone-700'
                                }`}
                              />
                            ))}
                          </div>
                          <span className="text-[11px] font-mono text-stone-600 dark:text-stone-400">#{realIndex + 1}</span>
                          <span
                            className={`text-[10px] font-semibold px-2 py-0.5 rounded border ${
                              item.status === 'pending'
                                ? 'bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-300 border-amber-500/50'
                                : item.status === 'rejected'
                                  ? 'bg-red-100 dark:bg-red-950 text-red-700 dark:text-red-300 border-red-700/50'
                                  : item.active !== false
                                    ? 'bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 border-emerald-800/60'
                                    : 'bg-stone-50 dark:bg-stone-900 text-stone-600 dark:text-stone-400 border-stone-300 dark:border-stone-700'
                            }`}
                          >
                            {item.status === 'pending'
                              ? 'Pending Approval'
                              : item.status === 'rejected'
                                ? 'Rejected'
                                : item.active !== false
                                  ? 'Published'
                                  : 'Unpublished'}
                          </span>
                          {item.clientUserId && (
                            <span className="text-[11px] text-amber-700 dark:text-amber-400 font-medium">
                              Client Submitted
                            </span>
                          )}
                        </div>

                        <p className="text-sm text-stone-800 dark:text-stone-200 leading-relaxed italic">
                          &ldquo;{item.quote}&rdquo;
                        </p>

                        <div className="text-xs text-stone-600 dark:text-stone-400 space-y-1">
                          <div>
                            <span className="font-serif font-bold text-stone-900 dark:text-white">{item.author}</span>
                            {(item.transactionType || item.role || item.location || item.propertyTitle) && (
                              <span>
                                {' '}· {[item.transactionType, item.role, item.location, item.propertyTitle].filter(Boolean).join(' · ')}
                              </span>
                            )}
                          </div>
                          {item.rejectionReason && (
                            <p className="text-[11px] text-red-600 dark:text-red-400">
                              Rejection note: {item.rejectionReason}
                            </p>
                          )}
                        </div>

                        {(item.status === 'pending' || item.status === 'rejected') && (
                          <div className="pt-2 flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              disabled={saving}
                              onClick={() => handleModerate(item, 'approved')}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold cursor-pointer disabled:opacity-60"
                            >
                              <Check className="w-3.5 h-3.5" />
                              <span>Approve &amp; Publish</span>
                            </button>
                            {item.status === 'pending' && (
                              rejectDraftId === item.id ? (
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <input
                                    type="text"
                                    value={rejectReasonText}
                                    onChange={(e) => setRejectReasonText(e.target.value)}
                                    placeholder="Optional feedback note..."
                                    className="px-2.5 py-1.5 bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg text-stone-900 dark:text-white w-52"
                                  />
                                  <button
                                    type="button"
                                    disabled={saving}
                                    onClick={() => handleModerate(item, 'rejected', rejectReasonText)}
                                    className="px-2.5 py-1.5 rounded-lg bg-red-600 hover:bg-red-500 text-white font-semibold cursor-pointer"
                                  >
                                    Confirm Reject
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setRejectDraftId(null);
                                      setRejectReasonText('');
                                    }}
                                    className="px-2 py-1.5 rounded-lg bg-stone-200 dark:bg-stone-800 text-stone-700 dark:text-stone-300 cursor-pointer"
                                  >
                                    Cancel
                                  </button>
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  disabled={saving}
                                  onClick={() => {
                                    setRejectDraftId(item.id);
                                    setRejectReasonText('');
                                  }}
                                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-red-100 dark:bg-red-950 hover:bg-red-200 dark:hover:bg-red-900 text-red-700 dark:text-red-300 font-semibold cursor-pointer"
                                >
                                  <X className="w-3.5 h-3.5" />
                                  <span>Reject</span>
                                </button>
                              )
                            )}
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 shrink-0 pl-7 md:pl-0">
                      {!searchQuery && visibilityFilter === 'all' && (
                        <>
                          <button
                            type="button"
                            onClick={() => handleMove(realIndex, -1)}
                            disabled={realIndex <= 0}
                            className="p-2 rounded-lg bg-stone-50 dark:bg-stone-900 border border-stone-200 dark:border-stone-800 text-stone-700 dark:text-stone-300 hover:text-stone-900 dark:hover:text-white disabled:opacity-30 cursor-pointer"
                            title="Move up"
                          >
                            <ArrowUp className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleMove(realIndex, 1)}
                            disabled={realIndex >= testimonials.length - 1}
                            className="p-2 rounded-lg bg-stone-50 dark:bg-stone-900 border border-stone-200 dark:border-stone-800 text-stone-700 dark:text-stone-300 hover:text-stone-900 dark:hover:text-white disabled:opacity-30 cursor-pointer"
                            title="Move down"
                          >
                            <ArrowDown className="w-3.5 h-3.5" />
                          </button>
                        </>
                      )}

                      <button
                        type="button"
                        onClick={() => handleToggleActive(item)}
                        className="p-2 rounded-lg bg-stone-50 dark:bg-stone-900 border border-stone-200 dark:border-stone-800 text-stone-700 dark:text-stone-300 hover:text-stone-900 dark:hover:text-white cursor-pointer"
                        title={item.active !== false ? 'Unpublish testimonial' : 'Publish testimonial'}
                      >
                        {item.active !== false ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                      </button>

                      <button
                        type="button"
                        onClick={() => startEditing(item)}
                        className="inline-flex items-center gap-1 px-3 py-2 rounded-lg bg-stone-50 dark:bg-stone-900 hover:bg-stone-200 dark:hover:bg-stone-800 border border-stone-200 dark:border-stone-800 text-amber-700 dark:text-amber-300 font-semibold cursor-pointer"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                        <span>Edit</span>
                      </button>

                      {confirmDeleteId === item.id ? (
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            disabled={saving}
                            onClick={() => handleDelete(item.id)}
                            className="px-2.5 py-2 rounded-lg bg-red-600 hover:bg-red-500 text-white font-semibold cursor-pointer"
                          >
                            Confirm
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="px-2.5 py-2 rounded-lg bg-stone-200 dark:bg-stone-800 text-stone-700 dark:text-stone-300 cursor-pointer"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(item.id)}
                          className="p-2 rounded-lg bg-stone-50 dark:bg-stone-900 hover:bg-red-100 dark:hover:bg-red-950 border border-stone-200 dark:border-stone-800 text-red-600 dark:text-red-400 cursor-pointer"
                          title="Delete testimonial"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
