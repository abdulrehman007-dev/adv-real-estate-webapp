import React, { useState, useEffect, useMemo } from 'react';
import {
  Download,
  Plus,
  Search,
  Calendar,
  X,
  Sparkles,
  CheckSquare,
  Square,
  Trash2,
  BellRing,
  Briefcase,
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  List,
  CalendarDays,
  ArrowRight,
  ExternalLink,
  Star,
  Video
} from 'lucide-react';
import { api, downloadAuthenticatedFile } from '../../lib/api.ts';
import { useAuth } from '../../context/AuthContext.tsx';
import { useCompany } from '../../context/CompanyContext.tsx';
import { CONCIERGE_SERVICES } from '../PropertyConciergePanel.tsx';
import type {
  InquiryLead,
  LeadStatus,
  LeadPriority,
  Property,
  User,
  ViewingAppointment,
  AppointmentStatus,
  ConciergeRequest,
  ConciergeRequestStatus
} from '../../types/index.ts';

interface AdminCrmManagerProps {
  leads: InquiryLead[];
  properties: Property[];
  usersList: User[];
  onRefresh: () => Promise<void>;
  onNotify: (type: 'success' | 'error', message: string) => void;
}

interface CrmAnalytics {
  total: number;
  activeCount: number;
  wonCount: number;
  lostCount: number;
  conversionRate: number;
  overdueFollowUps: number;
  vipHighCount: number;
  unassignedCount: number;
  avgLeadScore: number;
  upcomingAppointmentsCount: number;
  sourceBreakdown: Array<{ name: string; count: number }>;
}

const LEAD_STAGE_ORDER: LeadStatus[] = [
  'new',
  'contacted',
  'follow_up_required',
  'viewing_scheduled',
  'negotiation',
  'won'
];

function getSafeExternalUrl(raw?: string): string {
  if (!raw) return '';
  try {
    const parsed = new URL(raw.trim());
    return parsed.protocol === 'http:' || parsed.protocol === 'https:' ? parsed.toString() : '';
  } catch {
    return '';
  }
}

function getMonthDaysGrid(year: number, month: number): Array<{ dateStr: string; day: number; inMonth: boolean }> {
  const firstDayOfMonth = new Date(year, month, 1);
  const startWeekday = firstDayOfMonth.getDay(); // 0=Sun
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const prevMonthDays = new Date(year, month, 0).getDate();

  const cells: Array<{ dateStr: string; day: number; inMonth: boolean }> = [];
  const pad2 = (n: number) => String(n).padStart(2, '0');

  for (let i = startWeekday - 1; i >= 0; i--) {
    const d = prevMonthDays - i;
    const prevDate = new Date(year, month - 1, d);
    cells.push({
      dateStr: `${prevDate.getFullYear()}-${pad2(prevDate.getMonth() + 1)}-${pad2(d)}`,
      day: d,
      inMonth: false
    });
  }
  for (let d = 1; d <= daysInMonth; d++) {
    cells.push({
      dateStr: `${year}-${pad2(month + 1)}-${pad2(d)}`,
      day: d,
      inMonth: true
    });
  }
  while (cells.length % 7 !== 0) {
    const offset = cells.length - (startWeekday + daysInMonth) + 1;
    const nextDate = new Date(year, month + 1, offset);
    cells.push({
      dateStr: `${nextDate.getFullYear()}-${pad2(nextDate.getMonth() + 1)}-${pad2(nextDate.getDate())}`,
      day: nextDate.getDate(),
      inMonth: false
    });
  }
  return cells;
}

