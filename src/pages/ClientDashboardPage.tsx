import React, { useState, useEffect } from 'react';
import {
  Home,
  PlusCircle,
  Clock,
  CheckCircle2,
  PauseCircle,
  Edit,
  Eye,
  User,
  Shield,
  Heart,
  Calendar,
  MessageSquare,
  Scale,
  Bell,
  TrendingDown,
  Sparkles,
  Star,
  ExternalLink,
  Type,
  RotateCcw,
  HelpCircle
} from 'lucide-react';
import { api } from '../lib/api.ts';
import { useAuth } from '../context/AuthContext.tsx';
import { useCompany } from '../context/CompanyContext.tsx';
import { useCustomizer } from '../context/CustomizerContext.tsx';
import { useOnboardingGuide } from '../components/OnboardingGuide.tsx';
import { CurrencySwitcher } from '../components/CurrencySwitcher.tsx';
import { MyFavoritesSection } from '../components/MyFavoritesSection.tsx';
import { ManageSubscriptionsSection } from '../components/ManageSubscriptionsSection.tsx';
import { ConciergeRequestsSection } from '../components/ConciergeRequestsSection.tsx';
import { ClientReviewsSection } from '../components/ClientReviewsSection.tsx';
import { UserFontStudioModal } from '../components/UserFontStudioModal.tsx';
import type { Property, PropertyStatus, InquiryLead, ViewingAppointment, InAppNotification, UnitSystem, ConciergeRequest } from '../types/index.ts';

interface ClientDashboardPageProps {
  navigate: (path: string) => void;
  currentSearch?: string;
}

