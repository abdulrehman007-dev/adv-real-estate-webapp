import React, { useState, useEffect } from 'react';
import {
  Building2,
  Users,
  Calendar,
  DollarSign,
  Bell,
  MessageSquare,
  CheckCircle2,
  Eye,
  Plus,
  Heart,
  Activity,
  FileDown,
  HelpCircle
} from 'lucide-react';
import { api } from '../lib/api.ts';
import { useAuth } from '../context/AuthContext.tsx';
import { useCompany } from '../context/CompanyContext.tsx';
import { useCustomizer } from '../context/CustomizerContext.tsx';
import { CurrencySwitcher } from '../components/CurrencySwitcher.tsx';
import { MyFavoritesSection } from '../components/MyFavoritesSection.tsx';
import { AgentActivityLog } from '../components/agent/AgentActivityLog.tsx';
import { useOnboardingGuide } from '../components/OnboardingGuide.tsx';
import { generatePropertyBrochurePdf } from '../lib/pdfBrochure.ts';
import type { Property, InquiryLead, ViewingAppointment, FinanceDeal, InAppNotification, LeadStatus } from '../types/index.ts';

interface AgentDashboardPageProps {
  navigate: (path: string) => void;
}

export const AgentDashboardPage: React.FC<AgentDashboardPageProps> = ({ navigate }) => {
  const { user, hasPermission, savedPropertyIds } = useAuth();
  const { settings, selectedCurrency, formatPrice, formatOriginalPrice, formatArea } = useCompany();
  const { customizer } = useCustomizer();
  const { openGuide } = useOnboardingGuide();

  const [tab, setTab] = useState<'listings' | 'leads' | 'activity' | 'appointments' | 'commissions' | 'favorites' | 'notifications'>('listings');
  const [activityLeadId, setActivityLeadId] = useState<string>('');
  const [properties, setProperties] = useState<Property[]>([]);
  const [leads, setLeads] = useState<InquiryLead[]>([]);
  const [appointments, setAppointments] = useState<ViewingAppointment[]>([]);
  const [deals, setDeals] = useState<FinanceDeal[]>([]);
  const [notifications, setNotifications] = useState<InAppNotification[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusMessage, setStatusMessage] = useState('');
  const [downloadingDossierId, setDownloadingDossierId] = useState<string | null>(null);

  // Quick Note Modal
  const [selectedLead, setSelectedLead] = useState<InquiryLead | null>(null);
  const [noteText, setNoteText] = useState('');

  const loadData = async () => {
    setLoading(true);
    try {
      const [pRes, lRes, aRes, fRes, nRes] = await Promise.all([
        hasPermission('properties', 'read') ? api.getAdminProperties().catch(() => ({ properties: [] })) : Promise.resolve({ properties: [] }),
        hasPermission('crm', 'read') || hasPermission('leads', 'read') ? api.getLeads().catch(() => ({ leads: [] })) : Promise.resolve({ leads: [] }),
        api.getAppointments().catch(() => ({ appointments: [] })),
        hasPermission('finance', 'read') ? api.getFinanceSummary().catch(() => ({ deals: [] })) : Promise.resolve({ deals: [] }),
        api.getNotifications().catch(() => ({ notifications: [] }))
      ]);
      setProperties(pRes.properties || []);
      setLeads(lRes.leads || []);
      setAppointments(aRes.appointments || []);
      setDeals((fRes.deals || []).filter((d: FinanceDeal) => !user || d.agentUserId === user.id || user.role === 'Super Admin'));
      setNotifications(nRes.notifications || []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (user) loadData();
  }, [user?.id]);

  const handleLeadStatusChange = async (leadId: string, status: LeadStatus) => {
    try {
      await api.updateLeadStatus(leadId, { status });
      setStatusMessage(`Lead status updated to ${status}.`);
      await loadData();
    } catch (err: any) {
      setStatusMessage(err.message);
    }
  };

  const handleLogInteraction = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedLead || !noteText.trim()) return;
    await api.recordLeadInteraction(selectedLead.id, { type: 'note', summary: noteText.trim() });
    setSelectedLead(null);
    setNoteText('');
    await loadData();
  };

  const handleDownloadDossier = async (prop: Property) => {
    setDownloadingDossierId(prop.id);
    try {
      const origCurr = (prop.originalCurrency || prop.currency || 'USD').toUpperCase();
      const origAmt = prop.originalPrice ?? prop.price;
      const filename = await generatePropertyBrochurePdf({
        property: prop,
        agent: user
          ? {
              id: user.id,
              name: user.name,
              email: user.email,
              phone: user.phone,
              whatsappNumber: user.whatsappNumber,
              designation: user.designation || user.role,
              avatarUrl: user.avatarUrl
            }
          : null,
        company: settings,
        customizerBranding: {
          brandName: customizer?.brandName,
          logoUrl: customizer?.logoUrl,
          tagline: customizer?.tagline
        },
        formattedDisplayPrice: formatPrice(origAmt, prop.rentPeriod, origCurr),
        formattedOriginalPrice: formatOriginalPrice(origAmt, origCurr, prop.rentPeriod),
        formattedInternalArea: prop.propertySize ? formatArea(prop.propertySize, prop.sizeUnit) : '—',
        formattedLandArea: prop.landSize ? formatArea(prop.landSize, prop.sizeUnit) : 'N/A',
        displayCurrency: (selectedCurrency || origCurr).toUpperCase(),
        documentKind: 'dossier'
      });
      setStatusMessage(`Sales Dossier "${filename}" downloaded with listing specs and imagery.`);
    } catch (err: any) {
      setStatusMessage(err?.message || 'Unable to generate PDF sales dossier.');
    } finally {
      setDownloadingDossierId(null);
    }
  };

  return (
    <div
      style={{ backgroundColor: 'var(--theme-bg)', color: 'var(--theme-text)' }}
      className="min-h-screen py-10 transition-colors"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 space-y-8">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-stone-200 dark:border-stone-800 pb-6">
          <div>
            <p className="text-xs font-semibold uppercase tracking-widest text-amber-700 dark:text-amber-400">
              Sales Agent Workspace
            </p>
            <h1 className="font-serif text-3xl font-bold mt-1">Welcome, {user?.name}</h1>
            <p className="text-xs text-stone-500">
              Manage assigned listings, buyer inquiries, viewing calendar, and commission pipeline.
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
            {hasPermission('properties', 'create') && settings?.listWithUsEnabled !== false && (
              <button
                type="button"
                onClick={() => navigate('/submit-property')}
                className="inline-flex items-center gap-2 bg-stone-900 dark:bg-amber-600 text-amber-300 dark:text-stone-950 px-4 py-2 rounded-lg text-xs font-bold uppercase tracking-wider cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-4 h-4" />
                <span>Add Property</span>
              </button>
            )}
          </div>
        </div>

        {statusMessage && (
          <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl text-xs flex justify-between">
            <span>{statusMessage}</span>
            <button type="button" onClick={() => setStatusMessage('')} className="underline cursor-pointer">Dismiss</button>
          </div>
        )}

        {/* KPI Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 tabular-nums">
          <div className="bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 p-5">
            <p className="text-xs text-stone-500">Assigned Listings</p>
            <p className="font-serif text-2xl font-bold mt-1">{properties.length}</p>
          </div>
          <div className="bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 p-5">
            <p className="text-xs text-stone-500">Active Leads</p>
            <p className="font-serif text-2xl font-bold mt-1">{leads.length}</p>
          </div>
          <div className="bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 p-5">
            <p className="text-xs text-stone-500">Viewings</p>
            <p className="font-serif text-2xl font-bold mt-1">{appointments.length}</p>
          </div>
          <div className="bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 p-5">
            <p className="text-xs text-stone-500">Recorded Deals</p>
            <p className="font-serif text-2xl font-bold mt-1">{deals.length}</p>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div
          data-guide="guide-agent-crm"
          className="flex items-center gap-2 overflow-x-auto pb-2 border-b border-stone-200 dark:border-stone-800 text-xs font-semibold"
        >
          {[
            { id: 'listings', label: `Listings (${properties.length})`, icon: Building2 },
            { id: 'leads', label: `CRM Leads (${leads.length})`, icon: Users },
            { id: 'activity', label: 'Activity Log', icon: Activity },
            { id: 'appointments', label: `Viewings (${appointments.length})`, icon: Calendar },
            { id: 'commissions', label: `Deals & Commissions (${deals.length})`, icon: DollarSign },
            { id: 'favorites', label: `My Favorites (${savedPropertyIds.length})`, icon: Heart },
            { id: 'notifications', label: `Alerts (${notifications.filter(n => !n.isRead).length})`, icon: Bell }
          ].map(item => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  if (item.id === 'activity') setActivityLeadId('');
                  setTab(item.id as any);
                }}
                className={`px-3.5 py-2 rounded-lg flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                  tab === item.id
                    ? 'bg-stone-900 text-amber-300 dark:bg-amber-600 dark:text-stone-950'
                    : 'text-stone-500 hover:bg-stone-100 dark:hover:bg-stone-800'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>

        {loading ? (
          <div className="h-40 bg-stone-200/60 dark:bg-stone-800 rounded-2xl animate-pulse" />
        ) : (
          <>
            {tab === 'listings' && (
              <div className="space-y-3">
                {properties.length === 0 ? (
                  <p className="text-xs text-stone-500 p-8 bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 text-center">
                    No properties currently assigned to your portfolio.
                  </p>
                ) : (
                  properties.map(p => (
                    <div key={p.id} className="bg-white dark:bg-stone-900 rounded-xl border border-stone-200 dark:border-stone-800 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                      <div>
                        <p className="text-[11px] font-mono text-stone-400">{p.refNumber} · {p.status}</p>
                        <h3 className="font-serif font-bold text-base">{p.title}</h3>
                        <p className="text-xs text-stone-500">{p.city}, {p.country} — {formatPrice(p.originalPrice ?? p.price, p.rentPeriod, p.originalCurrency || p.currency)}</p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleDownloadDossier(p)}
                          disabled={downloadingDossierId === p.id}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-stone-900 hover:bg-stone-800 dark:bg-amber-600 dark:hover:bg-amber-500 text-amber-300 dark:text-stone-950 text-xs font-bold cursor-pointer disabled:opacity-60 whitespace-nowrap"
                        >
                          <FileDown className="w-3.5 h-3.5" />
                          <span>{downloadingDossierId === p.id ? 'Generating PDF...' : 'Download PDF Dossier'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => navigate(`/properties/${p.slug || p.id}`)}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-stone-100 hover:bg-stone-200 dark:bg-stone-800 dark:hover:bg-stone-700 text-xs font-semibold cursor-pointer whitespace-nowrap"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>Open Listing</span>
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            )}

            {tab === 'leads' && (
              <div className="space-y-3">
                {leads.map(l => (
                  <div key={l.id} className="bg-white dark:bg-stone-900 rounded-xl border border-stone-200 dark:border-stone-800 p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2 text-xs">
                        <span className="font-bold">{l.name}</span>
                        <span className="text-stone-400">·</span>
                        <span className="text-stone-500">{l.email}</span>
                        {l.priority && <span className="text-amber-700 dark:text-amber-400 font-semibold uppercase text-[10px]">{l.priority}</span>}
                      </div>
                      <p className="text-xs text-stone-600 dark:text-stone-400">{l.propertyTitle || l.notes}</p>
                      <p className="text-[11px] text-stone-400">{l.interactions?.length || 0} interactions logged</p>
                    </div>

                    <div className="flex items-center gap-2">
                      <select
                        value={l.status}
                        onChange={e => handleLeadStatusChange(l.id, e.target.value as LeadStatus)}
                        className="px-2.5 py-1.5 bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-lg text-xs"
                      >
                        <option value="new">New</option>
                        <option value="contacted">Contacted</option>
                        <option value="follow_up_required">Follow-up</option>
                        <option value="viewing_scheduled">Viewing Scheduled</option>
                        <option value="negotiation">Negotiation</option>
                        <option value="won">Won</option>
                        <option value="lost">Lost</option>
                      </select>
                      <button
                        type="button"
                        onClick={() => {
                          setActivityLeadId(l.id);
                          setTab('activity');
                        }}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 text-stone-700 dark:text-stone-200 hover:border-amber-500 text-xs font-semibold cursor-pointer"
                      >
                        <Activity className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                        <span>Timeline</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setSelectedLead(l)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-stone-900 text-amber-300 text-xs font-semibold cursor-pointer"
                      >
                        <MessageSquare className="w-3.5 h-3.5" />
                        <span>Log Note</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {tab === 'activity' && (
              <AgentActivityLog
                leads={leads}
                initialLeadId={activityLeadId}
                onActivitySaved={loadData}
              />
            )}

            {tab === 'appointments' && (
              <div className="space-y-3">
                {appointments.map(a => (
                  <div key={a.id} className="bg-white dark:bg-stone-900 rounded-xl border border-stone-200 dark:border-stone-800 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div>
                      <p className="text-xs font-bold uppercase text-amber-700 dark:text-amber-400">{a.status}</p>
                      <h3 className="font-serif font-bold text-base">{a.propertyTitle}</h3>
                      <p className="text-xs text-stone-500">Client: {a.clientName} ({a.clientEmail}) · {a.scheduledDate} {a.scheduledTime}</p>
                    </div>
                    <div className="flex gap-2">
                      {a.status === 'requested' && (
                        <button
                          type="button"
                          onClick={async () => {
                            await api.updateAppointmentStatus(a.id, 'confirmed');
                            loadData();
                          }}
                          className="px-3 py-1.5 bg-emerald-600 text-white rounded-lg text-xs font-semibold cursor-pointer flex items-center gap-1"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Confirm</span>
                        </button>
                      )}
                      {a.status === 'confirmed' && (
                        <button
                          type="button"
                          onClick={async () => {
                            await api.updateAppointmentStatus(a.id, 'completed');
                            loadData();
                          }}
                          className="px-3 py-1.5 bg-stone-900 text-amber-300 rounded-lg text-xs font-semibold cursor-pointer"
                        >
                          Mark Completed
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}

            {tab === 'commissions' && (
              <div className="space-y-3">
                {deals.length === 0 ? (
                  <p className="text-xs text-stone-500 p-8 bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 text-center">
                    No closed or active deals linked to your agent account yet.
                  </p>
                ) : (
                  deals.map(d => (
                    <div key={d.id} className="bg-white dark:bg-stone-900 rounded-xl border border-stone-200 dark:border-stone-800 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 tabular-nums">
                      <div>
                        <p className="text-xs text-stone-400">{d.recordedDate} · {d.dealType}</p>
                        <h3 className="font-serif font-bold text-base">{d.propertyTitle}</h3>
                        <p className="text-xs text-stone-500">Client: {d.clientName}</p>
                      </div>
                      <div className="text-right">
                        <p className="text-xs text-stone-500">
                          Transaction: {formatPrice(d.transactionValue, undefined, d.currency)}
                          {d.currency?.toUpperCase() !== (selectedCurrency || 'USD').toUpperCase() && (
                            <span className="ml-1 text-[10px] font-mono text-stone-400">
                              (Native: {formatOriginalPrice(d.transactionValue, d.currency)})
                            </span>
                          )}
                        </p>
                        <p className="text-sm font-bold text-emerald-700 dark:text-emerald-400">
                          Agent Commission: {formatPrice(d.agentCommissionAmount ?? 0, undefined, d.currency)}
                          {d.currency?.toUpperCase() !== (selectedCurrency || 'USD').toUpperCase() && (
                            <span className="ml-1.5 text-[10px] font-mono font-normal text-stone-500 dark:text-stone-400">
                              ({formatOriginalPrice(d.agentCommissionAmount ?? 0, d.currency)})
                            </span>
                          )}
                        </p>
                      </div>
                    </div>
                  ))
                )}
              </div>
            )}

            {tab === 'favorites' && (
              <div className="bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 p-6 space-y-6">
                <MyFavoritesSection navigate={navigate} />
              </div>
            )}

            {tab === 'notifications' && (
              <div className="bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 divide-y divide-stone-100 dark:divide-stone-800">
                {notifications.map(n => (
                  <div key={n.id} className="p-4 flex items-center justify-between gap-4">
                    <div>
                      <p className="text-xs font-bold">{n.title}</p>
                      <p className="text-xs text-stone-500">{n.message}</p>
                    </div>
                    {!n.isRead && (
                      <button
                        type="button"
                        onClick={async () => {
                          await api.markNotificationRead(n.id);
                          loadData();
                        }}
                        className="text-xs font-semibold text-amber-600 cursor-pointer"
                      >
                        Mark Read
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </>
        )}

        {selectedLead && (
          <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
            <div className="bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 p-6 w-full max-w-md space-y-4">
              <h3 className="font-serif text-lg font-bold">Log Interaction — {selectedLead.name}</h3>
              <form onSubmit={handleLogInteraction} className="space-y-3 text-xs">
                <textarea
                  rows={4}
                  required
                  value={noteText}
                  onChange={e => setNoteText(e.target.value)}
                  placeholder="Call summary, follow-up outcome, client feedback..."
                  className="w-full px-3 py-2 bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-lg"
                />
                <div className="flex justify-end gap-2">
                  <button type="button" onClick={() => setSelectedLead(null)} className="px-4 py-2 border border-stone-300 dark:border-stone-700 rounded-lg cursor-pointer">
                    Cancel
                  </button>
                  <button type="submit" className="px-4 py-2 bg-stone-900 text-amber-300 font-bold rounded-lg cursor-pointer">
                    Save Note
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