export const AdminCrmManager: React.FC<AdminCrmManagerProps> = ({
  leads,
  properties,
  usersList,
  onRefresh,
  onNotify
}) => {
  const { hasPermission } = useAuth();
  const { formatPrice } = useCompany();

  const [viewMode, setViewMode] = useState<'pipeline' | 'table' | 'appointments' | 'concierge'>('pipeline');
  const [search, setSearch] = useState('');
  const [priorityFilter, setPriorityFilter] = useState('all');
  const [sourceFilter, setSourceFilter] = useState('all');
  const [quickFilter, setQuickFilter] = useState<'all' | 'overdue' | 'vip_high' | 'unassigned'>('all');

  const [crmAnalytics, setCrmAnalytics] = useState<CrmAnalytics | null>(null);
  const [appointments, setAppointments] = useState<ViewingAppointment[]>([]);
  const [apptConflicts, setApptConflicts] = useState<Record<string, string[]>>({});
  const [conciergeRequests, setConciergeRequests] = useState<ConciergeRequest[]>([]);
  const [conciergeNotesDraft, setConciergeNotesDraft] = useState<Record<string, string>>({});

  // Bulk Lead Selection
  const [selectedLeadIds, setSelectedLeadIds] = useState<string[]>([]);
  const [bulkStatus, setBulkStatus] = useState('');
  const [bulkPriority, setBulkPriority] = useState('');
  const [bulkAdvisorId, setBulkAdvisorId] = useState('');
  const [bulkApplying, setBulkApplying] = useState(false);

  // Create Lead Modal
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [newLead, setNewLead] = useState({
    name: '',
    email: '',
    phone: '',
    preferredContact: 'email',
    propertyId: '',
    type: 'property_inquiry',
    priority: 'medium' as LeadPriority,
    source: 'Direct Advisory Entry',
    estimatedBudget: '',
    estimatedCurrency: 'USD',
    tagsText: '',
    assignedToUserId: '',
    nextFollowUpDate: '',
    notes: '',
    message: ''
  });

  // Lead Dossier Modal
  const [activeLead, setActiveLead] = useState<InquiryLead | null>(null);
  const [editStatus, setEditStatus] = useState<LeadStatus>('new');
  const [editPriority, setEditPriority] = useState<LeadPriority>('medium');
  const [editAssignedTo, setEditAssignedTo] = useState('');
  const [editFollowUp, setEditFollowUp] = useState('');
  const [editScore, setEditScore] = useState(50);
  const [editBudget, setEditBudget] = useState('');
  const [editCurrency, setEditCurrency] = useState('USD');
  const [editSource, setEditSource] = useState('');
  const [editTagsText, setEditTagsText] = useState('');
  const [editLostReason, setEditLostReason] = useState('');
  const [editNotes, setEditNotes] = useState('');

  // Dossier Interactions & Tasks & Actions
  const [interactionType, setInteractionType] = useState('call');
  const [interactionSummary, setInteractionSummary] = useState('');
  const [interactionOutcome, setInteractionOutcome] = useState('');
  const [interactionNextFollowUp, setInteractionNextFollowUp] = useState('');
  const [newTaskTitle, setNewTaskTitle] = useState('');
  const [newTaskDueDate, setNewTaskDueDate] = useState('');
  const [confirmDeleteLead, setConfirmDeleteLead] = useState(false);

  // Quick Schedule Viewing inside Lead Dossier
  const [showLeadViewingForm, setShowLeadViewingForm] = useState(false);
  const [leadViewingDate, setLeadViewingDate] = useState('');
  const [leadViewingTime, setLeadViewingTime] = useState('14:00');
  const [leadViewingType, setLeadViewingType] = useState<'in_person' | 'video_tour' | 'private_charter'>('in_person');
  const [leadViewingPropertyId, setLeadViewingPropertyId] = useState('');
  const [leadViewingNotes, setLeadViewingNotes] = useState('');

  // Convert to Finance Deal inside Lead Dossier
  const [showConvertDealForm, setShowConvertDealForm] = useState(false);
  const [dealValueDraft, setDealValueDraft] = useState('');
  const [dealCommissionPct, setDealCommissionPct] = useState('2.5');
  const [dealNotesDraft, setDealNotesDraft] = useState('');

  // Appointments Sub-View State
  const [apptDisplayMode, setApptDisplayMode] = useState<'list' | 'calendar'>('list');
  const [apptStatusFilter, setApptStatusFilter] = useState<string>('all');
  const [apptSearch, setApptSearch] = useState('');
  const [calendarMonth, setCalendarMonth] = useState(() => {
    const now = new Date();
    return { year: now.getFullYear(), month: now.getMonth() };
  });
  const [selectedCalDate, setSelectedCalDate] = useState(() => new Date().toISOString().slice(0, 10));

  // Staff Create Appointment Modal
  const [showCreateApptModal, setShowCreateApptModal] = useState(false);
  const [newAppt, setNewAppt] = useState({
    propertyId: '',
    clientName: '',
    clientEmail: '',
    clientPhone: '',
    agentUserId: '',
    scheduledDate: new Date().toISOString().slice(0, 10),
    scheduledTime: '11:00',
    durationMinutes: '45',
    meetingType: 'in_person' as 'in_person' | 'video_tour' | 'private_charter',
    meetingLink: '',
    status: 'confirmed' as AppointmentStatus,
    notes: '',
    staffNotes: ''
  });

  // Manage / Reschedule Appointment Modal
  const [editingAppt, setEditingAppt] = useState<ViewingAppointment | null>(null);
  const [apptEditForm, setApptEditForm] = useState({
    scheduledDate: '',
    scheduledTime: '',
    durationMinutes: '45',
    agentUserId: '',
    meetingType: 'in_person' as 'in_person' | 'video_tour' | 'private_charter',
    meetingLink: '',
    status: 'confirmed' as AppointmentStatus,
    notes: '',
    staffNotes: ''
  });

  const [saving, setSaving] = useState(false);

  const loadCrmDetails = async () => {
    try {
      const [crmRes, apptRes, concRes] = await Promise.all([
        api.getLeads().catch(() => null),
        api.getAppointments().catch(() => ({ appointments: [], conflicts: {} })),
        api.getAdminConciergeRequests().catch(() => ({ requests: [] }))
      ]);
      if (crmRes?.analytics) {
        setCrmAnalytics(crmRes.analytics);
      }
      setAppointments(apptRes.appointments || []);
      setApptConflicts(apptRes.conflicts || {});
      setConciergeRequests(concRes.requests || []);
    } catch {
      // non-blocking
    }
  };

  useEffect(() => {
    loadCrmDetails();
  }, [leads.length]);

  const staffUsers = useMemo(
    () =>
      usersList.filter(
        u => ['Super Admin', 'Admin', 'Sales Agent', 'Manager'].includes(u.role) && u.isActive
      ),
    [usersList]
  );

  const todayIso = new Date().toISOString().slice(0, 10);

  const isLeadOverdue = (lead: InquiryLead) =>
    Boolean(
      lead.nextFollowUpDate &&
        lead.nextFollowUpDate < todayIso &&
        lead.status !== 'won' &&
        lead.status !== 'lost'
    );

  const uniqueSources = useMemo(() => {
    const set = new Set<string>();
    leads.forEach(l => {
      if (l.source) set.add(l.source);
    });
    return Array.from(set).sort();
  }, [leads]);

  const computedAnalytics = useMemo(() => {
    if (crmAnalytics) return crmAnalytics;
    const active = leads.filter(l => l.status !== 'won' && l.status !== 'lost');
    const wonCount = leads.filter(l => l.status === 'won').length;
    const overdue = active.filter(isLeadOverdue).length;
    const avgScore = leads.length
      ? Math.round(leads.reduce((acc, l) => acc + (l.leadScore ?? 50), 0) / leads.length)
      : 0;
    return {
      total: leads.length,
      activeCount: active.length,
      wonCount,
      lostCount: leads.filter(l => l.status === 'lost').length,
      conversionRate: leads.length ? Math.round((wonCount / leads.length) * 100) : 0,
      overdueFollowUps: overdue,
      vipHighCount: active.filter(l => l.priority === 'vip' || l.priority === 'high').length,
      unassignedCount: active.filter(l => !l.assignedToUserId).length,
      avgLeadScore: avgScore,
      upcomingAppointmentsCount: appointments.filter(
        a => (a.status === 'requested' || a.status === 'confirmed' || a.status === 'rescheduled') && a.scheduledDate >= todayIso
      ).length,
      sourceBreakdown: []
    };
  }, [crmAnalytics, leads, appointments, todayIso]);

  const filteredLeads = useMemo(() => {
    return leads.filter(l => {
      const matchPriority = priorityFilter === 'all' || (l.priority || 'medium') === priorityFilter;
      const matchSource = sourceFilter === 'all' || (l.source || '') === sourceFilter;
      const matchQuick =
        quickFilter === 'all' ||
        (quickFilter === 'overdue' && isLeadOverdue(l)) ||
        (quickFilter === 'vip_high' && (l.priority === 'vip' || l.priority === 'high')) ||
        (quickFilter === 'unassigned' && !l.assignedToUserId);
      const q = search.trim().toLowerCase();
      const matchSearch =
        !q ||
        l.name.toLowerCase().includes(q) ||
        l.email.toLowerCase().includes(q) ||
        (l.propertyTitle || '').toLowerCase().includes(q) ||
        (l.source || '').toLowerCase().includes(q) ||
        (l.tags || []).some(t => t.toLowerCase().includes(q));
      return matchPriority && matchSource && matchQuick && matchSearch;
    });
  }, [leads, priorityFilter, sourceFilter, quickFilter, search, todayIso]);

  const filteredAppointments = useMemo(() => {
    return appointments.filter(a => {
      const matchStatus = apptStatusFilter === 'all' || a.status === apptStatusFilter;
      const q = apptSearch.trim().toLowerCase();
      const matchSearch =
        !q ||
        a.propertyTitle.toLowerCase().includes(q) ||
        a.clientName.toLowerCase().includes(q) ||
        a.clientEmail.toLowerCase().includes(q) ||
        (a.agentName || '').toLowerCase().includes(q);
      return matchStatus && matchSearch;
    });
  }, [appointments, apptStatusFilter, apptSearch]);

  const openLeadDetail = (lead: InquiryLead) => {
    setActiveLead(lead);
    setEditStatus(lead.status);
    setEditPriority(lead.priority || 'medium');
    setEditAssignedTo(lead.assignedToUserId || '');
    setEditFollowUp(lead.nextFollowUpDate || '');
    setEditScore(lead.leadScore ?? 50);
    setEditBudget(lead.estimatedBudget ? String(lead.estimatedBudget) : '');
    setEditCurrency(lead.estimatedCurrency || 'USD');
    setEditSource(lead.source || '');
    setEditTagsText((lead.tags || []).join(', '));
    setEditLostReason(lead.lostReason || '');
    setEditNotes(lead.notes || '');
    setInteractionSummary('');
    setInteractionOutcome('');
    setInteractionNextFollowUp('');
    setNewTaskTitle('');
    setNewTaskDueDate('');
    setConfirmDeleteLead(false);
    setShowLeadViewingForm(false);
    setShowConvertDealForm(false);
    setLeadViewingDate(lead.nextFollowUpDate || todayIso);
    setLeadViewingPropertyId(lead.propertyId || properties[0]?.id || '');
    setDealValueDraft(lead.estimatedBudget ? String(lead.estimatedBudget) : '');
    setDealCommissionPct('2.5');
    setDealNotesDraft('');
  };

  const handleCreateLead = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const tags = newLead.tagsText
        .split(',')
        .map(s => s.trim())
        .filter(Boolean);
      await api.createLead({
        ...newLead,
        estimatedBudget: newLead.estimatedBudget ? Number(newLead.estimatedBudget) : undefined,
        tags
      });
      setShowCreateModal(false);
      setNewLead({
        name: '',
        email: '',
        phone: '',
        preferredContact: 'email',
        propertyId: '',
        type: 'property_inquiry',
        priority: 'medium',
        source: 'Direct Advisory Entry',
        estimatedBudget: '',
        estimatedCurrency: 'USD',
        tagsText: '',
        assignedToUserId: '',
        nextFollowUpDate: '',
        notes: '',
        message: ''
      });
      onNotify('success', 'CRM lead created.');
      await onRefresh();
      await loadCrmDetails();
    } catch (err: any) {
      onNotify('error', err.message || 'Failed to create lead');
    } finally {
      setSaving(false);
    }
  };

  const handleUpdateLead = async () => {
    if (!activeLead) return;
    setSaving(true);
    try {
      const tags = editTagsText
        .split(',')
        .map(s => s.trim())
        .filter(Boolean);
      const res = await api.updateLeadStatus(activeLead.id, {
        status: editStatus,
        priority: editPriority,
        assignedToUserId: editAssignedTo,
        nextFollowUpDate: editFollowUp,
        leadScore: editScore,
        estimatedBudget: editBudget ? Number(editBudget) : undefined,
        estimatedCurrency: editCurrency,
        source: editSource,
        tags,
        lostReason: editStatus === 'lost' ? editLostReason : '',
        notes: editNotes
      });
      setActiveLead(res.lead);
      setEditScore(res.lead.leadScore ?? editScore);
      onNotify('success', 'Lead pipeline details updated.');
      await onRefresh();
      await loadCrmDetails();
    } catch (err: any) {
      onNotify('error', err.message || 'Lead update failed');
    } finally {
      setSaving(false);
    }
  };

  const handleQuickAdvanceStage = async (e: React.MouseEvent, lead: InquiryLead) => {
    e.stopPropagation();
    const idx = LEAD_STAGE_ORDER.indexOf(lead.status);
    if (idx === -1 || idx >= LEAD_STAGE_ORDER.length - 1) return;
    const nextStage = LEAD_STAGE_ORDER[idx + 1];
    try {
      await api.updateLeadStatus(lead.id, { status: nextStage });
      onNotify('success', `${lead.name} advanced to ${nextStage.replace(/_/g, ' ')}.`);
      await onRefresh();
      await loadCrmDetails();
    } catch (err: any) {
      onNotify('error', err.message || 'Could not advance stage');
    }
  };

  const handleDeleteLead = async () => {
    if (!activeLead) return;
    setSaving(true);
    try {
      await api.deleteLead(activeLead.id);
      setActiveLead(null);
      onNotify('success', 'Lead deleted from pipeline.');
      await onRefresh();
      await loadCrmDetails();
    } catch (err: any) {
      onNotify('error', err.message || 'Failed to delete lead');
    } finally {
      setSaving(false);
    }
  };

  const handleBulkApply = async () => {
    if (selectedLeadIds.length === 0) return;
    if (!bulkStatus && !bulkPriority && bulkAdvisorId === '') {
      onNotify('error', 'Choose at least one field to update in bulk.');
      return;
    }
    setBulkApplying(true);
    try {
      const payload: { ids: string[]; status?: string; priority?: string; assignedToUserId?: string } = {
        ids: selectedLeadIds
      };
      if (bulkStatus) payload.status = bulkStatus;
      if (bulkPriority) payload.priority = bulkPriority;
      if (bulkAdvisorId !== '') payload.assignedToUserId = bulkAdvisorId === 'unassign' ? '' : bulkAdvisorId;
      const res = await api.bulkUpdateLeads(payload);
      onNotify('success', `Updated ${res.updatedCount} selected lead(s).`);
      setSelectedLeadIds([]);
      setBulkStatus('');
      setBulkPriority('');
      setBulkAdvisorId('');
      await onRefresh();
      await loadCrmDetails();
    } catch (err: any) {
      onNotify('error', err.message || 'Bulk update failed');
    } finally {
      setBulkApplying(false);
    }
  };

  const handleRecordInteraction = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeLead || !interactionSummary.trim()) return;
    setSaving(true);
    try {
      const res = await api.recordLeadInteraction(activeLead.id, {
        type: interactionType,
        summary: interactionSummary.trim(),
        outcome: interactionOutcome.trim() || undefined,
        nextFollowUpDate: interactionNextFollowUp || undefined
      });
      setActiveLead(res.lead);
      setEditStatus(res.lead.status);
      setEditFollowUp(res.lead.nextFollowUpDate || editFollowUp);
      setEditScore(res.lead.leadScore ?? editScore);
      setInteractionSummary('');
      setInteractionOutcome('');
      setInteractionNextFollowUp('');
      onNotify('success', 'Interaction logged to timeline.');
      await onRefresh();
      await loadCrmDetails();
    } catch (err: any) {
      onNotify('error', err.message || 'Failed to record interaction');
    } finally {
      setSaving(false);
    }
  };

  const handleAddLeadTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeLead || !newTaskTitle.trim()) return;
    setSaving(true);
    try {
      const res = await api.createLeadTask(activeLead.id, {
        title: newTaskTitle.trim(),
        dueDate: newTaskDueDate || undefined,
        assignedToName: activeLead.assignedToName
      });
      setActiveLead(res.lead);
      setNewTaskTitle('');
      setNewTaskDueDate('');
      await onRefresh();
    } catch (err: any) {
      onNotify('error', err.message || 'Failed to add follow-up task');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleLeadTask = async (taskId: string, completed: boolean) => {
    if (!activeLead) return;
    try {
      const res = await api.updateLeadTask(activeLead.id, taskId, { completed });
      setActiveLead(res.lead);
      await onRefresh();
    } catch (err: any) {
      onNotify('error', err.message || 'Failed to update task');
    }
  };

  const handleDeleteLeadTask = async (taskId: string) => {
    if (!activeLead) return;
    try {
      const res = await api.deleteLeadTask(activeLead.id, taskId);
      setActiveLead(res.lead);
      await onRefresh();
    } catch (err: any) {
      onNotify('error', err.message || 'Failed to delete task');
    }
  };

  const handleScheduleViewingFromLead = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeLead || !leadViewingPropertyId || !leadViewingDate) return;
    setSaving(true);
    try {
      const res = await api.createAppointment({
        leadId: activeLead.id,
        propertyId: leadViewingPropertyId,
        clientUserId: activeLead.clientUserId,
        clientName: activeLead.name,
        clientEmail: activeLead.email,
        clientPhone: activeLead.phone,
        agentUserId: editAssignedTo || activeLead.assignedToUserId,
        scheduledDate: leadViewingDate,
        scheduledTime: leadViewingTime,
        meetingType: leadViewingType,
        status: 'confirmed',
        notes: leadViewingNotes.trim() || `Scheduled directly from CRM Dossier (${activeLead.name})`
      });
      setShowLeadViewingForm(false);
      setLeadViewingNotes('');
      onNotify(
        'success',
        res.conflictWarning ? `Viewing booked. ${res.conflictWarning}` : 'Viewing appointment scheduled and synced to timeline.'
      );
      await onRefresh();
      await loadCrmDetails();
      const updated = (await api.getLeads()).leads.find(l => l.id === activeLead.id);
      if (updated) {
        setActiveLead(updated);
        setEditStatus(updated.status);
        setEditFollowUp(updated.nextFollowUpDate || '');
      }
    } catch (err: any) {
      onNotify('error', err.message || 'Could not schedule viewing');
    } finally {
      setSaving(false);
    }
  };

  const handleConvertLeadToDeal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeLead) return;
    setSaving(true);
    try {
      const res = await api.convertLeadToDeal(activeLead.id, {
        transactionValue: dealValueDraft ? Number(dealValueDraft) : undefined,
        commissionPercentage: dealCommissionPct ? Number(dealCommissionPct) : 2.5,
        notes: dealNotesDraft.trim() || undefined
      });
      setActiveLead(res.lead);
      setEditStatus(res.lead.status);
      setEditScore(res.lead.leadScore ?? 100);
      setShowConvertDealForm(false);
      onNotify('success', `Converted to Finance Deal (${res.deal.currency} ${res.deal.transactionValue.toLocaleString()}).`);
      await onRefresh();
      await loadCrmDetails();
    } catch (err: any) {
      onNotify('error', err.message || 'Deal conversion failed');
    } finally {
      setSaving(false);
    }
  };

  const handleAppointmentStatus = async (id: string, status: string) => {
    try {
      await api.updateAppointmentStatus(id, status);
      await loadCrmDetails();
      onNotify('success', `Appointment marked as ${status.replace(/_/g, ' ')}.`);
    } catch (err: any) {
      onNotify('error', err.message || 'Appointment update failed');
    }
  };

  const openManageApptModal = (appt: ViewingAppointment) => {
    setEditingAppt(appt);
    setApptEditForm({
      scheduledDate: appt.scheduledDate,
      scheduledTime: appt.scheduledTime,
      durationMinutes: String(appt.durationMinutes || 45),
      agentUserId: appt.agentUserId || '',
      meetingType: appt.meetingType,
      meetingLink: appt.meetingLink || '',
      status: appt.status,
      notes: appt.notes || '',
      staffNotes: appt.staffNotes || ''
    });
  };

  const handleSaveAppointmentEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingAppt) return;
    setSaving(true);
    try {
      await api.updateAppointment(editingAppt.id, {
        scheduledDate: apptEditForm.scheduledDate,
        scheduledTime: apptEditForm.scheduledTime,
        durationMinutes: Number(apptEditForm.durationMinutes) || 45,
        agentUserId: apptEditForm.agentUserId,
        meetingType: apptEditForm.meetingType,
        meetingLink: apptEditForm.meetingLink.trim(),
        status: apptEditForm.status,
        notes: apptEditForm.notes,
        staffNotes: apptEditForm.staffNotes
      });
      setEditingAppt(null);
      onNotify('success', 'Viewing appointment updated.');
      await loadCrmDetails();
    } catch (err: any) {
      onNotify('error', err.message || 'Could not update appointment');
    } finally {
      setSaving(false);
    }
  };

  const handleCreateStaffAppointment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newAppt.propertyId || !newAppt.clientName || !newAppt.scheduledDate) return;
    setSaving(true);
    try {
      const res = await api.createAppointment({
        ...newAppt,
        durationMinutes: Number(newAppt.durationMinutes) || 45
      });
      setShowCreateApptModal(false);
      setNewAppt({
        propertyId: '',
        clientName: '',
        clientEmail: '',
        clientPhone: '',
        agentUserId: '',
        scheduledDate: todayIso,
        scheduledTime: '11:00',
        durationMinutes: '45',
        meetingType: 'in_person',
        meetingLink: '',
        status: 'confirmed',
        notes: '',
        staffNotes: ''
      });
      onNotify(
        'success',
        res.conflictWarning ? `Viewing created. ${res.conflictWarning}` : 'Viewing appointment scheduled.'
      );
      await loadCrmDetails();
    } catch (err: any) {
      onNotify('error', err.message || 'Could not schedule appointment');
    } finally {
      setSaving(false);
    }
  };

  const handleSendReminder = async (id: string) => {
    try {
      await api.sendAppointmentReminder(id);
      await loadCrmDetails();
      onNotify('success', 'Viewing reminder dispatched to client.');
    } catch (err: any) {
      onNotify('error', err.message || 'Failed to send reminder');
    }
  };

  const handleConciergeStatusUpdate = async (id: string, status: ConciergeRequestStatus, staffNotes?: string) => {
    try {
      const res = await api.updateAdminConciergeRequest(id, {
        status,
        ...(staffNotes !== undefined ? { staffNotes } : {})
      });
      setConciergeRequests(prev => prev.map(r => (r.id === id ? res.request : r)));
      onNotify('success', `Concierge request marked as ${status.replace(/_/g, ' ')}.`);
    } catch (err: any) {
      onNotify('error', err.message || 'Concierge update failed');
    }
  };

  const handleExportCsv = async () => {
    try {
      await downloadAuthenticatedFile('/api/crm/export/csv', `crm-leads-${Date.now()}.csv`);
      onNotify('success', 'CRM leads CSV downloaded.');
    } catch (err: any) {
      onNotify('error', err.message || 'CSV export failed');
    }
  };

  const handleExportAppointmentsCsv = async () => {
    try {
      await downloadAuthenticatedFile('/api/crm/appointments/export/csv', `viewing-appointments-${Date.now()}.csv`);
      onNotify('success', 'Viewing appointments CSV downloaded.');
    } catch (err: any) {
      onNotify('error', err.message || 'Appointments CSV export failed');
    }
  };

  const columns = [
    { id: 'new', label: 'New Inquiries', color: 'border-blue-500' },
    { id: 'contacted', label: 'Contacted', color: 'border-purple-500' },
    { id: 'follow_up_required', label: 'Follow-Up Due', color: 'border-amber-500' },
    { id: 'viewing_scheduled', label: 'Viewing Set', color: 'border-sky-500' },
    { id: 'negotiation', label: 'Negotiation', color: 'border-indigo-500' },
    { id: 'won', label: 'Won / Settled', color: 'border-emerald-500' }
  ];

  const calendarCells = useMemo(
    () => getMonthDaysGrid(calendarMonth.year, calendarMonth.month),
    [calendarMonth]
  );

  const monthTitle = new Date(calendarMonth.year, calendarMonth.month, 1).toLocaleDateString('en-US', {
    month: 'long',
    year: 'numeric'
  });

  const selectedDayAppointments = useMemo(
    () => filteredAppointments.filter(a => a.scheduledDate === selectedCalDate),
    [filteredAppointments, selectedCalDate]
  );

  const allTableSelected =
    filteredLeads.length > 0 && filteredLeads.every(l => selectedLeadIds.includes(l.id));

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-serif text-2xl font-bold text-stone-900 dark:text-white">
            CRM, Pipeline &amp; Viewing Appointments
          </h2>
          <p className="text-xs text-stone-600 dark:text-stone-400">
            Lead scoring, follow-up task checklists, conflict-aware viewing scheduling, and one-click deal conversion.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {hasPermission('crm', 'create') && (
            <button
              type="button"
              onClick={() => setShowCreateModal(true)}
              className="inline-flex items-center gap-1.5 bg-amber-600 hover:bg-amber-500 text-stone-950 font-bold px-4 py-2 rounded-lg text-xs uppercase tracking-wider cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Lead</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setNewAppt(prev => ({ ...prev, propertyId: properties[0]?.id || '' }));
              setShowCreateApptModal(true);
            }}
            className="inline-flex items-center gap-1.5 bg-stone-900 dark:bg-stone-800 hover:bg-stone-800 dark:hover:bg-stone-700 text-amber-300 dark:text-white font-semibold px-4 py-2 rounded-lg text-xs border border-stone-700 cursor-pointer whitespace-nowrap"
          >
            <Calendar className="w-3.5 h-3.5" />
            <span>Schedule Viewing</span>
          </button>
          {hasPermission('crm', 'export') && (
            <button
              type="button"
              onClick={viewMode === 'appointments' ? handleExportAppointmentsCsv : handleExportCsv}
              className="inline-flex items-center gap-1.5 bg-stone-200 dark:bg-stone-800 hover:bg-stone-300 dark:hover:bg-stone-700 text-stone-800 dark:text-stone-200 px-3.5 py-2 rounded-lg text-xs font-semibold cursor-pointer border border-stone-300 dark:border-stone-700 whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              <span>{viewMode === 'appointments' ? 'Export Viewings' : 'Export CSV'}</span>
            </button>
          )}
        </div>
      </div>

      {/* KPI Metrics Row */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        <button
          type="button"
          onClick={() => {
            setViewMode('pipeline');
            setQuickFilter('all');
          }}
          className="text-left bg-white dark:bg-stone-950 border border-stone-200 dark:border-stone-800 hover:border-amber-500/60 rounded-xl p-3.5 transition-colors cursor-pointer"
        >
          <p className="text-[10px] font-semibold uppercase tracking-wider text-stone-500">Total Leads</p>
          <p className="font-serif text-2xl font-bold text-stone-900 dark:text-white tabular-nums mt-0.5">
            {computedAnalytics.total}
          </p>
          <p className="text-[11px] text-stone-500 tabular-nums">{computedAnalytics.activeCount} active in pipeline</p>
        </button>

        <div className="bg-white dark:bg-stone-950 border border-stone-200 dark:border-stone-800 rounded-xl p-3.5">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-stone-500">Conversion Rate</p>
          <p className="font-serif text-2xl font-bold text-emerald-700 dark:text-emerald-400 tabular-nums mt-0.5">
            {computedAnalytics.conversionRate}%
          </p>
          <p className="text-[11px] text-stone-500 tabular-nums">{computedAnalytics.wonCount} won deals</p>
        </div>

        <div className="bg-white dark:bg-stone-950 border border-stone-200 dark:border-stone-800 rounded-xl p-3.5">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-stone-500">Avg Lead Score</p>
          <p className="font-serif text-2xl font-bold text-amber-700 dark:text-amber-400 tabular-nums mt-0.5">
            {computedAnalytics.avgLeadScore}
            <span className="text-xs font-normal text-stone-400"> / 100</span>
          </p>
          <p className="text-[11px] text-stone-500 tabular-nums">{computedAnalytics.vipHighCount} VIP &amp; high</p>
        </div>

        <button
          type="button"
          onClick={() => {
            setViewMode('table');
            setQuickFilter(prev => (prev === 'overdue' ? 'all' : 'overdue'));
          }}
          className={`text-left border rounded-xl p-3.5 transition-colors cursor-pointer ${
            quickFilter === 'overdue'
              ? 'bg-red-50 dark:bg-red-950/30 border-red-400 dark:border-red-800'
              : 'bg-white dark:bg-stone-950 border-stone-200 dark:border-stone-800 hover:border-red-400/60'
          }`}
        >
          <p className="text-[10px] font-semibold uppercase tracking-wider text-stone-500">Overdue Follow-Ups</p>
          <p className={`font-serif text-2xl font-bold tabular-nums mt-0.5 ${
            computedAnalytics.overdueFollowUps > 0 ? 'text-red-600 dark:text-red-400' : 'text-stone-900 dark:text-white'
          }`}>
            {computedAnalytics.overdueFollowUps}
          </p>
          <p className="text-[11px] text-stone-500">Click to filter overdue</p>
        </button>

        <button
          type="button"
          onClick={() => {
            setViewMode('table');
            setQuickFilter(prev => (prev === 'unassigned' ? 'all' : 'unassigned'));
          }}
          className={`text-left border rounded-xl p-3.5 transition-colors cursor-pointer ${
            quickFilter === 'unassigned'
              ? 'bg-amber-50 dark:bg-amber-950/30 border-amber-400'
              : 'bg-white dark:bg-stone-950 border-stone-200 dark:border-stone-800 hover:border-amber-500/60'
          }`}
        >
          <p className="text-[10px] font-semibold uppercase tracking-wider text-stone-500">Unassigned</p>
          <p className="font-serif text-2xl font-bold text-stone-900 dark:text-white tabular-nums mt-0.5">
            {computedAnalytics.unassignedCount}
          </p>
          <p className="text-[11px] text-stone-500">Click to assign advisors</p>
        </button>

        <button
          type="button"
          onClick={() => setViewMode('appointments')}
          className="text-left bg-white dark:bg-stone-950 border border-stone-200 dark:border-stone-800 hover:border-amber-500/60 rounded-xl p-3.5 transition-colors cursor-pointer"
        >
          <p className="text-[10px] font-semibold uppercase tracking-wider text-stone-500">Upcoming Viewings</p>
          <p className="font-serif text-2xl font-bold text-sky-700 dark:text-sky-400 tabular-nums mt-0.5">
            {computedAnalytics.upcomingAppointmentsCount}
          </p>
          <p className="text-[11px] text-stone-500 tabular-nums">{appointments.length} total scheduled</p>
        </button>
      </div>

      {/* Sub-navigation & Filters */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 bg-white dark:bg-stone-950 p-3 rounded-xl border border-stone-200 dark:border-stone-800 text-xs">
        <div className="flex flex-wrap items-center gap-1">
          <button
            type="button"
            onClick={() => setViewMode('pipeline')}
            className={`px-3 py-1.5 rounded-lg font-semibold cursor-pointer whitespace-nowrap ${
              viewMode === 'pipeline'
                ? 'bg-amber-600 text-stone-950'
                : 'text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-white'
            }`}
          >
            Kanban Pipeline ({filteredLeads.length})
          </button>
          <button
            type="button"
            onClick={() => setViewMode('table')}
            className={`px-3 py-1.5 rounded-lg font-semibold cursor-pointer whitespace-nowrap ${
              viewMode === 'table'
                ? 'bg-amber-600 text-stone-950'
                : 'text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-white'
            }`}
          >
            All Leads List
          </button>
          <button
            type="button"
            onClick={() => setViewMode('appointments')}
            className={`px-3 py-1.5 rounded-lg font-semibold cursor-pointer whitespace-nowrap ${
              viewMode === 'appointments'
                ? 'bg-amber-600 text-stone-950'
                : 'text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-white'
            }`}
          >
            Viewing Appointments ({appointments.length})
          </button>
          <button
            type="button"
            onClick={() => setViewMode('concierge')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-semibold cursor-pointer whitespace-nowrap ${
              viewMode === 'concierge'
                ? 'bg-amber-600 text-stone-950'
                : 'text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-white'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>Concierge Desk ({conciergeRequests.length})</span>
          </button>
        </div>

        {(viewMode === 'pipeline' || viewMode === 'table') && (
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Quick lead filter"
              value={quickFilter}
              onChange={(e) => setQuickFilter(e.target.value as any)}
              className="bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg px-2.5 py-1.5 text-stone-900 dark:text-white text-xs"
            >
              <option value="all">All Leads</option>
              <option value="overdue">Overdue Follow-Ups</option>
              <option value="vip_high">VIP &amp; High Priority</option>
              <option value="unassigned">Unassigned Only</option>
            </select>
            <select
              aria-label="Filter by source"
              value={sourceFilter}
              onChange={(e) => setSourceFilter(e.target.value)}
              className="bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg px-2.5 py-1.5 text-stone-900 dark:text-white text-xs"
            >
              <option value="all">All Sources</option>
              {uniqueSources.map(s => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
            <select
              aria-label="Filter by priority"
              value={priorityFilter}
              onChange={(e) => setPriorityFilter(e.target.value)}
              className="bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg px-2.5 py-1.5 text-stone-900 dark:text-white text-xs"
            >
              <option value="all">All Priorities</option>
              <option value="vip">VIP</option>
              <option value="high">High</option>
              <option value="medium">Medium</option>
              <option value="low">Low</option>
            </select>
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-stone-600 dark:text-stone-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search leads, tags..."
                className="pl-8 pr-3 py-1.5 bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg text-stone-900 dark:text-white text-xs"
              />
            </div>
          </div>
        )}

        {viewMode === 'appointments' && (
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-lg border border-stone-300 dark:border-stone-700 overflow-hidden">
              <button
                type="button"
                onClick={() => setApptDisplayMode('list')}
                className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold cursor-pointer ${
                  apptDisplayMode === 'list'
                    ? 'bg-stone-900 text-amber-300 dark:bg-amber-600 dark:text-stone-950'
                    : 'bg-stone-50 dark:bg-stone-900 text-stone-600 dark:text-stone-400'
                }`}
              >
                <List className="w-3.5 h-3.5" />
                <span>List</span>
              </button>
              <button
                type="button"
                onClick={() => setApptDisplayMode('calendar')}
                className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold cursor-pointer ${
                  apptDisplayMode === 'calendar'
                    ? 'bg-stone-900 text-amber-300 dark:bg-amber-600 dark:text-stone-950'
                    : 'bg-stone-50 dark:bg-stone-900 text-stone-600 dark:text-stone-400'
                }`}
              >
                <CalendarDays className="w-3.5 h-3.5" />
                <span>Calendar</span>
              </button>
            </div>
            <select
              aria-label="Filter appointments by status"
              value={apptStatusFilter}
              onChange={(e) => setApptStatusFilter(e.target.value)}
              className="bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg px-2.5 py-1.5 text-stone-900 dark:text-white text-xs"
            >
              <option value="all">All Statuses</option>
              <option value="requested">Requested</option>
              <option value="confirmed">Confirmed</option>
              <option value="rescheduled">Rescheduled</option>
              <option value="completed">Completed</option>
              <option value="cancelled">Cancelled</option>
              <option value="no_show">No-Show</option>
            </select>
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-stone-600 dark:text-stone-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                value={apptSearch}
                onChange={(e) => setApptSearch(e.target.value)}
                placeholder="Search property, client, advisor..."
                className="pl-8 pr-3 py-1.5 bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg text-stone-900 dark:text-white text-xs"
              />
            </div>
          </div>
        )}
      </div>

      {/* Kanban Pipeline View */}
      {viewMode === 'pipeline' && (
        <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-6 gap-3 text-xs">
          {columns.map((col, colIndex) => {
            const colLeads = filteredLeads.filter(l => l.status === col.id);
            return (
              <div
                key={col.id}
                className="bg-white dark:bg-stone-950 rounded-xl p-3 border border-stone-200 dark:border-stone-800 flex flex-col h-[560px]"
              >
                <div className={`border-t-2 ${col.color} pt-2 pb-2 flex items-center justify-between font-bold text-stone-900 dark:text-white text-[11px]`}>
                  <span>{col.label}</span>
                  <span className="text-stone-500 dark:text-stone-400 tabular-nums">{colLeads.length}</span>
                </div>
                <div className="flex-1 overflow-y-auto space-y-2 pr-0.5">
                  {colLeads.map(lead => {
                    const overdue = isLeadOverdue(lead);
                    const openTasks = (lead.tasks || []).filter(t => !t.completed).length;
                    return (
                      <div
                        key={lead.id}
                        onClick={() => openLeadDetail(lead)}
                        className="bg-stone-50 dark:bg-stone-900 hover:border-amber-500/60 p-3 rounded-lg border border-stone-200 dark:border-stone-800 space-y-1.5 cursor-pointer transition-colors"
                      >
                        <div className="flex items-start justify-between gap-1.5">
                          <span className="font-bold text-stone-900 dark:text-white truncate">{lead.name}</span>
                          <span className={`text-[9px] uppercase font-bold shrink-0 ${
                            lead.priority === 'vip'
                              ? 'text-amber-700 dark:text-amber-400'
                              : lead.priority === 'high'
                                ? 'text-red-600 dark:text-red-400'
                                : 'text-stone-500'
                          }`}>
                            {lead.priority || 'medium'} · {lead.leadScore ?? 50}
                          </span>
                        </div>
                        <p className="text-[11px] text-stone-600 dark:text-stone-400 truncate">
                          {lead.propertyTitle || 'General Advisory'}
                        </p>
                        {typeof lead.estimatedBudget === 'number' && lead.estimatedBudget > 0 && (
                          <p className="text-[10px] font-semibold text-stone-800 dark:text-stone-200 tabular-nums">
                            {formatPrice(lead.estimatedBudget, undefined, lead.estimatedCurrency || 'USD')}
                          </p>
                        )}
                        {lead.nextFollowUpDate && (
                          <p className={`text-[10px] flex items-center gap-1 tabular-nums ${
                            overdue ? 'text-red-600 dark:text-red-400 font-semibold' : 'text-amber-700 dark:text-amber-400'
                          }`}>
                            <Calendar className="w-3 h-3 shrink-0" />
                            <span>{overdue ? 'Overdue: ' : 'Due: '}{lead.nextFollowUpDate}</span>
                          </p>
                        )}
                        {openTasks > 0 && (
                          <p className="text-[10px] text-stone-500 tabular-nums">
                            {openTasks} pending task{openTasks === 1 ? '' : 's'}
                          </p>
                        )}
                        <div className="pt-1 border-t border-stone-200/70 dark:border-stone-800 flex items-center justify-between text-[10px] gap-1">
                          <span className="text-stone-500 truncate">{lead.assignedToName || 'Unassigned'}</span>
                          <div className="flex items-center gap-1.5 shrink-0">
                            {colIndex < columns.length - 1 && (
                              <button
                                type="button"
                                title="Advance to next stage"
                                onClick={(e) => handleQuickAdvanceStage(e, lead)}
                                className="p-0.5 text-stone-500 hover:text-amber-600 cursor-pointer"
                              >
                                <ArrowRight className="w-3 h-3" />
                              </button>
                            )}
                            <span className="text-amber-700 dark:text-amber-400 font-semibold">Dossier</span>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Table View with Bulk Actions */}
      {viewMode === 'table' && (
        <div className="space-y-3">
          {selectedLeadIds.length > 0 && (
            <div className="bg-stone-900 dark:bg-stone-950 border border-amber-500/40 rounded-xl p-3 flex flex-wrap items-center justify-between gap-3 text-xs text-white">
              <span className="font-semibold text-amber-300 tabular-nums">
                {selectedLeadIds.length} lead{selectedLeadIds.length === 1 ? '' : 's'} selected
              </span>
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={bulkStatus}
                  onChange={(e) => setBulkStatus(e.target.value)}
                  className="bg-stone-800 border border-stone-700 rounded-lg px-2.5 py-1.5 text-xs text-white"
                >
                  <option value="">Stage (Keep)</option>
                  <option value="new">New</option>
                  <option value="contacted">Contacted</option>
                  <option value="follow_up_required">Follow-Up Required</option>
                  <option value="viewing_scheduled">Viewing Scheduled</option>
                  <option value="negotiation">Negotiation</option>
                  <option value="won">Won</option>
                  <option value="lost">Lost</option>
                </select>
                <select
                  value={bulkPriority}
                  onChange={(e) => setBulkPriority(e.target.value)}
                  className="bg-stone-800 border border-stone-700 rounded-lg px-2.5 py-1.5 text-xs text-white"
                >
                  <option value="">Priority (Keep)</option>
                  <option value="vip">VIP</option>
                  <option value="high">High</option>
                  <option value="medium">Medium</option>
                  <option value="low">Low</option>
                </select>
                <select
                  value={bulkAdvisorId}
                  onChange={(e) => setBulkAdvisorId(e.target.value)}
                  className="bg-stone-800 border border-stone-700 rounded-lg px-2.5 py-1.5 text-xs text-white"
                >
                  <option value="">Advisor (Keep)</option>
                  <option value="unassign">Set Unassigned</option>
                  {staffUsers.map(u => (
                    <option key={u.id} value={u.id}>{u.name}</option>
                  ))}
                </select>
                <button
                  type="button"
                  disabled={bulkApplying}
                  onClick={handleBulkApply}
                  className="px-3.5 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-500 text-stone-950 font-bold cursor-pointer whitespace-nowrap"
                >
                  {bulkApplying ? 'Applying...' : 'Apply Bulk Update'}
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedLeadIds([])}
                  className="px-2.5 py-1.5 text-stone-300 hover:text-white cursor-pointer"
                >
                  Clear
                </button>
              </div>
            </div>
          )}

          <div className="bg-white dark:bg-stone-950 rounded-2xl border border-stone-200 dark:border-stone-800 overflow-x-auto text-xs">
            <table className="w-full text-left border-collapse min-w-[920px]">
              <thead className="bg-stone-50 dark:bg-stone-900 text-stone-600 dark:text-stone-400 uppercase text-[10px] tracking-wider border-b border-stone-200 dark:border-stone-800">
                <tr>
                  <th className="p-3.5 w-8">
                    <button
                      type="button"
                      aria-label="Select all leads"
                      onClick={() =>
                        setSelectedLeadIds(allTableSelected ? [] : filteredLeads.map(l => l.id))
                      }
                      className="text-stone-500 hover:text-amber-600 cursor-pointer"
                    >
                      {allTableSelected ? <CheckSquare className="w-4 h-4 text-amber-600" /> : <Square className="w-4 h-4" />}
                    </button>
                  </th>
                  <th className="p-3.5">Client &amp; Source</th>
                  <th className="p-3.5">Property / Budget</th>
                  <th className="p-3.5">Score</th>
                  <th className="p-3.5">Priority</th>
                  <th className="p-3.5">Status</th>
                  <th className="p-3.5">Advisor</th>
                  <th className="p-3.5">Follow-Up &amp; Tasks</th>
                  <th className="p-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-200 dark:divide-stone-800">
                {filteredLeads.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="p-8 text-center text-stone-500">
                      No leads match the selected filters.
                    </td>
                  </tr>
                ) : (
                  filteredLeads.map(lead => {
                    const selected = selectedLeadIds.includes(lead.id);
                    const overdue = isLeadOverdue(lead);
                    const totalTasks = (lead.tasks || []).length;
                    const doneTasks = (lead.tasks || []).filter(t => t.completed).length;

                    return (
                      <tr key={lead.id} className="hover:bg-stone-50 dark:hover:bg-stone-900/60">
                        <td className="p-3.5">
                          <button
                            type="button"
                            aria-label={`Select ${lead.name}`}
                            onClick={() =>
                              setSelectedLeadIds(prev =>
                                prev.includes(lead.id) ? prev.filter(x => x !== lead.id) : [...prev, lead.id]
                              )
                            }
                            className="text-stone-500 hover:text-amber-600 cursor-pointer"
                          >
                            {selected ? <CheckSquare className="w-4 h-4 text-amber-600" /> : <Square className="w-4 h-4" />}
                          </button>
                        </td>
                        <td className="p-3.5">
                          <span className="font-bold text-stone-900 dark:text-white block">{lead.name}</span>
                          <span className="text-[10px] text-stone-600 dark:text-stone-400 block">
                            {lead.email} {lead.phone ? `· ${lead.phone}` : ''}
                          </span>
                          <span className="text-[10px] text-stone-500">{lead.source || 'Direct'}</span>
                        </td>
                        <td className="p-3.5">
                          <span className="text-stone-800 dark:text-stone-200 block">{lead.propertyTitle || 'General Advisory'}</span>
                          {typeof lead.estimatedBudget === 'number' && lead.estimatedBudget > 0 && (
                            <span className="text-[11px] font-semibold text-amber-700 dark:text-amber-400 tabular-nums">
                              {formatPrice(lead.estimatedBudget, undefined, lead.estimatedCurrency || 'USD')}
                            </span>
                          )}
                        </td>
                        <td className="p-3.5 font-bold tabular-nums text-stone-900 dark:text-white">
                          {lead.leadScore ?? 50}
                          <span className="text-[10px] font-normal text-stone-400">/100</span>
                        </td>
                        <td className="p-3.5 uppercase font-bold text-[10px] text-amber-600 dark:text-amber-400">
                          {lead.priority || 'medium'}
                        </td>
                        <td className="p-3.5 uppercase text-[10px] font-semibold text-stone-800 dark:text-stone-200">
                          {lead.status.replace(/_/g, ' ')}
                        </td>
                        <td className="p-3.5 text-stone-600 dark:text-stone-400">
                          {lead.assignedToName || 'Unassigned'}
                        </td>
                        <td className="p-3.5 tabular-nums">
                          <span className={`block text-[11px] ${overdue ? 'text-red-600 dark:text-red-400 font-semibold' : 'text-stone-600 dark:text-stone-400'}`}>
                            {lead.nextFollowUpDate ? (overdue ? `Overdue (${lead.nextFollowUpDate})` : lead.nextFollowUpDate) : '—'}
                          </span>
                          {totalTasks > 0 && (
                            <span className="text-[10px] text-stone-500">
                              Tasks: {doneTasks}/{totalTasks}
                            </span>
                          )}
                        </td>
                        <td className="p-3.5 text-right">
                          <button
                            type="button"
                            onClick={() => openLeadDetail(lead)}
                            className="text-amber-600 dark:text-amber-400 hover:underline font-semibold cursor-pointer whitespace-nowrap"
                          >
                            Open Dossier
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Appointments View (List & Calendar) */}
      {viewMode === 'appointments' && (
        <>
          {apptDisplayMode === 'list' ? (
            <div className="bg-white dark:bg-stone-950 rounded-2xl border border-stone-200 dark:border-stone-800 overflow-x-auto text-xs">
              <table className="w-full text-left border-collapse min-w-[920px]">
                <thead className="bg-stone-50 dark:bg-stone-900 text-stone-600 dark:text-stone-400 uppercase text-[10px] tracking-wider border-b border-stone-200 dark:border-stone-800">
                  <tr>
                    <th className="p-3.5">Property &amp; Format</th>
                    <th className="p-3.5">Client</th>
                    <th className="p-3.5">Advisor</th>
                    <th className="p-3.5">Date &amp; Time</th>
                    <th className="p-3.5">Status</th>
                    <th className="p-3.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-200 dark:divide-stone-800">
                  {filteredAppointments.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="p-8 text-center text-stone-500">
                        No viewing appointments match the current filter.
                      </td>
                    </tr>
                  ) : (
                    filteredAppointments.map(appt => {
                      const conflictIds = apptConflicts[appt.id] || [];
                      const safeLink = getSafeExternalUrl(appt.meetingLink);
                      return (
                        <tr key={appt.id} className="hover:bg-stone-50 dark:hover:bg-stone-900/60 align-top">
                          <td className="p-3.5 space-y-1">
                            <span className="font-bold text-stone-900 dark:text-white block">{appt.propertyTitle}</span>
                            <span className="capitalize text-[11px] text-stone-500 dark:text-stone-400 block">
                              {appt.meetingType.replace(/_/g, ' ')} · {appt.durationMinutes || 45} min
                            </span>
                            {safeLink && (
                              <a
                                href={safeLink}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 text-[10px] text-amber-700 dark:text-amber-400 hover:underline"
                              >
                                <Video className="w-3 h-3" />
                                <span>Meeting Link</span>
                                <ExternalLink className="w-2.5 h-2.5" />
                              </a>
                            )}
                          </td>
                          <td className="p-3.5">
                            <span className="block text-stone-800 dark:text-stone-200 font-medium">{appt.clientName}</span>
                            <span className="text-[10px] text-stone-600 dark:text-stone-400 block">
                              {appt.clientEmail} {appt.clientPhone ? `· ${appt.clientPhone}` : ''}
                            </span>
                            {typeof appt.clientRating === 'number' && (
                              <span className="inline-flex items-center gap-1 text-[10px] text-amber-600 dark:text-amber-400 mt-0.5 tabular-nums">
                                <Star className="w-3 h-3 fill-amber-500 text-amber-500" />
                                <span>{appt.clientRating}/5</span>
                              </span>
                            )}
                          </td>
                          <td className="p-3.5 text-stone-700 dark:text-stone-300">
                            {appt.agentName || 'Unassigned'}
                          </td>
                          <td className="p-3.5 tabular-nums space-y-0.5">
                            <span className="font-mono text-amber-700 dark:text-amber-300 block">
                              {appt.scheduledDate} at {appt.scheduledTime}
                            </span>
                            {appt.rescheduledFrom && (
                              <span className="block text-[10px] text-stone-500">
                                Prev: {appt.rescheduledFrom}
                              </span>
                            )}
                            {conflictIds.length > 0 && (
                              <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-red-600 dark:text-red-400">
                                <AlertTriangle className="w-3 h-3" />
                                <span>Slot conflict ({conflictIds.length})</span>
                              </span>
                            )}
                            {appt.reminderSentAt && (
                              <span className="block text-[10px] text-emerald-700 dark:text-emerald-400">
                                Reminded {new Date(appt.reminderSentAt).toLocaleDateString()}
                              </span>
                            )}
                          </td>
                          <td className="p-3.5">
                            <span className={`text-[10px] font-bold uppercase tracking-wider ${
                              appt.status === 'confirmed'
                                ? 'text-emerald-700 dark:text-emerald-400'
                                : appt.status === 'completed'
                                  ? 'text-sky-700 dark:text-sky-400'
                                  : appt.status === 'cancelled' || appt.status === 'no_show'
                                    ? 'text-red-600 dark:text-red-400'
                                    : 'text-amber-700 dark:text-amber-300'
                            }`}>
                              {appt.status.replace(/_/g, ' ')}
                            </span>
                          </td>
                          <td className="p-3.5 text-right">
                            <div className="flex flex-wrap items-center justify-end gap-1.5">
                              {appt.status === 'requested' && (
                                <button
                                  type="button"
                                  onClick={() => handleAppointmentStatus(appt.id, 'confirmed')}
                                  className="px-2 py-1 bg-emerald-600 hover:bg-emerald-500 text-white rounded text-[10px] font-bold cursor-pointer whitespace-nowrap"
                                >
                                  Confirm
                                </button>
                              )}
                              {appt.status === 'confirmed' && (
                                <button
                                  type="button"
                                  onClick={() => handleAppointmentStatus(appt.id, 'completed')}
                                  className="px-2 py-1 bg-sky-600 hover:bg-sky-500 text-white rounded text-[10px] font-bold cursor-pointer whitespace-nowrap"
                                >
                                  Complete
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => openManageApptModal(appt)}
                                className="px-2 py-1 bg-stone-200 dark:bg-stone-800 hover:bg-amber-600 hover:text-stone-950 text-stone-800 dark:text-stone-200 rounded text-[10px] font-semibold cursor-pointer whitespace-nowrap"
                              >
                                Manage
                              </button>
                              {appt.status !== 'cancelled' && appt.status !== 'completed' && (
                                <button
                                  type="button"
                                  onClick={() => handleSendReminder(appt.id)}
                                  title="Send viewing reminder"
                                  className="inline-flex items-center gap-1 px-2 py-1 border border-stone-300 dark:border-stone-700 hover:border-amber-500 rounded text-[10px] text-stone-700 dark:text-stone-300 cursor-pointer whitespace-nowrap"
                                >
                                  <BellRing className="w-3 h-3" />
                                  <span>Remind</span>
                                </button>
                              )}
                              {appt.status !== 'cancelled' && appt.status !== 'completed' && (
                                <button
                                  type="button"
                                  onClick={() => handleAppointmentStatus(appt.id, 'cancelled')}
                                  className="px-2 py-1 border border-red-300 dark:border-red-900/70 text-red-600 dark:text-red-400 rounded text-[10px] cursor-pointer whitespace-nowrap"
                                >
                                  Cancel
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          ) : (
            /* Monthly Calendar Grid View */
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
              <div className="lg:col-span-8 bg-white dark:bg-stone-950 rounded-2xl border border-stone-200 dark:border-stone-800 p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="font-serif text-lg font-bold text-stone-900 dark:text-white">{monthTitle}</h3>
                  <div className="flex items-center gap-1.5 text-xs">
                    <button
                      type="button"
                      onClick={() =>
                        setCalendarMonth(prev =>
                          prev.month === 0 ? { year: prev.year - 1, month: 11 } : { year: prev.year, month: prev.month - 1 }
                        )
                      }
                      aria-label="Previous month"
                      className="p-1.5 rounded-lg border border-stone-200 dark:border-stone-800 hover:border-amber-500 cursor-pointer"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const now = new Date();
                        setCalendarMonth({ year: now.getFullYear(), month: now.getMonth() });
                        setSelectedCalDate(todayIso);
                      }}
                      className="px-2.5 py-1 rounded-lg border border-stone-200 dark:border-stone-800 hover:border-amber-500 text-xs font-semibold cursor-pointer"
                    >
                      Today
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setCalendarMonth(prev =>
                          prev.month === 11 ? { year: prev.year + 1, month: 0 } : { year: prev.year, month: prev.month + 1 }
                        )
                      }
                      aria-label="Next month"
                      className="p-1.5 rounded-lg border border-stone-200 dark:border-stone-800 hover:border-amber-500 cursor-pointer"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-7 gap-1 text-[10px] font-semibold uppercase tracking-wider text-stone-500 text-center pb-1">
                  {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map(d => (
                    <div key={d}>{d}</div>
                  ))}
                </div>

                <div className="grid grid-cols-7 gap-1 tabular-nums">
                  {calendarCells.map(cell => {
                    const dayAppts = filteredAppointments.filter(a => a.scheduledDate === cell.dateStr);
                    const isSelected = cell.dateStr === selectedCalDate;
                    const isToday = cell.dateStr === todayIso;
                    return (
                      <button
                        key={cell.dateStr}
                        type="button"
                        onClick={() => setSelectedCalDate(cell.dateStr)}
                        className={`min-h-[82px] p-1.5 rounded-lg border text-left flex flex-col justify-between transition-colors cursor-pointer ${
                          isSelected
                            ? 'border-amber-500 bg-amber-50/70 dark:bg-amber-950/30'
                            : cell.inMonth
                              ? 'border-stone-200 dark:border-stone-800 bg-stone-50/50 dark:bg-stone-900/50 hover:border-stone-400'
                              : 'border-stone-100 dark:border-stone-900 opacity-45'
                        }`}
                      >
                        <span className={`text-[11px] font-semibold ${
                          isToday ? 'text-amber-700 dark:text-amber-400 underline' : 'text-stone-700 dark:text-stone-300'
                        }`}>
                          {cell.day}
                        </span>
                        <div className="space-y-0.5 w-full overflow-hidden">
                          {dayAppts.slice(0, 2).map(a => (
                            <div
                              key={a.id}
                              className={`text-[10px] truncate px-1 py-0.5 rounded font-medium ${
                                a.status === 'confirmed'
                                  ? 'bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300'
                                  : a.status === 'cancelled'
                                    ? 'bg-red-100 dark:bg-red-950 text-red-700 dark:text-red-300'
                                    : 'bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-300'
                              }`}
                            >
                              {a.scheduledTime} {a.clientName.split(' ')[0]}
                            </div>
                          ))}
                          {dayAppts.length > 2 && (
                            <span className="text-[9px] text-stone-500 block">+{dayAppts.length - 2} more</span>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="lg:col-span-4 bg-white dark:bg-stone-950 rounded-2xl border border-stone-200 dark:border-stone-800 p-4 space-y-3 text-xs">
                <div className="flex items-center justify-between border-b border-stone-200 dark:border-stone-800 pb-2.5">
                  <div>
                    <p className="text-[10px] uppercase tracking-wider text-stone-500">Selected Day Agenda</p>
                    <h4 className="font-serif text-base font-bold text-stone-900 dark:text-white tabular-nums">
                      {selectedCalDate}
                    </h4>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setNewAppt(prev => ({
                        ...prev,
                        scheduledDate: selectedCalDate,
                        propertyId: properties[0]?.id || ''
                      }));
                      setShowCreateApptModal(true);
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-amber-600 text-stone-950 font-bold text-[11px] cursor-pointer whitespace-nowrap"
                  >
                    <Plus className="w-3 h-3" />
                    <span>Book Day</span>
                  </button>
                </div>

                {selectedDayAppointments.length === 0 ? (
                  <p className="text-stone-500 py-6 text-center">No viewings scheduled for this date.</p>
                ) : (
                  <div className="space-y-2.5 max-h-[420px] overflow-y-auto pr-0.5">
                    {selectedDayAppointments.map(appt => (
                      <div
                        key={appt.id}
                        className="p-3 rounded-xl bg-stone-50 dark:bg-stone-900 border border-stone-200 dark:border-stone-800 space-y-1.5"
                      >
                        <div className="flex items-center justify-between text-[10px]">
                          <span className="font-mono font-bold text-amber-700 dark:text-amber-400 tabular-nums">
                            {appt.scheduledTime} ({appt.durationMinutes || 45}m)
                          </span>
                          <span className="uppercase font-bold text-stone-600 dark:text-stone-300">
                            {appt.status.replace(/_/g, ' ')}
                          </span>
                        </div>
                        <p className="font-bold text-stone-900 dark:text-white">{appt.propertyTitle}</p>
                        <p className="text-[11px] text-stone-600 dark:text-stone-400">
                          {appt.clientName} · {appt.agentName || 'Unassigned'}
                        </p>
                        <div className="flex items-center justify-end gap-2 pt-1">
                          <button
                            type="button"
                            onClick={() => openManageApptModal(appt)}
                            className="text-[11px] font-semibold text-amber-700 dark:text-amber-400 hover:underline cursor-pointer"
                          >
                            Manage / Reschedule
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </>
      )}

      {/* White-Glove Concierge Requests View */}
      {viewMode === 'concierge' && (
        <div className="bg-white dark:bg-stone-950 rounded-2xl border border-stone-200 dark:border-stone-800 overflow-x-auto text-xs">
          <table className="w-full text-left border-collapse min-w-[880px]">
            <thead className="bg-stone-50 dark:bg-stone-900 text-stone-600 dark:text-stone-400 uppercase text-[10px] tracking-wider border-b border-stone-200 dark:border-stone-800">
              <tr>
                <th className="p-3.5">Property &amp; Client</th>
                <th className="p-3.5">Requested White-Glove Services</th>
                <th className="p-3.5">Client Notes / Date</th>
                <th className="p-3.5">Desk Notes</th>
                <th className="p-3.5">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-200 dark:divide-stone-800">
              {conciergeRequests.length === 0 ? (
                <tr>
                  <td colSpan={5} className="p-8 text-center text-stone-500">
                    No client white-glove concierge requests submitted yet.
                  </td>
                </tr>
              ) : (
                conciergeRequests.map(req => {
                  const noteVal = conciergeNotesDraft[req.id] ?? (req.staffNotes || '');
                  return (
                    <tr key={req.id} className="hover:bg-stone-50 dark:hover:bg-stone-900/60 align-top">
                      <td className="p-3.5">
                        <span className="font-bold text-stone-900 dark:text-white block">{req.propertyTitle}</span>
                        <span className="text-[11px] text-stone-600 dark:text-stone-400 block">
                          {req.userName} · {req.userEmail}
                        </span>
                      </td>
                      <td className="p-3.5">
                        <div className="flex flex-wrap gap-1">
                          {req.services.map(svcId => (
                            <span
                              key={svcId}
                              className="px-2 py-0.5 rounded bg-stone-100 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 text-[10px] font-medium text-stone-800 dark:text-stone-200"
                            >
                              {CONCIERGE_SERVICES.find(s => s.id === svcId)?.label || svcId}
                            </span>
                          ))}
                        </div>
                      </td>
                      <td className="p-3.5 text-stone-700 dark:text-stone-300 space-y-1">
                        {req.preferredDate && (
                          <span className="block font-mono text-[11px] text-amber-700 dark:text-amber-400">
                            Date: {req.preferredDate}
                          </span>
                        )}
                        <span className="block text-[11px] text-stone-500 dark:text-stone-400 max-w-xs">
                          {req.notes || '—'}
                        </span>
                      </td>
                      <td className="p-3.5">
                        <div className="flex items-center gap-1.5">
                          <input
                            type="text"
                            value={noteVal}
                            onChange={(e) => setConciergeNotesDraft(prev => ({ ...prev, [req.id]: e.target.value }))}
                            placeholder="Add desk update..."
                            className="bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg px-2 py-1 text-[11px] text-stone-900 dark:text-white w-44"
                          />
                          <button
                            type="button"
                            onClick={() => handleConciergeStatusUpdate(req.id, req.status, noteVal)}
                            className="px-2 py-1 rounded bg-stone-200 dark:bg-stone-800 hover:bg-amber-600 hover:text-stone-950 text-[10px] font-semibold cursor-pointer"
                          >
                            Save
                          </button>
                        </div>
                      </td>
                      <td className="p-3.5">
                        <select
                          aria-label={`Concierge status for ${req.propertyTitle}`}
                          value={req.status}
                          onChange={(e) => handleConciergeStatusUpdate(req.id, e.target.value as ConciergeRequestStatus, noteVal)}
                          className="bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg px-2.5 py-1.5 text-[11px] font-semibold text-stone-900 dark:text-white cursor-pointer"
                        >
                          <option value="requested">Requested</option>
                          <option value="in_review">In Review</option>
                          <option value="scheduled">Scheduled</option>
                          <option value="in_progress">In Progress</option>
                          <option value="completed">Completed</option>
                          <option value="cancelled">Cancelled</option>
                        </select>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* Create Lead Modal */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4 overflow-y-auto">
          <div className="bg-white dark:bg-stone-950 border border-stone-200 dark:border-stone-800 text-stone-900 dark:text-white rounded-2xl w-full max-w-lg p-6 space-y-4 my-8">
            <div className="flex items-center justify-between border-b border-stone-200 dark:border-stone-800 pb-3">
              <h3 className="font-serif text-lg font-bold text-amber-600 dark:text-amber-400">Create CRM Lead</h3>
              <button type="button" onClick={() => setShowCreateModal(false)} className="text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-white cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleCreateLead} className="space-y-3 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input required placeholder="Client Full Name *" value={newLead.name} onChange={(e) => setNewLead({ ...newLead, name: e.target.value })} className="bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg p-2.5 text-stone-900 dark:text-white" />
                <input required type="email" placeholder="Client Email *" value={newLead.email} onChange={(e) => setNewLead({ ...newLead, email: e.target.value })} className="bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg p-2.5 text-stone-900 dark:text-white" />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input placeholder="Phone / WhatsApp" value={newLead.phone} onChange={(e) => setNewLead({ ...newLead, phone: e.target.value })} className="bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg p-2.5 text-stone-900 dark:text-white" />
                <select value={newLead.priority} onChange={(e) => setNewLead({ ...newLead, priority: e.target.value as LeadPriority })} className="bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg p-2.5 text-stone-900 dark:text-white">
                  <option value="low">Low Priority</option>
                  <option value="medium">Medium Priority</option>
                  <option value="high">High Priority</option>
                  <option value="vip">VIP Priority</option>
                </select>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <select value={newLead.propertyId} onChange={(e) => setNewLead({ ...newLead, propertyId: e.target.value })} className="bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg p-2.5 text-stone-900 dark:text-white">
                  <option value="">General Advisory (No Property)</option>
                  {properties.map(p => <option key={p.id} value={p.id}>{p.title}</option>)}
                </select>
                <select value={newLead.assignedToUserId} onChange={(e) => setNewLead({ ...newLead, assignedToUserId: e.target.value })} className="bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg p-2.5 text-stone-900 dark:text-white">
                  <option value="">Assign Advisor...</option>
                  {staffUsers.map(u => <option key={u.id} value={u.id}>{u.name} ({u.role})</option>)}
                </select>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <input type="number" min="0" placeholder="Estimated Budget" value={newLead.estimatedBudget} onChange={(e) => setNewLead({ ...newLead, estimatedBudget: e.target.value })} className="bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg p-2.5 text-stone-900 dark:text-white" />
                <input placeholder="Currency (USD)" value={newLead.estimatedCurrency} onChange={(e) => setNewLead({ ...newLead, estimatedCurrency: e.target.value.toUpperCase() })} className="bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg p-2.5 text-stone-900 dark:text-white" />
                <input placeholder="Source (Referral, Event...)" value={newLead.source} onChange={(e) => setNewLead({ ...newLead, source: e.target.value })} className="bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg p-2.5 text-stone-900 dark:text-white" />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-stone-600 dark:text-stone-400 mb-1">Next Follow-Up Date</label>
                  <input type="date" value={newLead.nextFollowUpDate} onChange={(e) => setNewLead({ ...newLead, nextFollowUpDate: e.target.value })} className="w-full bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg p-2.5 text-stone-900 dark:text-white" />
                </div>
                <div>
                  <label className="block text-stone-600 dark:text-stone-400 mb-1">Tags (comma-separated)</label>
                  <input placeholder="cash-buyer, waterfront" value={newLead.tagsText} onChange={(e) => setNewLead({ ...newLead, tagsText: e.target.value })} className="w-full bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg p-2.5 text-stone-900 dark:text-white" />
                </div>
              </div>
              <textarea rows={3} placeholder="Requirements & notes..." value={newLead.notes} onChange={(e) => setNewLead({ ...newLead, notes: e.target.value })} className="w-full bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg p-2.5 text-stone-900 dark:text-white resize-none" />
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowCreateModal(false)} className="px-4 py-2 border border-stone-300 dark:border-stone-700 rounded-lg text-stone-700 dark:text-stone-300 cursor-pointer">Cancel</button>
                <button type="submit" disabled={saving} className="px-5 py-2 bg-amber-600 text-stone-950 font-bold rounded-lg uppercase cursor-pointer">
                  {saving ? 'Saving...' : 'Create Lead'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Lead Dossier Modal */}
      {activeLead && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4 overflow-y-auto">
          <div className="bg-white dark:bg-stone-950 border border-stone-200 dark:border-stone-800 text-stone-900 dark:text-white rounded-2xl w-full max-w-3xl p-6 space-y-5 my-8 max-h-[88vh] overflow-y-auto">
            <div className="flex items-start justify-between border-b border-stone-200 dark:border-stone-800 pb-3">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="font-serif text-lg font-bold text-amber-600 dark:text-amber-400">{activeLead.name}</h3>
                  <span className="text-[11px] font-bold text-stone-600 dark:text-stone-300 tabular-nums">
                    Score {activeLead.leadScore ?? editScore}/100
                  </span>
                  {activeLead.convertedDealId && (
                    <span className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                      · Deal Linked ({activeLead.convertedDealId})
                    </span>
                  )}
                </div>
                <p className="text-xs text-stone-600 dark:text-stone-400">
                  {activeLead.email} · {activeLead.phone || 'No Phone'} · {activeLead.propertyTitle || 'General Advisory'}
                </p>
              </div>
              <button type="button" onClick={() => setActiveLead(null)} className="text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-white cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            {activeLead.message && (
              <div className="p-3 bg-stone-50 dark:bg-stone-900 rounded-xl border border-stone-200 dark:border-stone-800 text-xs text-stone-700 dark:text-stone-300">
                <span className="text-[10px] uppercase tracking-wider text-stone-500 block mb-1">Client Inquiry Message:</span>
                {activeLead.message}
              </div>
            )}

            {/* Quick Action Strip: Schedule Viewing & Convert to Deal */}
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <button
                type="button"
                onClick={() => {
                  setShowLeadViewingForm(v => !v);
                  setShowConvertDealForm(false);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-stone-900 dark:bg-stone-800 text-amber-300 dark:text-white border border-stone-700 font-semibold cursor-pointer"
              >
                <Calendar className="w-3.5 h-3.5" />
                <span>{showLeadViewingForm ? 'Close Viewing Form' : 'Quick Schedule Viewing'}</span>
              </button>
              {!activeLead.convertedDealId && (
                <button
                  type="button"
                  onClick={() => {
                    setShowConvertDealForm(v => !v);
                    setShowLeadViewingForm(false);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-600 text-white font-semibold cursor-pointer"
                >
                  <Briefcase className="w-3.5 h-3.5" />
                  <span>{showConvertDealForm ? 'Close Deal Form' : 'Convert to Finance Deal'}</span>
                </button>
              )}
            </div>

            {/* Inline Quick Schedule Viewing Form */}
            {showLeadViewingForm && (
              <form onSubmit={handleScheduleViewingFromLead} className="p-4 rounded-xl bg-stone-50 dark:bg-stone-900 border border-stone-200 dark:border-stone-800 space-y-3 text-xs">
                <p className="font-bold text-stone-900 dark:text-white">Book Private Viewing for {activeLead.name}</p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <select
                    required
                    value={leadViewingPropertyId}
                    onChange={(e) => setLeadViewingPropertyId(e.target.value)}
                    className="bg-white dark:bg-stone-950 border border-stone-300 dark:border-stone-700 rounded-lg p-2"
                  >
                    <option value="">Select Property...</option>
                    {properties.map(p => <option key={p.id} value={p.id}>{p.title}</option>)}
                  </select>
                  <select
                    value={leadViewingType}
                    onChange={(e) => setLeadViewingType(e.target.value as any)}
                    className="bg-white dark:bg-stone-950 border border-stone-300 dark:border-stone-700 rounded-lg p-2"
                  >
                    <option value="in_person">In-Person Private Tour</option>
                    <option value="video_tour">Live Virtual Video Tour</option>
                    <option value="private_charter">VIP Private Charter</option>
                  </select>
                  <input
                    required
                    type="date"
                    value={leadViewingDate}
                    onChange={(e) => setLeadViewingDate(e.target.value)}
                    className="bg-white dark:bg-stone-950 border border-stone-300 dark:border-stone-700 rounded-lg p-2"
                  />
                  <input
                    required
                    type="time"
                    value={leadViewingTime}
                    onChange={(e) => setLeadViewingTime(e.target.value)}
                    className="bg-white dark:bg-stone-950 border border-stone-300 dark:border-stone-700 rounded-lg p-2"
                  />
                </div>
                <input
                  placeholder="Viewing notes or meeting point..."
                  value={leadViewingNotes}
                  onChange={(e) => setLeadViewingNotes(e.target.value)}
                  className="w-full bg-white dark:bg-stone-950 border border-stone-300 dark:border-stone-700 rounded-lg p-2"
                />
                <div className="flex justify-end gap-2">
                  <button type="button" onClick={() => setShowLeadViewingForm(false)} className="px-3 py-1.5 border border-stone-300 dark:border-stone-700 rounded-lg cursor-pointer">
                    Cancel
                  </button>
                  <button type="submit" disabled={saving} className="px-4 py-1.5 bg-amber-600 text-stone-950 font-bold rounded-lg cursor-pointer">
                    {saving ? 'Scheduling...' : 'Confirm & Sync Viewing'}
                  </button>
                </div>
              </form>
            )}

            {/* Inline Convert to Deal Form */}
            {showConvertDealForm && (
              <form onSubmit={handleConvertLeadToDeal} className="p-4 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-900 space-y-3 text-xs">
                <p className="font-bold text-emerald-900 dark:text-emerald-300">Convert Lead to Finance Deal &amp; Mark Won</p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-stone-600 dark:text-stone-400 mb-1">Transaction Value ({editCurrency})</label>
                    <input
                      type="number"
                      min="0"
                      required
                      value={dealValueDraft}
                      onChange={(e) => setDealValueDraft(e.target.value)}
                      className="w-full bg-white dark:bg-stone-950 border border-stone-300 dark:border-stone-700 rounded-lg p-2"
                    />
                  </div>
                  <div>
                    <label className="block text-stone-600 dark:text-stone-400 mb-1">Commission %</label>
                    <input
                      type="number"
                      step="0.1"
                      min="0"
                      max="30"
                      value={dealCommissionPct}
                      onChange={(e) => setDealCommissionPct(e.target.value)}
                      className="w-full bg-white dark:bg-stone-950 border border-stone-300 dark:border-stone-700 rounded-lg p-2"
                    />
                  </div>
                </div>
                <input
                  placeholder="Closing memo / settlement notes..."
                  value={dealNotesDraft}
                  onChange={(e) => setDealNotesDraft(e.target.value)}
                  className="w-full bg-white dark:bg-stone-950 border border-stone-300 dark:border-stone-700 rounded-lg p-2"
                />
                <div className="flex justify-end gap-2">
                  <button type="button" onClick={() => setShowConvertDealForm(false)} className="px-3 py-1.5 border border-stone-300 dark:border-stone-700 rounded-lg cursor-pointer">
                    Cancel
                  </button>
                  <button type="submit" disabled={saving} className="px-4 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white font-bold rounded-lg cursor-pointer">
                    {saving ? 'Converting...' : 'Create Deal & Mark Won'}
                  </button>
                </div>
              </form>
            )}

            {/* Pipeline Fields */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <div>
                <label className="block text-stone-600 dark:text-stone-400 mb-1">Pipeline Stage</label>
                <select value={editStatus} onChange={(e) => setEditStatus(e.target.value as LeadStatus)} className="w-full bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg p-2 text-stone-900 dark:text-white">
                  <option value="new">New</option>
                  <option value="contacted">Contacted</option>
                  <option value="follow_up_required">Follow-Up Required</option>
                  <option value="viewing_scheduled">Viewing Scheduled</option>
                  <option value="negotiation">Negotiation</option>
                  <option value="won">Won / Closed</option>
                  <option value="lost">Lost</option>
                </select>
              </div>
              <div>
                <label className="block text-stone-600 dark:text-stone-400 mb-1">Priority</label>
                <select value={editPriority} onChange={(e) => setEditPriority(e.target.value as LeadPriority)} className="w-full bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg p-2 text-stone-900 dark:text-white">
                  <option value="low">Low</option>
                  <option value="medium">Medium</option>
                  <option value="high">High</option>
                  <option value="vip">VIP</option>
                </select>
              </div>
              <div>
                <label className="block text-stone-600 dark:text-stone-400 mb-1">Lead Score ({editScore}/100)</label>
                <input
                  type="range"
                  min={5}
                  max={100}
                  value={editScore}
                  onChange={(e) => setEditScore(Number(e.target.value))}
                  className="w-full accent-amber-600 mt-2"
                />
              </div>
              <div>
                <label className="block text-stone-600 dark:text-stone-400 mb-1">Assigned Advisor</label>
                <select value={editAssignedTo} onChange={(e) => setEditAssignedTo(e.target.value)} className="w-full bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg p-2 text-stone-900 dark:text-white">
                  <option value="">Unassigned</option>
                  {staffUsers.map(u => <option key={u.id} value={u.id}>{u.name} ({u.role})</option>)}
                </select>
              </div>
              <div>
                <label className="block text-stone-600 dark:text-stone-400 mb-1">Follow-Up Date</label>
                <input type="date" value={editFollowUp} onChange={(e) => setEditFollowUp(e.target.value)} className="w-full bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg p-2 text-stone-900 dark:text-white" />
              </div>
              <div>
                <label className="block text-stone-600 dark:text-stone-400 mb-1">Source</label>
                <input value={editSource} onChange={(e) => setEditSource(e.target.value)} className="w-full bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg p-2 text-stone-900 dark:text-white" />
              </div>
              <div>
                <label className="block text-stone-600 dark:text-stone-400 mb-1">Estimated Budget</label>
                <input type="number" min="0" value={editBudget} onChange={(e) => setEditBudget(e.target.value)} className="w-full bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg p-2 text-stone-900 dark:text-white" />
              </div>
              <div>
                <label className="block text-stone-600 dark:text-stone-400 mb-1">Currency</label>
                <input value={editCurrency} onChange={(e) => setEditCurrency(e.target.value.toUpperCase())} className="w-full bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg p-2 text-stone-900 dark:text-white" />
              </div>
              <div>
                <label className="block text-stone-600 dark:text-stone-400 mb-1">Tags (comma-separated)</label>
                <input value={editTagsText} onChange={(e) => setEditTagsText(e.target.value)} placeholder="cash-buyer, off-market" className="w-full bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg p-2 text-stone-900 dark:text-white" />
              </div>
              {editStatus === 'lost' && (
                <div className="sm:col-span-3">
                  <label className="block text-red-600 dark:text-red-400 mb-1">Closed-Lost Reason</label>
                  <input value={editLostReason} onChange={(e) => setEditLostReason(e.target.value)} placeholder="Budget mismatch, acquired elsewhere, timeline postponed..." className="w-full bg-stone-50 dark:bg-stone-900 border border-red-300 dark:border-red-900 rounded-lg p-2 text-stone-900 dark:text-white" />
                </div>
              )}
              <div className="sm:col-span-3">
                <label className="block text-stone-600 dark:text-stone-400 mb-1">Internal Advisory Notes</label>
                <textarea rows={2} value={editNotes} onChange={(e) => setEditNotes(e.target.value)} className="w-full bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg p-2 text-stone-900 dark:text-white resize-none" />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              {hasPermission('crm', 'delete') ? (
                confirmDeleteLead ? (
                  <div className="flex items-center gap-2 text-xs">
                    <span className="text-red-600 dark:text-red-400 font-semibold">Delete this lead permanently?</span>
                    <button type="button" disabled={saving} onClick={handleDeleteLead} className="px-2.5 py-1 bg-red-600 text-white rounded font-bold cursor-pointer">
                      Confirm Delete
                    </button>
                    <button type="button" onClick={() => setConfirmDeleteLead(false)} className="px-2 py-1 text-stone-500 cursor-pointer">
                      Cancel
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteLead(true)}
                    className="inline-flex items-center gap-1 text-xs text-red-600 dark:text-red-400 hover:underline cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Delete Lead</span>
                  </button>
                )
              ) : (
                <span />
              )}

              <button
                type="button"
                onClick={handleUpdateLead}
                disabled={saving}
                className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white font-bold rounded-lg text-xs cursor-pointer"
              >
                {saving ? 'Updating...' : 'Save Lead Dossier'}
              </button>
            </div>

            {/* Follow-Up Tasks Checklist */}
            <div className="border-t border-stone-200 dark:border-stone-800 pt-4 space-y-3 text-xs">
              <h4 className="font-serif text-sm font-bold text-stone-900 dark:text-white">
                Follow-Up Tasks Checklist ({(activeLead.tasks || []).length})
              </h4>
              <form onSubmit={handleAddLeadTask} className="flex flex-col sm:flex-row gap-2">
                <input
                  value={newTaskTitle}
                  onChange={(e) => setNewTaskTitle(e.target.value)}
                  placeholder="Add follow-up action item (e.g., Send floor plans & HOA dossier)..."
                  className="flex-1 bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg p-2 text-stone-900 dark:text-white"
                />
                <input
                  type="date"
                  value={newTaskDueDate}
                  onChange={(e) => setNewTaskDueDate(e.target.value)}
                  className="bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg p-2 text-stone-900 dark:text-white"
                />
                <button type="submit" disabled={saving || !newTaskTitle.trim()} className="px-3.5 py-2 bg-stone-900 dark:bg-stone-800 text-amber-300 dark:text-white font-semibold rounded-lg cursor-pointer whitespace-nowrap">
                  Add Task
                </button>
              </form>
              {(activeLead.tasks || []).length > 0 && (
                <div className="space-y-1.5">
                  {(activeLead.tasks || []).map(task => (
                    <div
                      key={task.id}
                      className="flex items-center justify-between gap-2 p-2 rounded-lg bg-stone-50 dark:bg-stone-900 border border-stone-200 dark:border-stone-800"
                    >
                      <button
                        type="button"
                        onClick={() => handleToggleLeadTask(task.id, !task.completed)}
                        className="flex items-center gap-2 text-left cursor-pointer flex-1 min-w-0"
                      >
                        {task.completed ? (
                          <CheckSquare className="w-4 h-4 text-emerald-600 shrink-0" />
                        ) : (
                          <Square className="w-4 h-4 text-stone-400 shrink-0" />
                        )}
                        <span className={`truncate ${task.completed ? 'line-through text-stone-400' : 'text-stone-800 dark:text-stone-200'}`}>
                          {task.title}
                        </span>
                      </button>
                      <div className="flex items-center gap-2 shrink-0">
                        {task.dueDate && (
                          <span className="text-[10px] text-stone-500 tabular-nums">{task.dueDate}</span>
                        )}
                        <button
                          type="button"
                          onClick={() => handleDeleteLeadTask(task.id)}
                          aria-label="Delete task"
                          className="text-stone-400 hover:text-red-500 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Log Interaction */}
            <form onSubmit={handleRecordInteraction} className="border-t border-stone-200 dark:border-stone-800 pt-4 space-y-3 text-xs">
              <h4 className="font-serif text-sm font-bold text-stone-900 dark:text-white">Log Call / Meeting / Follow-Up</h4>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <select value={interactionType} onChange={(e) => setInteractionType(e.target.value)} className="bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg p-2 text-stone-900 dark:text-white">
                  <option value="call">Phone Call</option>
                  <option value="video_call">Video Call</option>
                  <option value="meeting">Private Meeting</option>
                  <option value="email">Email</option>
                  <option value="whatsapp">WhatsApp</option>
                  <option value="note">Note</option>
                </select>
                <input
                  required
                  value={interactionSummary}
                  onChange={(e) => setInteractionSummary(e.target.value)}
                  placeholder="Summary of conversation & next steps..."
                  className="sm:col-span-2 bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg p-2 text-stone-900 dark:text-white"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 items-center">
                <input
                  value={interactionOutcome}
                  onChange={(e) => setInteractionOutcome(e.target.value)}
                  placeholder="Outcome (e.g. Requested floor plan)"
                  className="sm:col-span-2 bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg p-2 text-stone-900 dark:text-white"
                />
                <input
                  type="date"
                  title="Update next follow-up date (optional)"
                  value={interactionNextFollowUp}
                  onChange={(e) => setInteractionNextFollowUp(e.target.value)}
                  className="bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg p-2 text-stone-900 dark:text-white"
                />
              </div>
              <button type="submit" disabled={saving} className="px-4 py-2 bg-amber-600 text-stone-950 font-bold rounded-lg uppercase cursor-pointer">
                Add Timeline Entry
              </button>
            </form>

            {/* Interaction History */}
            <div className="space-y-2 border-t border-stone-200 dark:border-stone-800 pt-4 text-xs">
              <h4 className="font-bold text-stone-600 dark:text-stone-400 uppercase text-[10px]">
                Interaction Timeline ({activeLead.interactions?.length || 0})
              </h4>
              {(activeLead.interactions || []).length === 0 ? (
                <p className="text-stone-500">No interactions recorded yet.</p>
              ) : (
                activeLead.interactions.map(item => (
                  <div key={item.id} className="p-2.5 bg-stone-50 dark:bg-stone-900 rounded-lg border border-stone-200 dark:border-stone-800">
                    <div className="flex justify-between text-[10px] text-stone-600 dark:text-stone-400">
                      <span className="uppercase font-bold text-amber-600 dark:text-amber-400">
                        {item.type.replace(/_/g, ' ')} — {item.conductedByName}
                      </span>
                      <span className="tabular-nums">{new Date(item.timestamp).toLocaleString()}</span>
                    </div>
                    <p className="text-stone-800 dark:text-stone-200 mt-1">{item.summary}</p>
                    {item.outcome && (
                      <p className="text-[11px] text-stone-500 mt-0.5">Outcome: {item.outcome}</p>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Staff Create Appointment Modal */}
      {showCreateApptModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4 overflow-y-auto">
          <div className="bg-white dark:bg-stone-950 border border-stone-200 dark:border-stone-800 text-stone-900 dark:text-white rounded-2xl w-full max-w-lg p-6 space-y-4 my-8">
            <div className="flex items-center justify-between border-b border-stone-200 dark:border-stone-800 pb-3">
              <h3 className="font-serif text-lg font-bold text-amber-600 dark:text-amber-400">Schedule Viewing Appointment</h3>
              <button type="button" onClick={() => setShowCreateApptModal(false)} className="text-stone-500 hover:text-stone-900 dark:hover:text-white cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleCreateStaffAppointment} className="space-y-3 text-xs">
              <div>
                <label className="block text-stone-600 dark:text-stone-400 mb-1">Property *</label>
                <select
                  required
                  value={newAppt.propertyId}
                  onChange={(e) => setNewAppt({ ...newAppt, propertyId: e.target.value })}
                  className="w-full bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg p-2.5"
                >
                  <option value="">Select property...</option>
                  {properties.map(p => <option key={p.id} value={p.id}>{p.title}</option>)}
                </select>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input required placeholder="Client Name *" value={newAppt.clientName} onChange={(e) => setNewAppt({ ...newAppt, clientName: e.target.value })} className="bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg p-2.5" />
                <input type="email" placeholder="Client Email" value={newAppt.clientEmail} onChange={(e) => setNewAppt({ ...newAppt, clientEmail: e.target.value })} className="bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg p-2.5" />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input placeholder="Client Phone" value={newAppt.clientPhone} onChange={(e) => setNewAppt({ ...newAppt, clientPhone: e.target.value })} className="bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg p-2.5" />
                <select value={newAppt.agentUserId} onChange={(e) => setNewAppt({ ...newAppt, agentUserId: e.target.value })} className="bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg p-2.5">
                  <option value="">Assign Advisor...</option>
                  {staffUsers.map(u => <option key={u.id} value={u.id}>{u.name} ({u.role})</option>)}
                </select>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <input required type="date" value={newAppt.scheduledDate} onChange={(e) => setNewAppt({ ...newAppt, scheduledDate: e.target.value })} className="bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg p-2.5" />
                <input required type="time" value={newAppt.scheduledTime} onChange={(e) => setNewAppt({ ...newAppt, scheduledTime: e.target.value })} className="bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg p-2.5" />
                <select value={newAppt.durationMinutes} onChange={(e) => setNewAppt({ ...newAppt, durationMinutes: e.target.value })} className="bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg p-2.5">
                  <option value="30">30 min</option>
                  <option value="45">45 min</option>
                  <option value="60">60 min</option>
                  <option value="90">90 min</option>
                  <option value="120">120 min</option>
                </select>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <select value={newAppt.meetingType} onChange={(e) => setNewAppt({ ...newAppt, meetingType: e.target.value as any })} className="bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg p-2.5">
                  <option value="in_person">In-Person Viewing</option>
                  <option value="video_tour">Virtual Video Tour</option>
                  <option value="private_charter">VIP Private Charter</option>
                </select>
                <select value={newAppt.status} onChange={(e) => setNewAppt({ ...newAppt, status: e.target.value as AppointmentStatus })} className="bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg p-2.5">
                  <option value="confirmed">Confirmed</option>
                  <option value="requested">Requested</option>
                </select>
              </div>
              {newAppt.meetingType === 'video_tour' && (
                <input
                  type="url"
                  placeholder="https://... Virtual tour meeting URL"
                  value={newAppt.meetingLink}
                  onChange={(e) => setNewAppt({ ...newAppt, meetingLink: e.target.value })}
                  className="w-full bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg p-2.5"
                />
              )}
              <textarea rows={2} placeholder="Advisor instructions for client (gate access, arrival notes)..." value={newAppt.staffNotes} onChange={(e) => setNewAppt({ ...newAppt, staffNotes: e.target.value })} className="w-full bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg p-2.5 resize-none" />
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowCreateApptModal(false)} className="px-4 py-2 border border-stone-300 dark:border-stone-700 rounded-lg cursor-pointer">
                  Cancel
                </button>
                <button type="submit" disabled={saving} className="px-5 py-2 bg-amber-600 text-stone-950 font-bold rounded-lg uppercase cursor-pointer">
                  {saving ? 'Scheduling...' : 'Create Viewing'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Manage / Reschedule Appointment Modal */}
      {editingAppt && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4 overflow-y-auto">
          <div className="bg-white dark:bg-stone-950 border border-stone-200 dark:border-stone-800 text-stone-900 dark:text-white rounded-2xl w-full max-w-lg p-6 space-y-4 my-8">
            <div className="flex items-start justify-between border-b border-stone-200 dark:border-stone-800 pb-3">
              <div>
                <h3 className="font-serif text-lg font-bold text-amber-600 dark:text-amber-400">
                  Manage &amp; Reschedule Viewing
                </h3>
                <p className="text-xs text-stone-500">{editingAppt.propertyTitle} · {editingAppt.clientName}</p>
              </div>
              <button type="button" onClick={() => setEditingAppt(null)} className="text-stone-500 hover:text-stone-900 dark:hover:text-white cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSaveAppointmentEdit} className="space-y-3 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-stone-500 mb-1">Date</label>
                  <input type="date" required value={apptEditForm.scheduledDate} onChange={(e) => setApptEditForm({ ...apptEditForm, scheduledDate: e.target.value })} className="w-full bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg p-2" />
                </div>
                <div>
                  <label className="block text-stone-500 mb-1">Time</label>
                  <input type="time" required value={apptEditForm.scheduledTime} onChange={(e) => setApptEditForm({ ...apptEditForm, scheduledTime: e.target.value })} className="w-full bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg p-2" />
                </div>
                <div>
                  <label className="block text-stone-500 mb-1">Duration</label>
                  <select value={apptEditForm.durationMinutes} onChange={(e) => setApptEditForm({ ...apptEditForm, durationMinutes: e.target.value })} className="w-full bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg p-2">
                    <option value="30">30 min</option>
                    <option value="45">45 min</option>
                    <option value="60">60 min</option>
                    <option value="90">90 min</option>
                    <option value="120">120 min</option>
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-stone-500 mb-1">Advisor</label>
                  <select value={apptEditForm.agentUserId} onChange={(e) => setApptEditForm({ ...apptEditForm, agentUserId: e.target.value })} className="w-full bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg p-2">
                    <option value="">Unassigned</option>
                    {staffUsers.map(u => <option key={u.id} value={u.id}>{u.name}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-stone-500 mb-1">Format</label>
                  <select value={apptEditForm.meetingType} onChange={(e) => setApptEditForm({ ...apptEditForm, meetingType: e.target.value as any })} className="w-full bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg p-2">
                    <option value="in_person">In-Person</option>
                    <option value="video_tour">Video Tour</option>
                    <option value="private_charter">Private Charter</option>
                  </select>
                </div>
                <div>
                  <label className="block text-stone-500 mb-1">Status</label>
                  <select value={apptEditForm.status} onChange={(e) => setApptEditForm({ ...apptEditForm, status: e.target.value as AppointmentStatus })} className="w-full bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg p-2">
                    <option value="requested">Requested</option>
                    <option value="confirmed">Confirmed</option>
                    <option value="rescheduled">Rescheduled</option>
                    <option value="completed">Completed</option>
                    <option value="cancelled">Cancelled</option>
                    <option value="no_show">No-Show</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-stone-500 mb-1">Virtual Tour / Meeting Link (https://)</label>
                <input type="url" placeholder="https://meet.example.com/..." value={apptEditForm.meetingLink} onChange={(e) => setApptEditForm({ ...apptEditForm, meetingLink: e.target.value })} className="w-full bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg p-2" />
              </div>
              <div>
                <label className="block text-stone-500 mb-1">Client Request Notes</label>
                <textarea rows={2} value={apptEditForm.notes} onChange={(e) => setApptEditForm({ ...apptEditForm, notes: e.target.value })} className="w-full bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg p-2 resize-none" />
              </div>
              <div>
                <label className="block text-stone-500 mb-1">Advisor / Client-Visible Arrival Instructions</label>
                <textarea rows={2} value={apptEditForm.staffNotes} onChange={(e) => setApptEditForm({ ...apptEditForm, staffNotes: e.target.value })} placeholder="Gate code, valet instructions, advisor contact..." className="w-full bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg p-2 resize-none" />
              </div>
              {editingAppt.clientFeedback && (
                <div className="p-2.5 rounded-lg bg-stone-50 dark:bg-stone-900 border border-stone-200 dark:border-stone-800">
                  <p className="text-[10px] font-semibold uppercase text-stone-500">Client Post-Viewing Feedback ({editingAppt.clientRating ?? 5}/5)</p>
                  <p className="italic text-stone-700 dark:text-stone-300 mt-0.5">&ldquo;{editingAppt.clientFeedback}&rdquo;</p>
                </div>
              )}
              <div className="flex items-center justify-between gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => handleSendReminder(editingAppt.id)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 border border-stone-300 dark:border-stone-700 rounded-lg font-semibold cursor-pointer"
                >
                  <BellRing className="w-3.5 h-3.5 text-amber-600" />
                  <span>Send Reminder</span>
                </button>
                <div className="flex items-center gap-2">
                  <button type="button" onClick={() => setEditingAppt(null)} className="px-4 py-2 border border-stone-300 dark:border-stone-700 rounded-lg cursor-pointer">
                    Cancel
                  </button>
                  <button type="submit" disabled={saving} className="px-5 py-2 bg-amber-600 text-stone-950 font-bold rounded-lg uppercase cursor-pointer">
                    {saving ? 'Saving...' : 'Save Appointment'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