export const ClientDashboardPage: React.FC<ClientDashboardPageProps> = ({ navigate, currentSearch }) => {
  const { user, refreshUser, savedPropertyIds } = useAuth();
  const {
    settings,
    formatPrice,
    formatArea,
    currencies,
    selectedCurrency,
    setSelectedCurrency,
    selectedLanguage,
    setSelectedLanguage,
    selectedUnit,
    setSelectedUnit,
    translations,
    t
  } = useCompany();
  const { userFontPreferences, customizer, resetUserFontPreferences } = useCustomizer();
  const { openGuide } = useOnboardingGuide();
  const [fontModalOpen, setFontModalOpen] = useState(false);

  const listWithUsEnabled = settings?.listWithUsEnabled !== false;

  const resolveInitialTab = (): 'saved' | 'subscriptions' | 'concierge' | 'compare' | 'inquiries' | 'appointments' | 'reviews' | 'listings' | 'notifications' | 'profile' => {
    const param = new URLSearchParams(window.location.search).get('tab');
    if (param === 'favorites' || param === 'saved') return 'saved';
    if (param === 'subscriptions' || param === 'alerts') return 'subscriptions';
    if (param === 'concierge') return 'concierge';
    if (param === 'compare') return 'compare';
    if (param === 'inquiries') return 'inquiries';
    if (param === 'appointments') return 'appointments';
    if (param === 'reviews' || param === 'testimonials') return 'reviews';
    if (param === 'listings') return 'listings';
    if (param === 'notifications') return 'notifications';
    if (param === 'profile') return 'profile';
    return 'saved';
  };

  const [myProperties, setMyProperties] = useState<Property[]>([]);
  const [savedProperties, setSavedProperties] = useState<Property[]>([]);
  const [myInquiries, setMyInquiries] = useState<InquiryLead[]>([]);
  const [appointments, setAppointments] = useState<ViewingAppointment[]>([]);
  const [conciergeRequests, setConciergeRequests] = useState<ConciergeRequest[]>([]);
  const [notifications, setNotifications] = useState<InAppNotification[]>([]);
  const [compareIds, setCompareIds] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<'saved' | 'subscriptions' | 'concierge' | 'compare' | 'inquiries' | 'appointments' | 'reviews' | 'listings' | 'notifications' | 'profile'>(resolveInitialTab);
  const [feedbackDrafts, setFeedbackDrafts] = useState<Record<string, { rating: number; comment: string }>>({});
  const [savingFeedbackId, setSavingFeedbackId] = useState<string | null>(null);

  // Edit Listing Modal State
  const [editingProp, setEditingProp] = useState<Property | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editPrice, setEditPrice] = useState('');
  const [editDescription, setEditDescription] = useState('');
  const [updating, setUpdating] = useState(false);
  const [toastMsg, setToastMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Profile update form
  const [profileName, setProfileName] = useState(user?.name || '');
  const [profilePhone, setProfilePhone] = useState(user?.phone || '');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [profileMsg, setProfileMsg] = useState('');
  const [profileError, setProfileError] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);

  const loadAll = async () => {
    setLoading(true);
    try {
      const [listRes, savedRes, inqRes, apptRes, concRes, notifRes] = await Promise.all([
        api.getClientMyListings().catch(() => ({ properties: [] })),
        api.getSavedProperties().catch(() => ({ savedIds: [], properties: [] })),
        api.getMyInquiries().catch(() => ({ inquiries: [] })),
        api.getAppointments().catch(() => ({ appointments: [] })),
        api.getMyConciergeRequests().catch(() => ({ requests: [] })),
        api.getNotifications().catch(() => ({ notifications: [] }))
      ]);
      setMyProperties(listRes.properties || []);
      setSavedProperties(savedRes.properties || []);
      setMyInquiries(inqRes.inquiries || []);
      setAppointments(apptRes.appointments || []);
      setConciergeRequests(concRes.requests || []);
      setNotifications(notifRes.notifications || []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (user) loadAll();
  }, [user?.id]);

  useEffect(() => {
    const syncTabFromUrl = () => {
      setActiveTab(resolveInitialTab());
    };
    syncTabFromUrl();
    window.addEventListener('popstate', syncTabFromUrl);
    return () => window.removeEventListener('popstate', syncTabFromUrl);
  }, [currentSearch]);

  const handleUpdateStatus = async (id: string, newStatus: PropertyStatus) => {
    try {
      await api.updateClientListing(id, { status: newStatus });
      setToastMsg({ type: 'success', text: `Listing status updated to ${newStatus}.` });
      await loadAll();
    } catch (err: any) {
      setToastMsg({ type: 'error', text: err.message || 'Status update failed.' });
    }
  };

  const handleOpenEdit = (p: Property) => {
    setEditingProp(p);
    setEditTitle(p.title);
    setEditPrice(String(p.originalPrice ?? p.price));
    setEditDescription(p.description);
  };

  const handleSaveListingEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingProp) return;
    setUpdating(true);
    try {
      await api.updateClientListing(editingProp.id, {
        title: editTitle,
        price: Number(editPrice),
        description: editDescription
      });
      setEditingProp(null);
      setToastMsg({ type: 'success', text: 'Listing updated successfully.' });
      await loadAll();
    } catch (err: any) {
      setToastMsg({ type: 'error', text: err.message || 'Update failed.' });
    } finally {
      setUpdating(false);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    setProfileMsg('');
    setProfileError('');
    try {
      const res = await api.updateProfile({
        name: profileName,
        phone: profilePhone,
        preferredCurrency: selectedCurrency,
        preferredLanguage: selectedLanguage,
        preferredUnit: selectedUnit,
        currentPassword: currentPassword || undefined,
        newPassword: newPassword || undefined
      });
      setProfileMsg(res.message);
      await refreshUser();
      setCurrentPassword('');
      setNewPassword('');
    } catch (err: any) {
      setProfileError(err.message || 'Profile update failed.');
    } finally {
      setSavingProfile(false);
    }
  };

  const toggleCompareId = (p: Property) => {
    setCompareIds(prev => (prev.includes(p.id) ? prev.filter(x => x !== p.id) : [...prev.slice(-2), p.id]));
  };

  const comparedProperties = savedProperties.filter(p => compareIds.includes(p.id));

  const getStatusBadge = (status: PropertyStatus) => {
    switch (status) {
      case 'published':
        return (
          <span className="inline-flex items-center gap-1 bg-emerald-100 text-emerald-800 text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded">
            <CheckCircle2 className="w-3 h-3" />
            <span>Published</span>
          </span>
        );
      case 'pending_review':
        return (
          <span className="inline-flex items-center gap-1 bg-amber-100 text-amber-800 text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded">
            <Clock className="w-3 h-3" />
            <span>Pending Review</span>
          </span>
        );
      case 'paused':
        return (
          <span className="inline-flex items-center gap-1 bg-stone-200 text-stone-700 text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded">
            <PauseCircle className="w-3 h-3" />
            <span>Paused</span>
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1 bg-stone-100 text-stone-600 text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded">
            {status}
          </span>
        );
    }
  };

  return (
    <div
      style={{ backgroundColor: 'var(--theme-bg)', color: 'var(--theme-text)' }}
      className="min-h-screen py-10 transition-colors"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 space-y-8">
        {/* Header */}
        <div
          data-guide="guide-client-portal"
          className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-stone-200 dark:border-stone-800 pb-6"
        >
          <div className="space-y-1">
            <p className="text-xs font-semibold uppercase tracking-wider text-amber-700 dark:text-amber-400">
              Client Portfolio & Owner Portal
            </p>
            <h1 className="font-serif text-3xl font-bold">Welcome, {user?.name}</h1>
            <p className="text-xs text-stone-500 dark:text-stone-400">
              Manage saved properties, compare residences, track inquiries & appointments, and submit listings.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <CurrencySwitcher variant="adaptive" />
            <button
              type="button"
              onClick={() => openGuide('tour')}
              title="Dashboard Walkthrough & Feature Guide"
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 text-stone-700 dark:text-stone-200 hover:border-amber-500 text-xs font-semibold cursor-pointer whitespace-nowrap"
            >
              <HelpCircle className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
              <span>Dashboard Guide</span>
            </button>
            {listWithUsEnabled && (
              <button
                type="button"
                onClick={() => navigate('/submit-property')}
                className="inline-flex items-center gap-2 bg-stone-900 dark:bg-amber-600 hover:bg-stone-800 text-amber-300 dark:text-stone-950 font-bold px-5 py-2 rounded-lg text-xs uppercase tracking-wider transition-colors cursor-pointer shadow-md whitespace-nowrap"
              >
                <PlusCircle className="w-4 h-4" />
                <span>Submit New Property</span>
              </button>
            )}
          </div>
        </div>

        {toastMsg && (
          <div
            className={`p-3 rounded-xl border text-xs flex items-center justify-between ${
              toastMsg.type === 'success'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                : 'bg-red-50 border-red-200 text-red-700'
            }`}
          >
            <span>{toastMsg.text}</span>
            <button type="button" onClick={() => setToastMsg(null)} className="underline cursor-pointer">Dismiss</button>
          </div>
        )}

        {/* Navigation Tabs */}
        <div className="flex items-center gap-2 overflow-x-auto pb-2 border-b border-stone-200 dark:border-stone-800 text-xs font-semibold">
          {[
            { id: 'saved', label: `My Favorites (${savedPropertyIds.length})`, icon: Heart },
            { id: 'subscriptions', label: 'Manage Subscriptions', icon: TrendingDown },
            { id: 'concierge', label: `Concierge (${conciergeRequests.length})`, icon: Sparkles },
            { id: 'compare', label: `Compare (${comparedProperties.length})`, icon: Scale },
            { id: 'inquiries', label: `Inquiries (${myInquiries.length})`, icon: MessageSquare },
            { id: 'appointments', label: `Viewings (${appointments.length})`, icon: Calendar },
            { id: 'reviews', label: 'Client Reviews', icon: Star },
            { id: 'listings', label: `My Listings (${myProperties.length})`, icon: Home },
            { id: 'notifications', label: `Notifications (${notifications.filter(n => !n.isRead).length})`, icon: Bell },
            { id: 'profile', label: 'User Profile & Favorites', icon: User }
          ].map(tab => {
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id as any)}
                className={`px-3.5 py-2 rounded-lg whitespace-nowrap shrink-0 flex items-center gap-1.5 transition-colors cursor-pointer ${
                  activeTab === tab.id
                    ? 'bg-stone-900 text-amber-300 dark:bg-amber-600 dark:text-stone-950'
                    : 'text-stone-500 hover:text-stone-900 dark:hover:text-white hover:bg-stone-100 dark:hover:bg-stone-800'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* Tab: My Favorites */}
        {activeTab === 'saved' && (
          <MyFavoritesSection
            navigate={navigate}
            compareIds={compareIds}
            onToggleCompare={toggleCompareId}
          />
        )}

        {/* Tab: Manage Subscriptions (Price Drop Alerts) */}
        {activeTab === 'subscriptions' && <ManageSubscriptionsSection navigate={navigate} />}

        {/* Tab: White-Glove Concierge */}
        {activeTab === 'concierge' && (
          <ConciergeRequestsSection
            requests={conciergeRequests}
            navigate={navigate}
            onRefresh={loadAll}
            onNotify={(type, text) => setToastMsg({ type, text })}
          />
        )}

        {/* Tab: Compare Properties */}
        {activeTab === 'compare' && (
          <div className="bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 p-6 space-y-4">
            <h2 className="font-serif text-xl font-bold">Saved Properties Comparison</h2>
            {comparedProperties.length === 0 ? (
              <p className="text-xs text-stone-500">
                Select up to 3 saved properties using the scale icon in your Saved tab to compare side-by-side.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead>
                    <tr className="border-b border-stone-200 dark:border-stone-800">
                      <th className="py-3 px-3 text-stone-500">Field</th>
                      {comparedProperties.map(p => (
                        <th key={p.id} className="py-3 px-3 font-serif font-bold text-sm">{p.title}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-100 dark:divide-stone-800 tabular-nums">
                    <tr>
                      <td className="py-2.5 px-3 font-semibold text-stone-500">Price</td>
                      {comparedProperties.map(p => (
                        <td key={p.id} className="py-2.5 px-3 font-bold text-amber-700 dark:text-amber-400">
                          {formatPrice(p.originalPrice ?? p.price, p.rentPeriod, p.originalCurrency || p.currency)}
                        </td>
                      ))}
                    </tr>
                    <tr>
                      <td className="py-2.5 px-3 font-semibold text-stone-500">Location</td>
                      {comparedProperties.map(p => <td key={p.id} className="py-2.5 px-3">{p.city}, {p.country}</td>)}
                    </tr>
                    <tr>
                      <td className="py-2.5 px-3 font-semibold text-stone-500">Bed / Bath</td>
                      {comparedProperties.map(p => <td key={p.id} className="py-2.5 px-3">{p.bedrooms} / {p.bathrooms}</td>)}
                    </tr>
                    <tr>
                      <td className="py-2.5 px-3 font-semibold text-stone-500">Area</td>
                      {comparedProperties.map(p => <td key={p.id} className="py-2.5 px-3">{formatArea(p.propertySize, p.sizeUnit)}</td>)}
                    </tr>
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* Tab: My Inquiries */}
        {activeTab === 'inquiries' && (
          <div className="space-y-3">
            {myInquiries.length === 0 ? (
              <div className="bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 p-8 text-center text-xs text-stone-500">
                You have not submitted any property inquiries yet.
              </div>
            ) : (
              myInquiries.map(inq => (
                <div key={inq.id} className="bg-white dark:bg-stone-900 rounded-xl border border-stone-200 dark:border-stone-800 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 text-xs">
                      <span className="font-bold text-amber-700 dark:text-amber-400 capitalize">{inq.status.replace(/_/g, ' ')}</span>
                      <span aria-hidden="true">·</span>
                      <span className="text-stone-400">{new Date(inq.createdAt).toLocaleDateString()}</span>
                    </div>
                    <h3 className="font-serif font-bold text-base">{inq.propertyTitle || 'General Inquiry'}</h3>
                    <p className="text-xs text-stone-600 dark:text-stone-400">{inq.message || inq.notes}</p>
                  </div>
                  {inq.assignedToName && (
                    <div className="text-xs text-stone-500 shrink-0">
                      Advisor: <strong className="text-stone-800 dark:text-stone-200">{inq.assignedToName}</strong>
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        )}

        {/* Tab: Appointments */}
        {activeTab === 'appointments' && (
          <div className="space-y-3">
            {appointments.length === 0 ? (
              <div className="bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 p-8 text-center text-xs text-stone-500">
                No scheduled viewing appointments yet. Open any property listing to request a private viewing.
              </div>
            ) : (
              appointments.map(a => {
                const safeMeetingLink = (() => {
                  if (!a.meetingLink) return '';
                  try {
                    const parsed = new URL(a.meetingLink);
                    return parsed.protocol === 'http:' || parsed.protocol === 'https:' ? parsed.toString() : '';
                  } catch {
                    return '';
                  }
                })();
                const canCancel = a.status === 'requested' || a.status === 'confirmed' || a.status === 'rescheduled';
                const draft = feedbackDrafts[a.id] ?? {
                  rating: a.clientRating ?? 5,
                  comment: a.clientFeedback ?? ''
                };

                return (
                  <div
                    key={a.id}
                    className="bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 p-5 space-y-3"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                      <div className="space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <span className={`font-bold uppercase tracking-wider ${
                            a.status === 'confirmed'
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : a.status === 'completed'
                                ? 'text-sky-700 dark:text-sky-400'
                                : a.status === 'cancelled' || a.status === 'no_show'
                                  ? 'text-red-600 dark:text-red-400'
                                  : 'text-amber-700 dark:text-amber-400'
                          }`}>
                            {a.status.replace(/_/g, ' ')}
                          </span>
                          <span aria-hidden="true" className="text-stone-400">·</span>
                          <span className="text-stone-500 dark:text-stone-400 capitalize">
                            {a.meetingType.replace(/_/g, ' ')}
                          </span>
                          {a.durationMinutes && (
                            <>
                              <span aria-hidden="true" className="text-stone-400">·</span>
                              <span className="text-stone-500 dark:text-stone-400 tabular-nums">{a.durationMinutes} min</span>
                            </>
                          )}
                        </div>
                        <h3 className="font-serif font-bold text-base">{a.propertyTitle}</h3>
                        <p className="text-xs text-stone-600 dark:text-stone-400 tabular-nums">
                          {a.scheduledDate} at {a.scheduledTime}
                          {a.agentName ? ` · Advisor: ${a.agentName}` : ''}
                        </p>
                        {a.rescheduledFrom && (
                          <p className="text-[11px] text-amber-700 dark:text-amber-400 tabular-nums">
                            Rescheduled from {a.rescheduledFrom}
                          </p>
                        )}
                        {a.staffNotes && (
                          <p className="text-xs text-stone-600 dark:text-stone-300 bg-stone-50 dark:bg-stone-800/70 border border-stone-200 dark:border-stone-700 rounded-lg px-3 py-2">
                            Advisor Note: {a.staffNotes}
                          </p>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        {safeMeetingLink && a.status !== 'cancelled' && (
                          <a
                            href={safeMeetingLink}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-stone-900 dark:bg-amber-600 text-amber-300 dark:text-stone-950 font-semibold text-xs whitespace-nowrap"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                            <span>Join Virtual Tour</span>
                          </a>
                        )}
                        {canCancel && (
                          <button
                            type="button"
                            onClick={async () => {
                              try {
                                await api.updateAppointmentStatus(a.id, 'cancelled');
                                setToastMsg({ type: 'success', text: 'Viewing appointment cancelled.' });
                                loadAll();
                              } catch (err: any) {
                                setToastMsg({ type: 'error', text: err.message || 'Could not cancel viewing.' });
                              }
                            }}
                            className="px-3 py-1.5 rounded-lg border border-red-200 dark:border-red-900/60 text-xs font-semibold text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 cursor-pointer whitespace-nowrap"
                          >
                            Cancel Viewing
                          </button>
                        )}
                      </div>
                    </div>

                    {a.status === 'completed' && (
                      <div className="pt-3 border-t border-stone-100 dark:border-stone-800 space-y-2">
                        {a.clientFeedback && !feedbackDrafts[a.id] ? (
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                            <div className="space-y-1">
                              <div className="flex items-center gap-1.5">
                                <span className="font-semibold text-stone-700 dark:text-stone-300">Your Viewing Rating:</span>
                                <span className="inline-flex items-center gap-0.5">
                                  {[1, 2, 3, 4, 5].map(star => (
                                    <Star
                                      key={star}
                                      className={`w-3.5 h-3.5 ${star <= (a.clientRating ?? 5) ? 'fill-amber-500 text-amber-500' : 'text-stone-300 dark:text-stone-700'}`}
                                    />
                                  ))}
                                </span>
                              </div>
                              <p className="text-stone-600 dark:text-stone-400 italic">&ldquo;{a.clientFeedback}&rdquo;</p>
                            </div>
                            <button
                              type="button"
                              onClick={() =>
                                setFeedbackDrafts(prev => ({
                                  ...prev,
                                  [a.id]: { rating: a.clientRating ?? 5, comment: a.clientFeedback ?? '' }
                                }))
                              }
                              className="text-xs font-semibold text-amber-700 dark:text-amber-400 hover:underline cursor-pointer self-start"
                            >
                              Edit Feedback
                            </button>
                          </div>
                        ) : (
                          <div className="space-y-2 text-xs">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="font-semibold text-stone-700 dark:text-stone-300">
                                Rate This Viewing Experience
                              </span>
                              <div className="flex items-center gap-1">
                                {[1, 2, 3, 4, 5].map(star => (
                                  <button
                                    key={star}
                                    type="button"
                                    onClick={() =>
                                      setFeedbackDrafts(prev => ({
                                        ...prev,
                                        [a.id]: { rating: star, comment: draft.comment }
                                      }))
                                    }
                                    aria-label={`Rate viewing ${star} out of 5`}
                                    className="p-0.5 cursor-pointer"
                                  >
                                    <Star
                                      className={`w-4 h-4 ${
                                        star <= draft.rating ? 'fill-amber-500 text-amber-500' : 'text-stone-300 dark:text-stone-700'
                                      }`}
                                    />
                                  </button>
                                ))}
                              </div>
                            </div>
                            <div className="flex flex-col sm:flex-row gap-2">
                              <input
                                type="text"
                                value={draft.comment}
                                onChange={(e) =>
                                  setFeedbackDrafts(prev => ({
                                    ...prev,
                                    [a.id]: { rating: draft.rating, comment: e.target.value }
                                  }))
                                }
                                placeholder="Share optional notes about this property viewing..."
                                className="flex-1 px-3 py-2 bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-lg text-xs"
                              />
                              <button
                                type="button"
                                disabled={savingFeedbackId === a.id}
                                onClick={async () => {
                                  setSavingFeedbackId(a.id);
                                  try {
                                    await api.updateAppointment(a.id, {
                                      clientRating: draft.rating,
                                      clientFeedback: draft.comment.trim() || `Rated ${draft.rating}/5`
                                    });
                                    setFeedbackDrafts(prev => {
                                      const next = { ...prev };
                                      delete next[a.id];
                                      return next;
                                    });
                                    setToastMsg({ type: 'success', text: 'Viewing feedback recorded. Thank you.' });
                                    await loadAll();
                                  } catch (err: any) {
                                    setToastMsg({ type: 'error', text: err.message || 'Could not save viewing feedback.' });
                                  } finally {
                                    setSavingFeedbackId(null);
                                  }
                                }}
                                className="px-4 py-2 rounded-lg bg-stone-900 dark:bg-amber-600 text-amber-300 dark:text-stone-950 font-bold text-xs cursor-pointer whitespace-nowrap"
                              >
                                {savingFeedbackId === a.id ? 'Saving...' : 'Submit Feedback'}
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        )}

        {/* Tab: Client Reviews */}
        {activeTab === 'reviews' && (
          <ClientReviewsSection
            onNotify={(type, text) => setToastMsg({ type, text })}
          />
        )}

        {/* Tab: My Submitted Listings */}
        {activeTab === 'listings' && (
          <div className="space-y-6">
            <div className="p-4 bg-amber-50 dark:bg-amber-950/30 rounded-2xl border border-amber-200 dark:border-amber-800 text-xs text-amber-950 dark:text-amber-200 flex items-start gap-3">
              <Shield className="w-5 h-5 text-amber-700 dark:text-amber-400 flex-shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold">Review & Quality Protocol:</p>
                <p className="text-[11px] opacity-90">
                  Submitted properties default to Pending Review until vetted by our brokerage team.
                </p>
              </div>
            </div>

            {myProperties.length === 0 ? (
              <div className="bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 p-12 text-center space-y-4">
                <Home className="w-10 h-10 text-stone-300 mx-auto" />
                <h3 className="font-serif text-lg font-bold">No Listings Submitted Yet</h3>
                {listWithUsEnabled ? (
                  <button
                    type="button"
                    onClick={() => navigate('/submit-property')}
                    className="bg-amber-600 hover:bg-amber-500 text-stone-950 font-bold px-5 py-2.5 rounded-lg text-xs uppercase tracking-wider cursor-pointer"
                  >
                    Submit First Property
                  </button>
                ) : (
                  <p className="text-xs text-stone-500 dark:text-stone-400">
                    Public property submissions are currently closed. Please contact our brokerage advisory desk directly.
                  </p>
                )}
              </div>
            ) : (
              <div className="space-y-4">
                {myProperties.map(p => (
                  <div
                    key={p.id}
                    className="bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 p-5 shadow-sm flex flex-col md:flex-row items-start md:items-center justify-between gap-6"
                  >
                    <div className="flex items-start gap-4">
                      {p.images[0]?.url && (
                        <img
                          src={p.images[0].url}
                          alt={p.title}
                          referrerPolicy="no-referrer"
                          className="w-24 h-20 rounded-xl object-cover flex-shrink-0"
                        />
                      )}
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          {getStatusBadge(p.status)}
                          <span className="text-[10px] font-mono text-stone-400">Ref: {p.refNumber}</span>
                        </div>
                        <h3 className="font-serif text-base font-bold">{p.title}</h3>
                        <p className="text-xs text-stone-500">{p.city}, {p.country}</p>
                        <p className="text-sm font-serif font-bold text-amber-700 dark:text-amber-400 tabular-nums">
                          {formatPrice(p.originalPrice ?? p.price, p.rentPeriod, p.originalCurrency || p.currency)}
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 w-full md:w-auto justify-end">
                      {p.status === 'published' && (
                        <button
                          type="button"
                          onClick={() => navigate(`/properties/${p.slug || p.id}`)}
                          className="inline-flex items-center gap-1 bg-stone-100 dark:bg-stone-800 px-3 py-1.5 rounded text-xs font-semibold cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>View</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleOpenEdit(p)}
                        className="inline-flex items-center gap-1 border border-stone-300 dark:border-stone-700 px-3 py-1.5 rounded text-xs font-semibold cursor-pointer"
                      >
                        <Edit className="w-3.5 h-3.5" />
                        <span>Edit</span>
                      </button>
                      {p.status === 'published' ? (
                        <button
                          type="button"
                          onClick={() => handleUpdateStatus(p.id, 'paused')}
                          className="bg-amber-100 text-amber-900 px-3 py-1.5 rounded text-xs font-semibold cursor-pointer"
                        >
                          Pause
                        </button>
                      ) : p.status === 'paused' ? (
                        <button
                          type="button"
                          onClick={() => handleUpdateStatus(p.id, 'pending_review')}
                          className="bg-emerald-100 text-emerald-900 px-3 py-1.5 rounded text-xs font-semibold cursor-pointer"
                        >
                          Re-submit
                        </button>
                      ) : null}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Tab: Notifications */}
        {activeTab === 'notifications' && (
          <div className="bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 divide-y divide-stone-100 dark:divide-stone-800">
            {notifications.length === 0 ? (
              <div className="p-8 text-center text-xs text-stone-500">No notifications yet.</div>
            ) : (
              notifications.map(n => (
                <div key={n.id} className="p-4 flex items-center justify-between gap-4">
                  <div>
                    <p className="text-xs font-bold">{n.title}</p>
                    <p className="text-xs text-stone-500">{n.message}</p>
                    <p className="text-[10px] text-stone-400 mt-0.5">{new Date(n.createdAt).toLocaleString()}</p>
                  </div>
                  {!n.isRead && (
                    <button
                      type="button"
                      onClick={async () => {
                        await api.markNotificationRead(n.id);
                        loadAll();
                      }}
                      className="text-xs text-amber-700 dark:text-amber-400 font-semibold cursor-pointer"
                    >
                      Mark Read
                    </button>
                  )}
                </div>
              ))
            )}
          </div>
        )}

        {/* Tab: User Profile & My Favorites */}
        {activeTab === 'profile' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            <div className="lg:col-span-5 bg-white dark:bg-stone-900 rounded-3xl border border-stone-200 dark:border-stone-800 p-6 sm:p-8 shadow-sm space-y-6 text-xs">
              <div>
                <h3 className="font-serif text-xl font-bold">User Profile &amp; Preferences</h3>
                <p className="text-xs text-stone-500">Account details, currency, and measurement preferences persist across sessions.</p>
              </div>

            {profileMsg && <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-lg">{profileMsg}</div>}
            {profileError && <div className="p-3 bg-red-50 border border-red-200 text-red-700 rounded-lg">{profileError}</div>}

            <form onSubmit={handleSaveProfile} className="space-y-4">
              <div>
                <label className="block font-semibold mb-1">Full Name</label>
                <input
                  type="text"
                  required
                  value={profileName}
                  onChange={(e) => setProfileName(e.target.value)}
                  className="w-full px-3 py-2 bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-lg"
                />
              </div>

              <div>
                <label className="block font-semibold mb-1">Phone Number</label>
                <input
                  type="tel"
                  value={profilePhone}
                  onChange={(e) => setProfilePhone(e.target.value)}
                  className="w-full px-3 py-2 bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-lg"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Preferred Currency</label>
                  <select
                    value={selectedCurrency}
                    onChange={(e) => setSelectedCurrency(e.target.value)}
                    className="w-full px-2.5 py-2 bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-lg"
                  >
                    {currencies.map(c => <option key={c.code} value={c.code}>{c.code}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold mb-1">{t('common.language', 'Preferred Language')}</label>
                  <select
                    value={selectedLanguage}
                    onChange={(e) => setSelectedLanguage(e.target.value)}
                    className="w-full px-2.5 py-2 bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-lg"
                  >
                    {(translations && translations.length > 0
                      ? translations
                      : [
                          { code: 'en', nativeName: 'English', rtl: false },
                          { code: 'ur', nativeName: 'اردو', rtl: true },
                          { code: 'ar', nativeName: 'العربية', rtl: true },
                          { code: 'fr', nativeName: 'Français', rtl: false },
                          { code: 'es', nativeName: 'Español', rtl: false }
                        ]
                    ).map(lang => (
                      <option key={lang.code} value={lang.code}>
                        {lang.nativeName} {lang.rtl ? '(RTL)' : ''}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold mb-1">Measurement Unit</label>
                  <select
                    value={selectedUnit}
                    onChange={(e) => setSelectedUnit(e.target.value as UnitSystem)}
                    className="w-full px-2.5 py-2 bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-lg"
                  >
                    <option value="sqm">m²</option>
                    <option value="sqft">sq ft</option>
                    <option value="acres">acres</option>
                    <option value="hectares">ha</option>
                  </select>
                </div>
              </div>

              <div className="pt-4 border-t border-stone-100 dark:border-stone-800 space-y-3">
                <span className="font-semibold block">Change Password (Optional)</span>
                <input
                  type="password"
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  placeholder="Current password"
                  className="w-full px-3 py-2 bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-lg"
                />
                <input
                  type="password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="New password (min 8 chars)"
                  className="w-full px-3 py-2 bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-lg"
                />
              </div>

              <button
                type="submit"
                disabled={savingProfile}
                className="w-full bg-stone-900 dark:bg-amber-600 text-amber-300 dark:text-stone-950 font-bold py-3 rounded-xl uppercase tracking-wider text-xs cursor-pointer"
              >
                {savingProfile ? 'Saving...' : 'Save Preferences & Profile'}
              </button>
            </form>

            {/* Personal Google Fonts Studio Card */}
            <div className="pt-5 border-t border-stone-200 dark:border-stone-800 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Type className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                  <h4 className="font-serif text-base font-bold">Typography &amp; Google Fonts</h4>
                </div>
                {(userFontPreferences?.fontHeading || userFontPreferences?.fontBody) && (
                  <button
                    type="button"
                    onClick={() => resetUserFontPreferences()}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-stone-500 hover:text-amber-700 dark:hover:text-amber-400 cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>Reset</span>
                  </button>
                )}
              </div>
              <p className="text-xs text-stone-500 dark:text-stone-400">
                Choose any font from the complete Google Fonts library for your reading experience.
              </p>
              <div className="grid grid-cols-2 gap-2 text-[11px]">
                <div className="p-2.5 rounded-lg bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700">
                  <span className="text-stone-500 block">Heading Font</span>
                  <span className="font-bold text-stone-900 dark:text-white truncate block">
                    {userFontPreferences?.fontHeading || customizer?.fontHeading || 'Playfair Display'}
                  </span>
                </div>
                <div className="p-2.5 rounded-lg bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700">
                  <span className="text-stone-500 block">Body Font</span>
                  <span className="font-bold text-stone-900 dark:text-white truncate block">
                    {userFontPreferences?.fontBody || customizer?.fontBody || 'Inter'}
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setFontModalOpen(true)}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-amber-500/50 bg-amber-500/10 hover:bg-amber-500/20 text-amber-800 dark:text-amber-300 font-semibold text-xs cursor-pointer transition-colors"
              >
                <Type className="w-3.5 h-3.5" />
                <span>Open Google Fonts Studio</span>
              </button>
            </div>
            </div>

            <div className="lg:col-span-7 bg-white dark:bg-stone-900 rounded-3xl border border-stone-200 dark:border-stone-800 p-6 sm:p-8 shadow-sm">
              <MyFavoritesSection
                navigate={navigate}
                compareIds={compareIds}
                onToggleCompare={toggleCompareId}
                compact
              />
            </div>
          </div>
        )}

        {/* Edit Listing Modal */}
        {editingProp && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
            <div className="bg-white dark:bg-stone-900 rounded-2xl w-full max-w-lg p-6 shadow-2xl border border-stone-200 dark:border-stone-800 space-y-4">
              <div className="flex items-center justify-between border-b border-stone-100 dark:border-stone-800 pb-3">
                <h3 className="font-serif text-lg font-bold">Edit Property: {editingProp.refNumber}</h3>
                <button type="button" onClick={() => setEditingProp(null)} className="cursor-pointer">✕</button>
              </div>
              <form onSubmit={handleSaveListingEdit} className="space-y-4 text-xs">
                <div>
                  <label className="block font-semibold mb-1">Title</label>
                  <input
                    type="text"
                    required
                    value={editTitle}
                    onChange={(e) => setEditTitle(e.target.value)}
                    className="w-full px-3 py-2 bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Asking Price ({editingProp.originalCurrency || editingProp.currency})</label>
                  <input
                    type="number"
                    required
                    value={editPrice}
                    onChange={(e) => setEditPrice(e.target.value)}
                    className="w-full px-3 py-2 bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Description</label>
                  <textarea
                    rows={4}
                    value={editDescription}
                    onChange={(e) => setEditDescription(e.target.value)}
                    className="w-full px-3 py-2 bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-lg resize-none"
                  />
                </div>
                <div className="flex gap-2 justify-end pt-2">
                  <button type="button" onClick={() => setEditingProp(null)} className="px-4 py-2 border border-stone-300 dark:border-stone-700 rounded-lg cursor-pointer">
                    Cancel
                  </button>
                  <button type="submit" disabled={updating} className="px-5 py-2 bg-stone-900 dark:bg-amber-600 text-amber-300 dark:text-stone-950 font-bold rounded-lg cursor-pointer">
                    {updating ? 'Saving...' : 'Save Changes'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      <UserFontStudioModal
        isOpen={fontModalOpen}
        onClose={() => setFontModalOpen(false)}
      />
      </div>
    </div>
  );
};
