import React, { useState } from 'react';
import {
  Search,
  Plus,
  Edit,
  Copy,
  Eye,
  Trash2,
  CheckCircle,
  XCircle,
  PauseCircle,
  PlayCircle,
  MapPin,
  Upload,
  X,
  FileText,
  Star,
  SlidersHorizontal,
  QrCode,
  ShieldCheck,
  History
} from 'lucide-react';
import { api } from '../../lib/api.ts';
import { useCompany } from '../../context/CompanyContext.tsx';
import { useAuth } from '../../context/AuthContext.tsx';
import {
  TRANSACTION_TYPES,
  getCategoryLabel,
  getTransactionLabel
} from '../../lib/propertyConstants.ts';
import { PropertyMap } from '../PropertyMap.tsx';
import { PropertyQrStudioModal } from './PropertyQrStudioModal.tsx';
import type {
  Property,
  User,
  HrmEmployee,
  PropertyCategory,
  UnitSystem,
  DynamicPropertyCategory,
  DynamicMeasurementUnit,
  PropertyHistoryEvent,
  PropertyHistoryCategory
} from '../../types/index.ts';

interface AdminPropertiesManagerProps {
  properties: Property[];
  usersList: User[];
  employees?: HrmEmployee[];
  initialStatusFilter?: string;
  onRefresh: () => Promise<void>;
  onNavigate: (path: string) => void;
  onNotify: (type: 'success' | 'error', message: string) => void;
}

const EMPTY_FORM = {
  title: '',
  category: 'luxury' as PropertyCategory,
  transactionType: 'sale',
  price: '',
  currency: 'USD',
  rentPeriod: 'monthly' as 'weekly' | 'monthly' | 'yearly',
  availabilityStatus: 'available',
  status: 'published',
  featured: false,
  country: '',
  region: '',
  city: '',
  address: '',
  hideExactAddress: false,
  confidentialPinMode: 'approximate_pin' as 'approximate_pin' | 'locality_only',
  approximateLocation: '',
  lat: '',
  lng: '',
  propertySize: '',
  landSize: '',
  sizeUnit: 'sqm' as UnitSystem,
  bedrooms: '3',
  bathrooms: '3',
  parkingSpaces: '2',
  yearBuilt: String(new Date().getFullYear()),
  condition: 'excellent',
  featuresText: '',
  description: '',
  contactAgentId: '',
  assignedEmployeeId: '',
  images: [] as Array<{ id: string; url: string; caption?: string; altText?: string; isMain?: boolean; order: number }>,
  virtualTourUrl: '',
  floorPlans: [] as Array<{ id: string; title: string; url: string; type?: string }>,
  documents: [] as Array<{ id: string; title: string; url: string; type?: string }>,
  history: [] as PropertyHistoryEvent[]
};

export const AdminPropertiesManager: React.FC<AdminPropertiesManagerProps> = ({
  properties,
  usersList,
  employees = [],
  initialStatusFilter = 'all',
  onRefresh,
  onNavigate,
  onNotify
}) => {
  const {
    formatPrice,
    formatOriginalPrice,
    currencies,
    settings,
    propertyCategories,
    measurementUnits,
    refreshSettings,
    updateSettings
  } = useCompany();
  const { hasPermission } = useAuth();
  const [togglingListWithUs, setTogglingListWithUs] = useState(false);

  const [statusFilter, setStatusFilter] = useState(initialStatusFilter);
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [assigneeFilter, setAssigneeFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [showModal, setShowModal] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState({
    ...EMPTY_FORM,
    category: (propertyCategories[0]?.id || 'luxury') as PropertyCategory,
    sizeUnit: (measurementUnits[0]?.id || 'sqm') as UnitSystem,
    currency: settings?.defaultCurrency || 'USD'
  });
  const [saving, setSaving] = useState(false);
  const [assigningPropId, setAssigningPropId] = useState<string | null>(null);
  const [uploadingMedia, setUploadingMedia] = useState(false);
  const [newImageUrl, setNewImageUrl] = useState('');
  const [newDocTitle, setNewDocTitle] = useState('');
  const [newDocUrl, setNewDocUrl] = useState('');
  const [newDocKind, setNewDocKind] = useState<'floorPlans' | 'documents'>('floorPlans');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [rejectingProperty, setRejectingProperty] = useState<Property | null>(null);
  const [rejectionReason, setRejectionReason] = useState('');
  const [qrProperty, setQrProperty] = useState<Property | null>(null);
  const [newHistoryItem, setNewHistoryItem] = useState<{
    date: string;
    category: PropertyHistoryCategory;
    title: string;
    price: string;
    description: string;
    source: string;
  }>({
    date: new Date().toISOString().slice(0, 10),
    category: 'price_adjustment',
    title: '',
    price: '',
    description: '',
    source: ''
  });

  // Editable Categories & Units Modal State
  const [showMetaModal, setShowMetaModal] = useState(false);
  const [metaTab, setMetaTab] = useState<'categories' | 'units'>('categories');
  const [draftCategories, setDraftCategories] = useState<DynamicPropertyCategory[]>([]);
  const [draftUnits, setDraftUnits] = useState<DynamicMeasurementUnit[]>([]);
  const [newCatForm, setNewCatForm] = useState({ label: '', shortLabel: '', description: '' });
  const [newUnitForm, setNewUnitForm] = useState({ id: '', label: '', short: '', toSqmFactor: '1' });
  const [savingMeta, setSavingMeta] = useState(false);

  const agents = usersList.filter(u =>
    ['Sales Agent', 'Super Admin', 'Admin', 'Manager'].includes(u.role) && u.isActive
  );

  // Unified assignable employee directory (all HRM employees + any non-client active user not already listed)
  const linkedUserIds = new Set(employees.map(e => e.userId).filter(Boolean) as string[]);
  const assignableStaff: Array<{ id: string; name: string; subtitle: string; userId?: string }> = [
    ...employees.map(emp => ({
      id: emp.id,
      name: emp.fullName,
      subtitle: `${emp.designation} · ${emp.department}`,
      userId: emp.userId
    })),
    ...usersList
      .filter(u => u.isActive && u.role !== 'Client' && !linkedUserIds.has(u.id))
      .map(u => ({
        id: u.id,
        name: u.name,
        subtitle: u.designation || u.role,
        userId: u.id
      }))
  ];

  const openMetaModal = () => {
    setDraftCategories(propertyCategories.map(c => ({ ...c })));
    setDraftUnits(measurementUnits.map(u => ({ ...u })));
    setNewCatForm({ label: '', shortLabel: '', description: '' });
    setNewUnitForm({ id: '', label: '', short: '', toSqmFactor: '1' });
    setShowMetaModal(true);
  };

  const openCreateModal = () => {
    setEditingId(null);
    setForm({
      ...EMPTY_FORM,
      category: (propertyCategories[0]?.id || 'luxury') as PropertyCategory,
      sizeUnit: (measurementUnits[0]?.id || 'sqm') as UnitSystem,
      currency: settings?.defaultCurrency || 'USD'
    });
    setShowModal(true);
  };

  const openEditModal = (p: Property) => {
    setEditingId(p.id);
    setForm({
      title: p.title,
      category: (p.category || (p.listingType as PropertyCategory) || propertyCategories[0]?.id || 'residential') as PropertyCategory,
      transactionType: p.transactionType || (p.listingType === 'rent' ? 'rent' : 'sale'),
      price: String(p.originalPrice ?? p.price ?? ''),
      currency: p.originalCurrency || p.currency || 'USD',
      rentPeriod: p.rentPeriod || 'monthly',
      availabilityStatus: p.availabilityStatus || 'available',
      status: p.status || 'published',
      featured: !!p.featured,
      country: p.country || '',
      region: p.region || '',
      city: p.city || '',
      address: p.address || '',
      hideExactAddress: !!p.hideExactAddress,
      confidentialPinMode: (p.confidentialPinMode === 'locality_only' ? 'locality_only' : 'approximate_pin') as 'approximate_pin' | 'locality_only',
      approximateLocation: p.approximateLocation || '',
      lat: p.coordinates && Number.isFinite(p.coordinates.lat) ? String(p.coordinates.lat) : '',
      lng: p.coordinates && Number.isFinite(p.coordinates.lng) ? String(p.coordinates.lng) : '',
      propertySize: String(p.propertySize ?? ''),
      landSize: p.landSize ? String(p.landSize) : '',
      sizeUnit: (p.sizeUnit || measurementUnits[0]?.id || 'sqm') as UnitSystem,
      bedrooms: String(p.bedrooms ?? 0),
      bathrooms: String(p.bathrooms ?? 0),
      parkingSpaces: String(p.parkingSpaces ?? 0),
      yearBuilt: p.yearBuilt ? String(p.yearBuilt) : '',
      condition: p.condition || 'excellent',
      featuresText: (p.features || []).join(', '),
      description: p.description || '',
      contactAgentId: p.contactAgentId || '',
      assignedEmployeeId: p.assignedEmployeeId || p.contactAgentId || '',
      images: p.images || [],
      virtualTourUrl: p.virtualTourUrl || '',
      floorPlans: (p.floorPlans as any) || [],
      documents: (p.documents as any) || [],
      history: Array.isArray(p.history) ? p.history : []
    });
    setShowModal(true);
  };

  const handleUploadImages = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (!files.length) return;
    setUploadingMedia(true);
    try {
      const res = await api.uploadPropertyMedia(files);
      const added = res.files
        .filter(f => !f.isVideo)
        .map((f, idx) => ({
          id: f.id,
          url: f.url,
          caption: f.caption || f.originalName,
          altText: f.altText || f.originalName,
          isMain: form.images.length === 0 && idx === 0,
          order: form.images.length + idx
        }));
      setForm(prev => ({ ...prev, images: [...prev.images, ...added] }));
      onNotify('success', `Uploaded ${added.length} image(s).`);
    } catch (err: any) {
      onNotify('error', err.message || 'Image upload failed');
    } finally {
      setUploadingMedia(false);
    }
  };

  const handleAddImageUrl = () => {
    if (!newImageUrl.trim()) return;
    setForm(prev => ({
      ...prev,
      images: [
        ...prev.images,
        {
          id: `img-${Date.now()}`,
          url: newImageUrl.trim(),
          altText: prev.title || 'Property Photo',
          isMain: prev.images.length === 0,
          order: prev.images.length
        }
      ]
    }));
    setNewImageUrl('');
  };

  const handleAddDocument = () => {
    if (!newDocTitle.trim() || !newDocUrl.trim()) return;
    const item = {
      id: `doc-${Date.now()}`,
      title: newDocTitle.trim(),
      url: newDocUrl.trim(),
      type: newDocKind === 'floorPlans' ? 'floor_plan' : 'brochure'
    };
    setForm(prev => ({
      ...prev,
      [newDocKind]: [...prev[newDocKind], item]
    }));
    setNewDocTitle('');
    setNewDocUrl('');
  };

  const handleSaveProperty = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        title: form.title,
        category: form.category,
        listingType:
          form.transactionType === 'rent' || form.transactionType === 'lease'
            ? 'rent'
            : form.category === 'land_plot'
              ? 'land'
              : form.category === 'commercial' || form.category === 'office_retail' || form.category === 'industrial'
                ? 'commercial'
                : 'sale',
        transactionType: form.transactionType,
        price: Number(form.price) || 0,
        originalPrice: Number(form.price) || 0,
        currency: form.currency,
        originalCurrency: form.currency,
        rentPeriod: form.transactionType === 'rent' || form.transactionType === 'lease' ? form.rentPeriod : undefined,
        availabilityStatus: form.availabilityStatus,
        status: form.status,
        featured: form.featured,
        country: form.country,
        region: form.region,
        city: form.city,
        address: form.address,
        hideExactAddress: form.hideExactAddress,
        confidentialPinMode: form.confidentialPinMode,
        approximateLocation: form.approximateLocation,
        coordinates:
          form.lat.trim() !== '' &&
          form.lng.trim() !== '' &&
          Number.isFinite(Number(form.lat)) &&
          Number.isFinite(Number(form.lng)) &&
          !(Number(form.lat) === 0 && Number(form.lng) === 0)
            ? { lat: Number(form.lat), lng: Number(form.lng) }
            : null,
        propertySize: Number(form.propertySize) || 0,
        landSize: form.landSize ? Number(form.landSize) : undefined,
        sizeUnit: form.sizeUnit,
        bedrooms: Number(form.bedrooms) || 0,
        bathrooms: Number(form.bathrooms) || 0,
        parkingSpaces: Number(form.parkingSpaces) || 0,
        yearBuilt: form.yearBuilt ? Number(form.yearBuilt) : undefined,
        condition: form.condition,
        features: form.featuresText.split(',').map(s => s.trim()).filter(Boolean),
        description: form.description,
        contactAgentId: form.contactAgentId || undefined,
        assignedEmployeeId: form.assignedEmployeeId || '',
        images: form.images,
        virtualTourUrl: form.virtualTourUrl.trim() || undefined,
        floorPlans: form.floorPlans,
        documents: form.documents,
        history: form.history
      };

      if (editingId) {
        await api.updateProperty(editingId, payload);
        onNotify('success', 'Property updated successfully.');
      } else {
        await api.createProperty(payload);
        onNotify('success', 'New property created and saved to portfolio.');
      }
      setShowModal(false);
      await onRefresh();
    } catch (err: any) {
      onNotify('error', err.message || 'Failed to save property');
    } finally {
      setSaving(false);
    }
  };

  const handleStatusChange = async (id: string, status: string, reason?: string) => {
    try {
      await api.changePropertyStatus(id, status, reason);
      onNotify('success', `Listing status changed to ${status.replace('_', ' ')}.`);
      await onRefresh();
    } catch (err: any) {
      onNotify('error', err.message || 'Failed to update status');
    }
  };

  const handleDuplicate = async (id: string) => {
    try {
      await api.duplicateProperty(id);
      onNotify('success', 'Property duplicated as draft.');
      await onRefresh();
    } catch (err: any) {
      onNotify('error', err.message || 'Duplicate failed');
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await api.deleteProperty(id);
      setConfirmDeleteId(null);
      onNotify('success', 'Property deleted from portfolio.');
      await onRefresh();
    } catch (err: any) {
      onNotify('error', err.message || 'Delete failed');
    }
  };

  const handleQuickAssignEmployee = async (propertyId: string, staffId: string) => {
    setAssigningPropId(propertyId);
    try {
      const staff = assignableStaff.find(s => s.id === staffId);
      await api.updateProperty(propertyId, {
        assignedEmployeeId: staffId || '',
        assignedEmployeeName: staff ? staff.name : '',
        ...(staff?.userId ? { contactAgentId: staff.userId } : {})
      });
      onNotify('success', staff ? `Assigned property to ${staff.name}.` : 'Cleared employee assignment.');
      await onRefresh();
    } catch (err: any) {
      onNotify('error', err.message || 'Failed to assign employee');
    } finally {
      setAssigningPropId(null);
    }
  };

  const handleAddCategory = () => {
    const label = newCatForm.label.trim();
    if (!label) return;
    const baseId = label.toLowerCase().replace(/[^\w\s-]/g, '').replace(/[\s-]+/g, '_').slice(0, 40) || `cat_${Date.now()}`;
    if (draftCategories.some(c => c.id === baseId)) {
      onNotify('error', `Category ID '${baseId}' already exists.`);
      return;
    }
    setDraftCategories(prev => [
      ...prev,
      {
        id: baseId,
        label,
        shortLabel: newCatForm.shortLabel.trim() || label,
        description: newCatForm.description.trim()
      }
    ]);
    setNewCatForm({ label: '', shortLabel: '', description: '' });
  };

  const handleSaveCategories = async () => {
    if (draftCategories.length === 0) {
      onNotify('error', 'At least one property category is required.');
      return;
    }
    setSavingMeta(true);
    try {
      await api.updatePropertyCategories(draftCategories);
      await refreshSettings();
      await onRefresh();
      onNotify('success', 'Property categories saved and synced across the platform.');
    } catch (err: any) {
      onNotify('error', err.message || 'Failed to update categories');
    } finally {
      setSavingMeta(false);
    }
  };

  const handleAddUnit = () => {
    const label = newUnitForm.label.trim();
    const short = newUnitForm.short.trim() || label;
    const rawId = (newUnitForm.id.trim() || short).toLowerCase().replace(/[^\w-]/g, '').slice(0, 20);
    if (!rawId || !label) return;
    if (draftUnits.some(u => u.id === rawId)) {
      onNotify('error', `Unit ID '${rawId}' already exists.`);
      return;
    }
    const factor = Number(newUnitForm.toSqmFactor);
    setDraftUnits(prev => [
      ...prev,
      {
        id: rawId,
        label,
        short,
        toSqmFactor: Number.isFinite(factor) && factor > 0 ? factor : 1
      }
    ]);
    setNewUnitForm({ id: '', label: '', short: '', toSqmFactor: '1' });
  };

  const handleSaveUnits = async () => {
    if (draftUnits.length === 0) {
      onNotify('error', 'At least one measurement unit is required.');
      return;
    }
    setSavingMeta(true);
    try {
      await api.updatePropertyUnits(draftUnits);
      await refreshSettings();
      await onRefresh();
      onNotify('success', 'Measurement units updated across filters and property pages.');
    } catch (err: any) {
      onNotify('error', err.message || 'Failed to update units');
    } finally {
      setSavingMeta(false);
    }
  };

  const filtered = properties
    .filter(p => statusFilter === 'all' || p.status === statusFilter)
    .filter(p => categoryFilter === 'all' || p.category === categoryFilter || p.listingType === categoryFilter)
    .filter(p => {
      if (assigneeFilter === 'all') return true;
      if (assigneeFilter === 'unassigned') return !p.assignedEmployeeId && !p.contactAgentId;
      return p.assignedEmployeeId === assigneeFilter || p.contactAgentId === assigneeFilter;
    })
    .filter(p => {
      if (!search.trim()) return true;
      const q = search.toLowerCase();
      return (
        p.title.toLowerCase().includes(q) ||
        p.refNumber.toLowerCase().includes(q) ||
        p.city.toLowerCase().includes(q) ||
        p.country.toLowerCase().includes(q) ||
        (p.assignedEmployeeName || '').toLowerCase().includes(q)
      );
    });

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-serif text-2xl font-bold text-stone-900 dark:text-white">Property Listings Manager</h2>
          <p className="text-xs text-stone-600 dark:text-stone-400">
            Manage {propertyCategories.length} configurable categories, {measurementUnits.length} measurement units, staff assignments, and moderation.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {(hasPermission('properties', 'update') || hasPermission('settings', 'update')) && (
            <button
              type="button"
              onClick={openMetaModal}
              className="inline-flex items-center gap-2 bg-stone-50 dark:bg-stone-900 hover:bg-stone-200 dark:hover:bg-stone-800 border border-stone-300 dark:border-stone-700 text-stone-800 dark:text-stone-200 font-semibold px-3.5 py-2.5 rounded-lg text-xs cursor-pointer"
            >
              <SlidersHorizontal className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
              <span>Categories & Units</span>
            </button>
          )}
          {hasPermission('properties', 'create') && (
            <button
              type="button"
              onClick={openCreateModal}
              className="inline-flex items-center gap-2 bg-amber-600 hover:bg-amber-500 text-stone-950 font-bold px-4 py-2.5 rounded-lg text-xs uppercase tracking-wider cursor-pointer shadow-lg"
            >
              <Plus className="w-4 h-4" />
              <span>Add Property Listing</span>
            </button>
          )}
        </div>
      </div>

      {/* Quick Toggle for Public "List With Us" Property Submissions */}
      {hasPermission('settings', 'update') && (
        <div className="bg-white dark:bg-stone-950 p-4 rounded-xl border border-stone-200 dark:border-stone-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
          <div className="flex items-start gap-2.5">
            <ShieldCheck className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
            <div>
              <p className="font-bold text-stone-900 dark:text-white">
                Public &ldquo;List With Us&rdquo; Client Submissions
              </p>
              <p className="text-[11px] text-stone-500 dark:text-stone-400">
                {settings?.listWithUsEnabled !== false
                  ? 'Enabled — External clients & owners can submit properties via /submit-property for staff review.'
                  : 'Disabled — Only internal administrators and staff can add listings; public "List With Us" links and submission endpoints are turned off.'}
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={togglingListWithUs}
            role="switch"
            aria-checked={settings?.listWithUsEnabled !== false}
            onClick={async () => {
              const nextVal = !(settings?.listWithUsEnabled !== false);
              setTogglingListWithUs(true);
              try {
                await updateSettings({ listWithUsEnabled: nextVal });
                await refreshSettings();
                onNotify(
                  'success',
                  nextVal
                    ? '"List With Us" public submissions are now enabled.'
                    : '"List With Us" public submissions are now disabled (owner-only listing mode).'
                );
              } catch (err: any) {
                onNotify('error', err.message || 'Failed to update submission setting.');
              } finally {
                setTogglingListWithUs(false);
              }
            }}
            className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border font-bold cursor-pointer transition-colors whitespace-nowrap shrink-0 disabled:opacity-50 ${
              settings?.listWithUsEnabled !== false
                ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-300 dark:border-emerald-700 text-emerald-800 dark:text-emerald-300'
                : 'bg-stone-100 dark:bg-stone-900 border-stone-300 dark:border-stone-700 text-stone-700 dark:text-stone-300'
            }`}
          >
            <span
              className={`w-2 h-2 rounded-full ${
                settings?.listWithUsEnabled !== false ? 'bg-emerald-500' : 'bg-stone-400'
              }`}
            />
            <span>{settings?.listWithUsEnabled !== false ? 'List With Us: Enabled' : 'List With Us: Disabled'}</span>
          </button>
        </div>
      )}

      {/* Filters Toolbar */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3 bg-white dark:bg-stone-950 p-3.5 rounded-xl border border-stone-200 dark:border-stone-800 text-xs">
        <div className="flex flex-wrap gap-1">
          {['all', 'published', 'pending_review', 'draft', 'paused', 'rejected', 'archived'].map(st => (
            <button
              key={st}
              onClick={() => setStatusFilter(st)}
              className={`px-3 py-1.5 rounded-lg capitalize font-medium transition-colors cursor-pointer ${
                statusFilter === st
                  ? 'bg-amber-600 text-stone-950 font-bold'
                  : 'text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-white hover:bg-stone-50 dark:hover:bg-stone-900'
              }`}
            >
              {st.replace('_', ' ')}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg px-3 py-1.5 text-xs text-stone-900 dark:text-white cursor-pointer"
          >
            <option value="all">All Categories ({propertyCategories.length})</option>
            {propertyCategories.map(c => (
              <option key={c.id} value={c.id}>{c.label}</option>
            ))}
          </select>

          <select
            value={assigneeFilter}
            onChange={(e) => setAssigneeFilter(e.target.value)}
            className="bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg px-3 py-1.5 text-xs text-stone-900 dark:text-white cursor-pointer max-w-[190px]"
          >
            <option value="all">All Assignees</option>
            <option value="unassigned">Unassigned</option>
            {assignableStaff.map(s => (
              <option key={s.id} value={s.id}>{s.name}</option>
            ))}
          </select>

          <div className="relative">
            <Search className="w-3.5 h-3.5 text-stone-600 dark:text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search title, ref, city, staff..."
              className="pl-8 pr-3 py-1.5 bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg text-xs text-stone-900 dark:text-white focus:outline-none focus:border-amber-500"
            />
          </div>
        </div>
      </div>

      {/* Table */}
      <div className="bg-white dark:bg-stone-950 rounded-2xl border border-stone-200 dark:border-stone-800 overflow-x-auto text-xs">
        <table className="w-full text-left border-collapse min-w-[900px]">
          <thead className="bg-stone-50 dark:bg-stone-900 text-stone-600 dark:text-stone-400 uppercase text-[10px] tracking-wider border-b border-stone-200 dark:border-stone-800">
            <tr>
              <th className="p-3.5">Property</th>
              <th className="p-3.5">Category & Deal</th>
              <th className="p-3.5">Price (Display / Original)</th>
              <th className="p-3.5">Assigned Employee</th>
              <th className="p-3.5">Status</th>
              <th className="p-3.5 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-stone-200 dark:divide-stone-800">
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={6} className="p-8 text-center text-stone-500">
                  No properties match the active filters.
                </td>
              </tr>
            ) : (
              filtered.map(p => {
                const origCur = p.originalCurrency || p.currency || 'USD';
                const origAmt = p.originalPrice ?? p.price;
                const currentAssignedId = p.assignedEmployeeId || p.contactAgentId || '';
                const matchedStaff = assignableStaff.find(s => s.id === currentAssignedId || s.userId === currentAssignedId);
                return (
                  <tr key={p.id} className="hover:bg-stone-50 dark:hover:bg-stone-900/60 transition-colors">
                    <td className="p-3.5">
                      <div className="flex items-center gap-3">
                        <img
                          src={p.images[0]?.url || 'https://images.unsplash.com/photo-1600596542815-ffad4c1539a9?auto=format&fit=crop&w=150&q=80'}
                          alt={p.title}
                          referrerPolicy="no-referrer"
                          className="w-12 h-10 rounded-md object-cover flex-shrink-0 bg-stone-200 dark:bg-stone-800"
                        />
                        <div>
                          <div className="flex items-center gap-1.5">
                            <span className="font-semibold text-stone-900 dark:text-white">{p.title}</span>
                            {p.featured && <Star className="w-3 h-3 text-amber-600 dark:text-amber-400 fill-amber-400" />}
                          </div>
                          <span className="text-[10px] font-mono text-stone-600 dark:text-stone-400">
                            {p.refNumber} • {p.city}, {p.country}
                          </span>
                        </div>
                      </div>
                    </td>
                    <td className="p-3.5">
                      <span className="block font-medium text-stone-800 dark:text-stone-200">
                        {getCategoryLabel(p.category || p.listingType, p.listingType, propertyCategories)}
                      </span>
                      <span className="text-[10px] text-amber-600 dark:text-amber-400 uppercase">{getTransactionLabel(p.transactionType || p.listingType)}</span>
                    </td>
                    <td className="p-3.5 tabular-nums">
                      <span className="font-bold text-amber-600 dark:text-amber-400 font-mono block">
                        {formatPrice(origAmt, p.rentPeriod, origCur)}
                      </span>
                      <span className="text-[10px] text-stone-500">
                        Native: {formatOriginalPrice(origAmt, origCur, p.rentPeriod)} ({origCur})
                      </span>
                    </td>
                    <td className="p-3.5 text-stone-700 dark:text-stone-300">
                      {hasPermission('properties', 'update') ? (
                        <div className="space-y-1">
                          <select
                            aria-label={`Assign employee to ${p.title}`}
                            disabled={assigningPropId === p.id}
                            value={matchedStaff?.id || currentAssignedId}
                            onChange={(e) => handleQuickAssignEmployee(p.id, e.target.value)}
                            className="bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 hover:border-amber-500/60 rounded-lg px-2 py-1 text-[11px] text-stone-900 dark:text-white max-w-[180px] cursor-pointer disabled:opacity-50"
                          >
                            <option value="">-- Unassigned --</option>
                            {assignableStaff.map(st => (
                              <option key={st.id} value={st.id}>{st.name}</option>
                            ))}
                          </select>
                          <span className="text-[10px] text-stone-500 block">
                            {p.ownerName ? `Owner: ${p.ownerName}` : matchedStaff?.subtitle || 'Direct Mandate'}
                          </span>
                        </div>
                      ) : (
                        <div>
                          <span className="block text-stone-700 dark:text-stone-300">{p.assignedEmployeeName || matchedStaff?.name || 'Unassigned'}</span>
                          <span className="text-[10px] text-stone-500">{p.ownerName ? `Owner: ${p.ownerName}` : 'Direct Mandate'}</span>
                        </div>
                      )}
                    </td>
                    <td className="p-3.5">
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider ${
                          p.status === 'published'
                            ? 'bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-400 border border-emerald-800'
                            : p.status === 'pending_review'
                              ? 'bg-amber-100 dark:bg-amber-950 text-amber-700 dark:text-amber-300 border border-amber-800'
                              : p.status === 'rejected'
                                ? 'bg-red-100 dark:bg-red-950 text-red-700 dark:text-red-300 border border-red-800'
                                : 'bg-stone-200 dark:bg-stone-800 text-stone-600 dark:text-stone-400'
                        }`}
                      >
                        {p.status.replace('_', ' ')}
                      </span>
                    </td>
                    <td className="p-3.5 text-right">
                      <div className="flex items-center justify-end gap-1">
                        {p.status === 'pending_review' && hasPermission('properties', 'approve') && (
                          <>
                            <button
                              onClick={() => handleStatusChange(p.id, 'published')}
                              className="bg-emerald-600 hover:bg-emerald-500 text-white px-2 py-1 rounded text-[10px] font-bold uppercase cursor-pointer"
                              title="Approve & Publish"
                            >
                              Approve
                            </button>
                            <button
                              onClick={() => {
                                setRejectingProperty(p);
                                setRejectionReason('');
                              }}
                              className="bg-red-600/80 hover:bg-red-500 text-white px-2 py-1 rounded text-[10px] font-bold uppercase cursor-pointer"
                              title="Reject Submission"
                            >
                              Reject
                            </button>
                          </>
                        )}

                        {p.status === 'published' && hasPermission('properties', 'publish') && (
                          <button
                            onClick={() => handleStatusChange(p.id, 'paused')}
                            className="p-1.5 hover:bg-stone-200 dark:hover:bg-stone-800 rounded text-amber-600 dark:text-amber-400 cursor-pointer"
                            title="Pause Listing"
                          >
                            <PauseCircle className="w-3.5 h-3.5" />
                          </button>
                        )}
                        {(p.status === 'paused' || p.status === 'draft') && hasPermission('properties', 'publish') && (
                          <button
                            onClick={() => handleStatusChange(p.id, 'published')}
                            className="p-1.5 hover:bg-stone-200 dark:hover:bg-stone-800 rounded text-emerald-700 dark:text-emerald-400 cursor-pointer"
                            title="Publish Listing"
                          >
                            <PlayCircle className="w-3.5 h-3.5" />
                          </button>
                        )}

                        {hasPermission('properties', 'update') && (
                          <button
                            onClick={() => openEditModal(p)}
                            className="p-1.5 hover:bg-stone-200 dark:hover:bg-stone-800 rounded text-stone-700 dark:text-stone-300 hover:text-stone-900 dark:hover:text-white cursor-pointer"
                            title="Edit Property"
                          >
                            <Edit className="w-3.5 h-3.5" />
                          </button>
                        )}

                        {hasPermission('properties', 'create') && (
                          <button
                            onClick={() => handleDuplicate(p.id)}
                            className="p-1.5 hover:bg-stone-200 dark:hover:bg-stone-800 rounded text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-white cursor-pointer"
                            title="Duplicate Property"
                          >
                            <Copy className="w-3.5 h-3.5" />
                          </button>
                        )}

                        <button
                          onClick={() => setQrProperty(p)}
                          className="p-1.5 hover:bg-amber-100 dark:hover:bg-amber-950/60 rounded text-amber-700 dark:text-amber-400 cursor-pointer"
                          title="Generate Luxury Print QR Code"
                        >
                          <QrCode className="w-3.5 h-3.5" />
                        </button>

                        <button
                          onClick={() => onNavigate(`/properties/${p.slug || p.id}`)}
                          className="p-1.5 hover:bg-stone-200 dark:hover:bg-stone-800 rounded text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-white cursor-pointer"
                          title="Preview Public Page"
                        >
                          <Eye className="w-3.5 h-3.5" />
                        </button>

                        {hasPermission('properties', 'delete') && (
                          <button
                            onClick={() => setConfirmDeleteId(p.id)}
                            className="p-1.5 hover:bg-red-100 dark:hover:bg-red-950 rounded text-red-600 dark:text-red-400 cursor-pointer"
                            title="Delete Property"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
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

      {/* Reject Reason Modal */}
      {rejectingProperty && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
          <div className="bg-white dark:bg-stone-950 border border-stone-200 dark:border-stone-800 rounded-2xl w-full max-w-md p-6 space-y-4">
            <h3 className="font-serif text-lg font-bold text-red-600 dark:text-red-400">Reject Submission: {rejectingProperty.title}</h3>
            <textarea
              rows={3}
              value={rejectionReason}
              onChange={(e) => setRejectionReason(e.target.value)}
              placeholder="Provide feedback or compliance reason for the client..."
              className="w-full bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg p-3 text-xs text-stone-900 dark:text-white resize-none"
            />
            <div className="flex justify-end gap-2 text-xs">
              <button
                onClick={() => setRejectingProperty(null)}
                className="px-4 py-2 border border-stone-300 dark:border-stone-700 rounded-lg text-stone-700 dark:text-stone-300 cursor-pointer"
              >
                Cancel
              </button>
              <button
                onClick={async () => {
                  await handleStatusChange(rejectingProperty.id, 'rejected', rejectionReason);
                  setRejectingProperty(null);
                }}
                className="px-4 py-2 bg-red-600 hover:bg-red-500 text-white font-bold rounded-lg cursor-pointer"
              >
                Confirm Rejection
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {confirmDeleteId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
          <div className="bg-white dark:bg-stone-950 border border-stone-200 dark:border-stone-800 rounded-2xl w-full max-w-sm p-6 space-y-4">
            <h3 className="font-serif text-lg font-bold text-stone-900 dark:text-white">Delete Property?</h3>
            <p className="text-xs text-stone-600 dark:text-stone-400">
              This permanently removes the listing from the portfolio database.
            </p>
            <div className="flex justify-end gap-2 text-xs">
              <button
                onClick={() => setConfirmDeleteId(null)}
                className="px-4 py-2 border border-stone-300 dark:border-stone-700 rounded-lg text-stone-700 dark:text-stone-300 cursor-pointer"
              >
                Cancel
              </button>
              <button
                onClick={() => handleDelete(confirmDeleteId)}
                className="px-4 py-2 bg-red-600 hover:bg-red-500 text-white font-bold rounded-lg cursor-pointer"
              >
                Delete Permanently
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Create / Edit Property Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-sm p-4 overflow-y-auto">
          <div className="bg-white dark:bg-stone-950 border border-stone-200 dark:border-stone-800 text-stone-900 dark:text-white rounded-2xl w-full max-w-4xl my-8 overflow-hidden shadow-2xl">
            <div className="flex items-center justify-between px-6 py-4 border-b border-stone-200 dark:border-stone-800 bg-stone-50 dark:bg-stone-900">
              <h3 className="font-serif text-lg font-bold text-amber-600 dark:text-amber-400">
                {editingId ? 'Edit Property Listing' : 'Create New Property Listing'}
              </h3>
              <div className="flex items-center gap-2">
                {editingId && (() => {
                  const currentEditProp = properties.find(item => item.id === editingId);
                  if (!currentEditProp) return null;
                  return (
                    <button
                      type="button"
                      onClick={() => setQrProperty(currentEditProp)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-amber-500/40 bg-amber-500/10 hover:bg-amber-500/20 text-amber-700 dark:text-amber-300 text-xs font-semibold cursor-pointer whitespace-nowrap"
                    >
                      <QrCode className="w-3.5 h-3.5" />
                      <span>QR Print Studio</span>
                    </button>
                  );
                })()}
                <button onClick={() => setShowModal(false)} className="text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-white cursor-pointer">
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <form onSubmit={handleSaveProperty} className="p-6 space-y-6 max-h-[80vh] overflow-y-auto text-xs">
              {/* Basic Details */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="md:col-span-2">
                  <label className="block text-stone-700 dark:text-stone-300 font-semibold mb-1">Property Title *</label>
                  <input
                    required
                    value={form.title}
                    onChange={(e) => setForm({ ...form, title: e.target.value })}
                    placeholder="e.g. Palm Jumeirah Architectural Waterfront Villa"
                    className="w-full bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg p-2.5 text-stone-900 dark:text-white"
                  />
                </div>

                <div>
                  <label className="block text-stone-700 dark:text-stone-300 font-semibold mb-1">Property Category *</label>
                  <select
                    value={form.category}
                    onChange={(e) => setForm({ ...form, category: e.target.value as PropertyCategory })}
                    className="w-full bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg p-2.5 text-stone-900 dark:text-white"
                  >
                    {propertyCategories.map(c => (
                      <option key={c.id} value={c.id}>{c.label}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-stone-700 dark:text-stone-300 font-semibold mb-1">Transaction Type *</label>
                  <select
                    value={form.transactionType}
                    onChange={(e) => setForm({ ...form, transactionType: e.target.value })}
                    className="w-full bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg p-2.5 text-stone-900 dark:text-white"
                  >
                    {TRANSACTION_TYPES.map(t => (
                      <option key={t.id} value={t.id}>{t.label}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-stone-700 dark:text-stone-300 font-semibold mb-1">Original Price *</label>
                  <input
                    type="number"
                    required
                    value={form.price}
                    onChange={(e) => setForm({ ...form, price: e.target.value })}
                    className="w-full bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg p-2.5 text-stone-900 dark:text-white"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-stone-700 dark:text-stone-300 font-semibold mb-1">Original Currency</label>
                    <select
                      value={form.currency}
                      onChange={(e) => setForm({ ...form, currency: e.target.value })}
                      className="w-full bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg p-2.5 text-stone-900 dark:text-white"
                    >
                      {currencies.map(c => (
                        <option key={c.code} value={c.code}>{c.code} ({c.symbol.trim()})</option>
                      ))}
                    </select>
                  </div>
                  {(form.transactionType === 'rent' || form.transactionType === 'lease') ? (
                    <div>
                      <label className="block text-stone-700 dark:text-stone-300 font-semibold mb-1">Rent Period</label>
                      <select
                        value={form.rentPeriod}
                        onChange={(e) => setForm({ ...form, rentPeriod: e.target.value as any })}
                        className="w-full bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg p-2.5 text-stone-900 dark:text-white"
                      >
                        <option value="weekly">Weekly</option>
                        <option value="monthly">Monthly</option>
                        <option value="yearly">Yearly</option>
                      </select>
                    </div>
                  ) : (
                    <div>
                      <label className="block text-stone-700 dark:text-stone-300 font-semibold mb-1">Availability</label>
                      <select
                        value={form.availabilityStatus}
                        onChange={(e) => setForm({ ...form, availabilityStatus: e.target.value })}
                        className="w-full bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg p-2.5 text-stone-900 dark:text-white"
                      >
                        <option value="available">Available</option>
                        <option value="under_offer">Under Offer</option>
                        <option value="reserved">Reserved</option>
                        <option value="sold">Sold</option>
                        <option value="leased">Leased</option>
                      </select>
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <div>
                    <label className="block text-stone-700 dark:text-stone-300 font-semibold mb-1">Assigned Employee (Any Staff)</label>
                    <select
                      value={form.assignedEmployeeId}
                      onChange={(e) => {
                        const empId = e.target.value;
                        const staff = assignableStaff.find(s => s.id === empId);
                        setForm(prev => ({
                          ...prev,
                          assignedEmployeeId: empId,
                          contactAgentId: staff?.userId || prev.contactAgentId
                        }));
                      }}
                      className="w-full bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg p-2.5 text-stone-900 dark:text-white"
                    >
                      <option value="">-- Unassigned --</option>
                      {assignableStaff.map(s => (
                        <option key={s.id} value={s.id}>{s.name} ({s.subtitle})</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-stone-700 dark:text-stone-300 font-semibold mb-1">Public Listing Advisor</label>
                    <select
                      value={form.contactAgentId}
                      onChange={(e) => setForm({ ...form, contactAgentId: e.target.value })}
                      className="w-full bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg p-2.5 text-stone-900 dark:text-white"
                    >
                      <option value="">-- Unassigned --</option>
                      {agents.map(a => (
                        <option key={a.id} value={a.id}>{a.name} ({a.role})</option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2 items-end">
                  <div>
                    <label className="block text-stone-700 dark:text-stone-300 font-semibold mb-1">Publication Status</label>
                    <select
                      value={form.status}
                      onChange={(e) => setForm({ ...form, status: e.target.value })}
                      className="w-full bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg p-2.5 text-stone-900 dark:text-white"
                    >
                      <option value="published">Published</option>
                      <option value="draft">Draft</option>
                      <option value="pending_review">Pending Review</option>
                      <option value="paused">Paused</option>
                      <option value="archived">Archived</option>
                    </select>
                  </div>
                  <label className="flex items-center gap-2 pb-2.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={form.featured}
                      onChange={(e) => setForm({ ...form, featured: e.target.checked })}
                      className="rounded"
                    />
                    <span className="text-amber-700 dark:text-amber-300 font-semibold">Featured Listing</span>
                  </label>
                </div>
              </div>

              {/* Location & Interactive Map Picker */}
              <div className="space-y-3 border-t border-stone-200 dark:border-stone-800 pt-4">
                <h4 className="font-serif text-sm font-bold text-amber-700 dark:text-amber-300 flex items-center gap-2">
                  <MapPin className="w-4 h-4" />
                  <span>Location & Interactive Map Coordinates</span>
                </h4>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <input
                    required
                    value={form.country}
                    onChange={(e) => setForm({ ...form, country: e.target.value })}
                    placeholder="Country *"
                    className="bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg p-2.5 text-stone-900 dark:text-white"
                  />
                  <input
                    required
                    value={form.region}
                    onChange={(e) => setForm({ ...form, region: e.target.value })}
                    placeholder="State / Region *"
                    className="bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg p-2.5 text-stone-900 dark:text-white"
                  />
                  <input
                    required
                    value={form.city}
                    onChange={(e) => setForm({ ...form, city: e.target.value })}
                    placeholder="City *"
                    className="bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg p-2.5 text-stone-900 dark:text-white"
                  />
                </div>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <input
                    required
                    value={form.address}
                    onChange={(e) => setForm({ ...form, address: e.target.value })}
                    placeholder="Full Street Address *"
                    className="md:col-span-2 bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg p-2.5 text-stone-900 dark:text-white"
                  />
                  <label className="flex items-center gap-2 cursor-pointer text-stone-700 dark:text-stone-300">
                    <input
                      type="checkbox"
                      checked={form.hideExactAddress}
                      onChange={(e) => setForm({ ...form, hideExactAddress: e.target.checked })}
                    />
                    <span>Hide exact street address publicly</span>
                  </label>
                </div>

                {form.hideExactAddress && (
                  <div className="bg-amber-50/70 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-800/50 rounded-lg p-3 space-y-2.5">
                    <div>
                      <label className="block text-stone-700 dark:text-amber-300 text-[11px] font-semibold mb-1">
                        Public Approximate Enclave / Neighborhood Label
                      </label>
                      <input
                        value={form.approximateLocation}
                        onChange={(e) => setForm({ ...form, approximateLocation: e.target.value })}
                        placeholder="e.g. Kensington & Chelsea, London W8"
                        className="w-full bg-white dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg p-2 text-stone-900 dark:text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-stone-700 dark:text-amber-300 text-[11px] font-semibold mb-1">
                        Public Map Pin Rule
                      </label>
                      <select
                        value={form.confidentialPinMode}
                        onChange={(e) =>
                          setForm({
                            ...form,
                            confidentialPinMode: e.target.value === 'locality_only' ? 'locality_only' : 'approximate_pin'
                          })
                        }
                        className="w-full bg-white dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg p-2 text-stone-900 dark:text-white text-xs"
                      >
                        <option value="approximate_pin">Show neighborhood-level public pin (~1.2 km enclave)</option>
                        <option value="locality_only">Withhold public map pin (show locality text only)</option>
                      </select>
                    </div>
                    <p className="text-[10px] text-stone-500 dark:text-stone-400">
                      Authorized staff and confirmed viewers continue seeing the exact street address and coordinates below, while public visitors receive only the configured public locality or enclave pin.
                    </p>
                  </div>
                )}

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-stone-600 dark:text-stone-400 text-[11px] mb-1">Latitude (Optional)</label>
                    <input
                      type="number"
                      step="0.000001"
                      placeholder="e.g. 51.5095"
                      value={form.lat}
                      onChange={(e) => setForm({ ...form, lat: e.target.value })}
                      className="w-full bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg p-2 text-stone-900 dark:text-white font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-stone-600 dark:text-stone-400 text-[11px] mb-1">Longitude (Optional)</label>
                    <input
                      type="number"
                      step="0.000001"
                      placeholder="e.g. -0.1475"
                      value={form.lng}
                      onChange={(e) => setForm({ ...form, lng: e.target.value })}
                      className="w-full bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg p-2 text-stone-900 dark:text-white font-mono"
                    />
                  </div>
                </div>

                <PropertyMap
                  properties={[]}
                  pickerMode
                  pickerCoordinates={
                    form.lat.trim() !== '' &&
                    form.lng.trim() !== '' &&
                    Number.isFinite(Number(form.lat)) &&
                    Number.isFinite(Number(form.lng))
                      ? { lat: Number(form.lat), lng: Number(form.lng) }
                      : undefined
                  }
                  onSelectCoordinates={(coords) => setForm(prev => ({ ...prev, lat: String(coords.lat), lng: String(coords.lng) }))}
                />
              </div>

              {/* Specifications & Description */}
              <div className="space-y-3 border-t border-stone-200 dark:border-stone-800 pt-4">
                <h4 className="font-serif text-sm font-bold text-amber-700 dark:text-amber-300">Specifications & Narrative</h4>
                <div className="grid grid-cols-2 sm:grid-cols-7 gap-2.5">
                  <div>
                    <label className="block text-stone-600 dark:text-stone-400 text-[10px] mb-1">Area Size</label>
                    <input type="number" value={form.propertySize} onChange={(e) => setForm({ ...form, propertySize: e.target.value })} className="w-full bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg p-2 text-stone-900 dark:text-white" />
                  </div>
                  <div>
                    <label className="block text-stone-600 dark:text-stone-400 text-[10px] mb-1">Unit</label>
                    <select value={form.sizeUnit} onChange={(e) => setForm({ ...form, sizeUnit: e.target.value as UnitSystem })} className="w-full bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg p-2 text-stone-900 dark:text-white">
                      {measurementUnits.map(u => <option key={u.id} value={u.id}>{u.short} ({u.label})</option>)}
                    </select>
                  </div>
                  <div>
                    <label className="block text-stone-600 dark:text-stone-400 text-[10px] mb-1">Beds</label>
                    <input type="number" value={form.bedrooms} onChange={(e) => setForm({ ...form, bedrooms: e.target.value })} className="w-full bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg p-2 text-stone-900 dark:text-white" />
                  </div>
                  <div>
                    <label className="block text-stone-600 dark:text-stone-400 text-[10px] mb-1">Baths</label>
                    <input type="number" step="0.5" value={form.bathrooms} onChange={(e) => setForm({ ...form, bathrooms: e.target.value })} className="w-full bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg p-2 text-stone-900 dark:text-white" />
                  </div>
                  <div>
                    <label className="block text-stone-600 dark:text-stone-400 text-[10px] mb-1">Parking</label>
                    <input type="number" value={form.parkingSpaces} onChange={(e) => setForm({ ...form, parkingSpaces: e.target.value })} className="w-full bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg p-2 text-stone-900 dark:text-white" />
                  </div>
                  <div>
                    <label className="block text-stone-600 dark:text-stone-400 text-[10px] mb-1">Year Built</label>
                    <input
                      type="number"
                      min="1700"
                      max={new Date().getFullYear() + 10}
                      value={form.yearBuilt}
                      onChange={(e) => setForm({ ...form, yearBuilt: e.target.value })}
                      className="w-full bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg p-2 text-stone-900 dark:text-white font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-stone-600 dark:text-stone-400 text-[10px] mb-1">Condition</label>
                    <select value={form.condition} onChange={(e) => setForm({ ...form, condition: e.target.value })} className="w-full bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg p-2 text-stone-900 dark:text-white">
                      <option value="new">Brand New</option>
                      <option value="excellent">Excellent</option>
                      <option value="renovated">Renovated</option>
                      <option value="good">Good</option>
                      <option value="under_construction">Under Construction</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-stone-700 dark:text-stone-300 font-semibold mb-1">Features & Amenities (comma-separated)</label>
                  <input
                    value={form.featuresText}
                    onChange={(e) => setForm({ ...form, featuresText: e.target.value })}
                    placeholder="Infinity Pool, Private Marina Berth, Smart Automation, Concierge"
                    className="w-full bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg p-2.5 text-stone-900 dark:text-white"
                  />
                </div>

                <div>
                  <label className="block text-stone-700 dark:text-stone-300 font-semibold mb-1">Complete Property Description</label>
                  <textarea
                    rows={4}
                    value={form.description}
                    onChange={(e) => setForm({ ...form, description: e.target.value })}
                    className="w-full bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg p-2.5 text-stone-900 dark:text-white"
                  />
                </div>
              </div>

              {/* Property Historical Timeline Milestones */}
              <div className="space-y-3 border-t border-stone-200 dark:border-stone-800 pt-4">
                <div className="flex items-center justify-between">
                  <h4 className="font-serif text-sm font-bold text-amber-700 dark:text-amber-300 flex items-center gap-1.5">
                    <History className="w-4 h-4" />
                    <span>Historical Timeline (Sales, Price Adjustments, Renovations)</span>
                  </h4>
                  <span className="text-[11px] text-stone-500 font-mono">
                    {form.history.length} milestone{form.history.length === 1 ? '' : 's'}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 bg-stone-50 dark:bg-stone-900/70 p-3 rounded-xl border border-stone-200 dark:border-stone-800">
                  <input
                    type="date"
                    value={newHistoryItem.date}
                    onChange={(e) => setNewHistoryItem(prev => ({ ...prev, date: e.target.value }))}
                    className="sm:col-span-2 bg-white dark:bg-stone-950 border border-stone-300 dark:border-stone-700 rounded-lg p-2 text-stone-900 dark:text-white font-mono"
                  />
                  <select
                    value={newHistoryItem.category}
                    onChange={(e) => setNewHistoryItem(prev => ({ ...prev, category: e.target.value as PropertyHistoryCategory }))}
                    className="sm:col-span-2 bg-white dark:bg-stone-950 border border-stone-300 dark:border-stone-700 rounded-lg p-2 text-stone-900 dark:text-white"
                  >
                    <option value="price_adjustment">Price Adjustment</option>
                    <option value="sale">Recorded Sale</option>
                    <option value="renovation">Renovation</option>
                    <option value="valuation">Valuation / Appraisal</option>
                    <option value="listing">Market Listing</option>
                    <option value="milestone">General Milestone</option>
                  </select>
                  <input
                    type="text"
                    value={newHistoryItem.title}
                    onChange={(e) => setNewHistoryItem(prev => ({ ...prev, title: e.target.value }))}
                    placeholder="Milestone title *"
                    className="sm:col-span-3 bg-white dark:bg-stone-950 border border-stone-300 dark:border-stone-700 rounded-lg p-2 text-stone-900 dark:text-white"
                  />
                  <input
                    type="number"
                    value={newHistoryItem.price}
                    onChange={(e) => setNewHistoryItem(prev => ({ ...prev, price: e.target.value }))}
                    placeholder={`Value (${form.currency})`}
                    className="sm:col-span-2 bg-white dark:bg-stone-950 border border-stone-300 dark:border-stone-700 rounded-lg p-2 text-stone-900 dark:text-white font-mono"
                  />
                  <input
                    type="text"
                    value={newHistoryItem.source}
                    onChange={(e) => setNewHistoryItem(prev => ({ ...prev, source: e.target.value }))}
                    placeholder="Source (e.g. Registry)"
                    className="sm:col-span-2 bg-white dark:bg-stone-950 border border-stone-300 dark:border-stone-700 rounded-lg p-2 text-stone-900 dark:text-white"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (!newHistoryItem.title.trim()) return;
                      const parsedPrice = Number(newHistoryItem.price);
                      const entry: PropertyHistoryEvent = {
                        id: `hist-${Date.now()}`,
                        date: newHistoryItem.date || new Date().toISOString().slice(0, 10),
                        category: newHistoryItem.category,
                        title: newHistoryItem.title.trim(),
                        price: Number.isFinite(parsedPrice) && parsedPrice > 0 ? parsedPrice : undefined,
                        currency: form.currency,
                        description: newHistoryItem.description.trim() || undefined,
                        source: newHistoryItem.source.trim() || undefined
                      };
                      setForm(prev => ({
                        ...prev,
                        history: [...prev.history, entry].sort((a, b) => b.date.localeCompare(a.date))
                      }));
                      setNewHistoryItem(prev => ({ ...prev, title: '', price: '', description: '', source: '' }));
                    }}
                    className="sm:col-span-1 bg-amber-600 hover:bg-amber-500 text-stone-950 font-bold rounded-lg px-2 py-2 cursor-pointer"
                  >
                    + Add
                  </button>
                  <input
                    type="text"
                    value={newHistoryItem.description}
                    onChange={(e) => setNewHistoryItem(prev => ({ ...prev, description: e.target.value }))}
                    placeholder="Optional notes (e.g., Full architectural kitchen modernization and solar roof upgrade)"
                    className="sm:col-span-12 bg-white dark:bg-stone-950 border border-stone-300 dark:border-stone-700 rounded-lg p-2 text-stone-900 dark:text-white"
                  />
                </div>

                {form.history.length > 0 && (
                  <div className="space-y-1.5 max-h-40 overflow-y-auto pr-1">
                    {form.history.map((h) => (
                      <div
                        key={h.id}
                        className="flex items-center justify-between gap-2 bg-stone-50 dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-lg px-3 py-2 text-[11px]"
                      >
                        <div className="min-w-0 flex items-center gap-2">
                          <span className="font-mono text-stone-500 shrink-0">{h.date}</span>
                          <span className="font-semibold text-amber-700 dark:text-amber-400 uppercase text-[10px] shrink-0">
                            {h.category.replace('_', ' ')}
                          </span>
                          <span className="font-semibold truncate text-stone-900 dark:text-white">{h.title}</span>
                          {typeof h.price === 'number' && h.price > 0 && (
                            <span className="font-mono text-emerald-700 dark:text-emerald-400 shrink-0">
                              {h.currency || form.currency} {h.price.toLocaleString()}
                            </span>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => setForm(prev => ({ ...prev, history: prev.history.filter(x => x.id !== h.id) }))}
                          className="text-red-600 dark:text-red-400 hover:underline cursor-pointer shrink-0"
                        >
                          Remove
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Media Gallery & Floor Plans */}
              <div className="space-y-3 border-t border-stone-200 dark:border-stone-800 pt-4">
                <h4 className="font-serif text-sm font-bold text-amber-700 dark:text-amber-300">Images, Floor Plans & Documents</h4>
                <div className="flex flex-wrap items-center gap-2">
                  <label className="inline-flex items-center gap-1.5 bg-stone-200 dark:bg-stone-800 hover:bg-stone-300 dark:hover:bg-stone-700 text-stone-800 dark:text-stone-200 px-3 py-2 rounded-lg cursor-pointer">
                    <Upload className="w-3.5 h-3.5" />
                    <span>{uploadingMedia ? 'Uploading...' : 'Upload Images'}</span>
                    <input type="file" multiple accept="image/*" onChange={handleUploadImages} className="hidden" />
                  </label>
                  <input
                    value={newImageUrl}
                    onChange={(e) => setNewImageUrl(e.target.value)}
                    placeholder="Or paste image URL..."
                    className="flex-1 min-w-[200px] bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg p-2 text-stone-900 dark:text-white"
                  />
                  <button type="button" onClick={handleAddImageUrl} className="px-3 py-2 bg-stone-200 dark:bg-stone-800 hover:bg-stone-300 dark:hover:bg-stone-700 rounded-lg text-amber-700 dark:text-amber-300 font-semibold cursor-pointer">
                    Add Image URL
                  </button>
                </div>

                {form.images.length > 0 && (
                  <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
                    {form.images.map((img, i) => (
                      <div key={img.id} className="relative rounded-lg overflow-hidden border border-stone-200 dark:border-stone-800 bg-stone-50 dark:bg-stone-900">
                        <img src={img.url} alt="" referrerPolicy="no-referrer" className="w-full h-20 object-cover" />
                        <button
                          type="button"
                          onClick={() => setForm(prev => ({ ...prev, images: prev.images.filter((_, idx) => idx !== i) }))}
                          className="absolute top-1 right-1 p-1 bg-black/70 text-red-600 dark:text-red-400 rounded cursor-pointer"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-4 gap-2 pt-2">
                  <select
                    value={newDocKind}
                    onChange={(e) => setNewDocKind(e.target.value as any)}
                    className="bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg p-2 text-stone-900 dark:text-white"
                  >
                    <option value="floorPlans">Floor Plan</option>
                    <option value="documents">Property Document</option>
                  </select>
                  <input
                    value={newDocTitle}
                    onChange={(e) => setNewDocTitle(e.target.value)}
                    placeholder="Document title (e.g. Level 1 Floor Plan)"
                    className="bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg p-2 text-stone-900 dark:text-white"
                  />
                  <input
                    value={newDocUrl}
                    onChange={(e) => setNewDocUrl(e.target.value)}
                    placeholder="Document URL"
                    className="bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg p-2 text-stone-900 dark:text-white"
                  />
                  <button
                    type="button"
                    onClick={handleAddDocument}
                    className="px-3 py-2 bg-stone-200 dark:bg-stone-800 hover:bg-stone-300 dark:hover:bg-stone-700 text-amber-700 dark:text-amber-300 font-semibold rounded-lg cursor-pointer inline-flex items-center justify-center gap-1"
                  >
                    <FileText className="w-3.5 h-3.5" />
                    <span>Attach</span>
                  </button>
                </div>

                {(form.floorPlans.length > 0 || form.documents.length > 0) && (
                  <div className="flex flex-wrap gap-2">
                    {form.floorPlans.map(fp => (
                      <span key={fp.id} className="inline-flex items-center gap-1.5 bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 px-2.5 py-1 rounded text-[11px]">
                        Floor Plan: {fp.title}
                        <button type="button" onClick={() => setForm(prev => ({ ...prev, floorPlans: prev.floorPlans.filter(x => x.id !== fp.id) }))} className="text-red-600 dark:text-red-400 cursor-pointer">
                          <X className="w-3 h-3" />
                        </button>
                      </span>
                    ))}
                    {form.documents.map(doc => (
                      <span key={doc.id} className="inline-flex items-center gap-1.5 bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 px-2.5 py-1 rounded text-[11px]">
                        Doc: {doc.title}
                        <button type="button" onClick={() => setForm(prev => ({ ...prev, documents: prev.documents.filter(x => x.id !== doc.id) }))} className="text-red-600 dark:text-red-400 cursor-pointer">
                          <X className="w-3 h-3" />
                        </button>
                      </span>
                    ))}
                  </div>
                )}

                <div className="pt-2">
                  <label className="block text-stone-700 dark:text-stone-300 font-semibold mb-1">
                    360° Virtual Tour Embed Link (Optional — Matterport, Kuula, CloudPano, or YouTube 360)
                  </label>
                  <input
                    type="url"
                    value={form.virtualTourUrl}
                    onChange={(e) => setForm({ ...form, virtualTourUrl: e.target.value })}
                    placeholder="https://my.matterport.com/show/?m=... or https://kuula.co/share/..."
                    className="w-full bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg p-2.5 text-stone-900 dark:text-white font-mono text-[11px]"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-3 pt-4 border-t border-stone-200 dark:border-stone-800">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="px-4 py-2 border border-stone-300 dark:border-stone-700 rounded-lg text-stone-700 dark:text-stone-300 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-6 py-2 bg-amber-600 hover:bg-amber-500 text-stone-950 font-bold rounded-lg uppercase tracking-wider cursor-pointer"
                >
                  {saving ? 'Saving...' : editingId ? 'Save Changes' : 'Create Property'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Manage Property Categories & Measurement Units Modal */}
      {showMetaModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-sm p-4 overflow-y-auto">
          <div className="bg-white dark:bg-stone-950 border border-stone-200 dark:border-stone-800 text-stone-900 dark:text-white rounded-2xl w-full max-w-4xl my-8 overflow-hidden shadow-2xl">
            <div className="flex items-center justify-between px-6 py-4 border-b border-stone-200 dark:border-stone-800 bg-stone-50 dark:bg-stone-900">
              <div className="flex items-center gap-2">
                <SlidersHorizontal className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                <h3 className="font-serif text-lg font-bold text-stone-900 dark:text-white">
                  Manage Portfolio Categories & Measurement Units
                </h3>
              </div>
              <button type="button" onClick={() => setShowMetaModal(false)} className="text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-white cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-5 max-h-[80vh] overflow-y-auto text-xs">
              <div className="flex gap-2 bg-stone-50 dark:bg-stone-900 p-1.5 rounded-xl border border-stone-200 dark:border-stone-800 w-fit">
                <button
                  type="button"
                  onClick={() => setMetaTab('categories')}
                  className={`px-4 py-1.5 rounded-lg font-semibold cursor-pointer ${
                    metaTab === 'categories' ? 'bg-amber-600 text-stone-950' : 'text-stone-700 dark:text-stone-300 hover:text-stone-900 dark:hover:text-white'
                  }`}
                >
                  Property Categories ({draftCategories.length})
                </button>
                <button
                  type="button"
                  onClick={() => setMetaTab('units')}
                  className={`px-4 py-1.5 rounded-lg font-semibold cursor-pointer ${
                    metaTab === 'units' ? 'bg-amber-600 text-stone-950' : 'text-stone-700 dark:text-stone-300 hover:text-stone-900 dark:hover:text-white'
                  }`}
                >
                  Measurement Units ({draftUnits.length})
                </button>
              </div>

              {metaTab === 'categories' && (
                <div className="space-y-4">
                  <div className="bg-stone-50 dark:bg-stone-900/70 border border-stone-200 dark:border-stone-800 rounded-xl p-4 space-y-3">
                    <h4 className="font-semibold text-amber-700 dark:text-amber-300 uppercase text-[11px] tracking-wider">Add New Property Category</h4>
                    <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                      <input
                        value={newCatForm.label}
                        onChange={(e) => setNewCatForm(prev => ({ ...prev, label: e.target.value }))}
                        placeholder="Category Name (e.g. Vineyards) *"
                        className="bg-white dark:bg-stone-950 border border-stone-300 dark:border-stone-700 rounded-lg p-2 text-stone-900 dark:text-white"
                      />
                      <input
                        value={newCatForm.shortLabel}
                        onChange={(e) => setNewCatForm(prev => ({ ...prev, shortLabel: e.target.value }))}
                        placeholder="Short Label (optional)"
                        className="bg-white dark:bg-stone-950 border border-stone-300 dark:border-stone-700 rounded-lg p-2 text-stone-900 dark:text-white"
                      />
                      <input
                        value={newCatForm.description}
                        onChange={(e) => setNewCatForm(prev => ({ ...prev, description: e.target.value }))}
                        placeholder="Description"
                        className="bg-white dark:bg-stone-950 border border-stone-300 dark:border-stone-700 rounded-lg p-2 text-stone-900 dark:text-white"
                      />
                      <button
                        type="button"
                        onClick={handleAddCategory}
                        className="bg-amber-600 hover:bg-amber-500 text-stone-950 font-bold rounded-lg px-3 py-2 cursor-pointer"
                      >
                        + Add Category
                      </button>
                    </div>
                  </div>

                  <div className="space-y-2">
                    {draftCategories.map((cat, idx) => (
                      <div key={cat.id} className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center bg-stone-50 dark:bg-stone-900 p-3 rounded-xl border border-stone-200 dark:border-stone-800">
                        <span className="sm:col-span-2 font-mono text-[10px] text-amber-600 dark:text-amber-400 truncate" title={cat.id}>{cat.id}</span>
                        <input
                          value={cat.label}
                          onChange={(e) => setDraftCategories(prev => prev.map((c, i) => (i === idx ? { ...c, label: e.target.value } : c)))}
                          placeholder="Full Label"
                          className="sm:col-span-3 bg-white dark:bg-stone-950 border border-stone-300 dark:border-stone-700 rounded-lg p-2 text-stone-900 dark:text-white"
                        />
                        <input
                          value={cat.shortLabel || ''}
                          onChange={(e) => setDraftCategories(prev => prev.map((c, i) => (i === idx ? { ...c, shortLabel: e.target.value } : c)))}
                          placeholder="Short Label"
                          className="sm:col-span-2 bg-white dark:bg-stone-950 border border-stone-300 dark:border-stone-700 rounded-lg p-2 text-stone-900 dark:text-white"
                        />
                        <input
                          value={cat.description || ''}
                          onChange={(e) => setDraftCategories(prev => prev.map((c, i) => (i === idx ? { ...c, description: e.target.value } : c)))}
                          placeholder="Description"
                          className="sm:col-span-4 bg-white dark:bg-stone-950 border border-stone-300 dark:border-stone-700 rounded-lg p-2 text-stone-700 dark:text-stone-300"
                        />
                        <div className="sm:col-span-1 flex justify-end">
                          <button
                            type="button"
                            disabled={draftCategories.length <= 1}
                            onClick={() => setDraftCategories(prev => prev.filter((_, i) => i !== idx))}
                            className="p-2 text-red-600 dark:text-red-400 hover:bg-red-100 dark:hover:bg-red-950 rounded-lg disabled:opacity-30 cursor-pointer"
                            title="Remove Category"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="flex justify-end gap-2 pt-2 border-t border-stone-200 dark:border-stone-800">
                    <button type="button" onClick={() => setShowMetaModal(false)} className="px-4 py-2 border border-stone-300 dark:border-stone-700 rounded-lg text-stone-700 dark:text-stone-300 cursor-pointer">
                      Close
                    </button>
                    <button
                      type="button"
                      disabled={savingMeta}
                      onClick={handleSaveCategories}
                      className="px-5 py-2 bg-amber-600 hover:bg-amber-500 text-stone-950 font-bold rounded-lg uppercase tracking-wider cursor-pointer disabled:opacity-50"
                    >
                      {savingMeta ? 'Saving...' : 'Save Categories'}
                    </button>
                  </div>
                </div>
              )}

              {metaTab === 'units' && (
                <div className="space-y-4">
                  <div className="bg-stone-50 dark:bg-stone-900/70 border border-stone-200 dark:border-stone-800 rounded-xl p-4 space-y-3">
                    <h4 className="font-semibold text-amber-700 dark:text-amber-300 uppercase text-[11px] tracking-wider">Add New Measurement Unit</h4>
                    <div className="grid grid-cols-1 sm:grid-cols-5 gap-2">
                      <input
                        value={newUnitForm.id}
                        onChange={(e) => setNewUnitForm(prev => ({ ...prev, id: e.target.value }))}
                        placeholder="Key (e.g. dunam)"
                        className="bg-white dark:bg-stone-950 border border-stone-300 dark:border-stone-700 rounded-lg p-2 text-stone-900 dark:text-white font-mono"
                      />
                      <input
                        value={newUnitForm.label}
                        onChange={(e) => setNewUnitForm(prev => ({ ...prev, label: e.target.value }))}
                        placeholder="Label (e.g. Dunams) *"
                        className="bg-white dark:bg-stone-950 border border-stone-300 dark:border-stone-700 rounded-lg p-2 text-stone-900 dark:text-white"
                      />
                      <input
                        value={newUnitForm.short}
                        onChange={(e) => setNewUnitForm(prev => ({ ...prev, short: e.target.value }))}
                        placeholder="Short (e.g. dnm)"
                        className="bg-white dark:bg-stone-950 border border-stone-300 dark:border-stone-700 rounded-lg p-2 text-stone-900 dark:text-white"
                      />
                      <input
                        type="number"
                        step="0.0001"
                        min="0.0001"
                        value={newUnitForm.toSqmFactor}
                        onChange={(e) => setNewUnitForm(prev => ({ ...prev, toSqmFactor: e.target.value }))}
                        placeholder="Sqm Factor (e.g. 1000)"
                        className="bg-white dark:bg-stone-950 border border-stone-300 dark:border-stone-700 rounded-lg p-2 text-stone-900 dark:text-white font-mono"
                      />
                      <button
                        type="button"
                        onClick={handleAddUnit}
                        className="bg-amber-600 hover:bg-amber-500 text-stone-950 font-bold rounded-lg px-3 py-2 cursor-pointer"
                      >
                        + Add Unit
                      </button>
                    </div>
                    <p className="text-[10px] text-stone-600 dark:text-stone-400">
                      Sqm Factor defines how many square meters equal 1 unit (e.g., 1 sqm = 1, 1 sqft = 0.092903, 1 acre = 4046.856, 1 hectare = 10000).
                    </p>
                  </div>

                  <div className="space-y-2">
                    {draftUnits.map((unit, idx) => (
                      <div key={unit.id} className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center bg-stone-50 dark:bg-stone-900 p-3 rounded-xl border border-stone-200 dark:border-stone-800">
                        <span className="sm:col-span-2 font-mono text-[10px] text-amber-600 dark:text-amber-400 truncate">{unit.id}</span>
                        <input
                          value={unit.label}
                          onChange={(e) => setDraftUnits(prev => prev.map((u, i) => (i === idx ? { ...u, label: e.target.value } : u)))}
                          placeholder="Display Label"
                          className="sm:col-span-4 bg-white dark:bg-stone-950 border border-stone-300 dark:border-stone-700 rounded-lg p-2 text-stone-900 dark:text-white"
                        />
                        <input
                          value={unit.short}
                          onChange={(e) => setDraftUnits(prev => prev.map((u, i) => (i === idx ? { ...u, short: e.target.value } : u)))}
                          placeholder="Abbreviation"
                          className="sm:col-span-2 bg-white dark:bg-stone-950 border border-stone-300 dark:border-stone-700 rounded-lg p-2 text-stone-900 dark:text-white"
                        />
                        <input
                          type="number"
                          step="0.0001"
                          min="0.0001"
                          value={unit.toSqmFactor}
                          onChange={(e) => setDraftUnits(prev => prev.map((u, i) => (i === idx ? { ...u, toSqmFactor: Number(e.target.value) || 1 } : u)))}
                          placeholder="Sqm Factor"
                          className="sm:col-span-3 bg-white dark:bg-stone-950 border border-stone-300 dark:border-stone-700 rounded-lg p-2 text-stone-900 dark:text-white font-mono"
                        />
                        <div className="sm:col-span-1 flex justify-end">
                          <button
                            type="button"
                            disabled={draftUnits.length <= 1}
                            onClick={() => setDraftUnits(prev => prev.filter((_, i) => i !== idx))}
                            className="p-2 text-red-600 dark:text-red-400 hover:bg-red-100 dark:hover:bg-red-950 rounded-lg disabled:opacity-30 cursor-pointer"
                            title="Remove Unit"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="flex justify-end gap-2 pt-2 border-t border-stone-200 dark:border-stone-800">
                    <button type="button" onClick={() => setShowMetaModal(false)} className="px-4 py-2 border border-stone-300 dark:border-stone-700 rounded-lg text-stone-700 dark:text-stone-300 cursor-pointer">
                      Close
                    </button>
                    <button
                      type="button"
                      disabled={savingMeta}
                      onClick={handleSaveUnits}
                      className="px-5 py-2 bg-amber-600 hover:bg-amber-500 text-stone-950 font-bold rounded-lg uppercase tracking-wider cursor-pointer disabled:opacity-50"
                    >
                      {savingMeta ? 'Saving...' : 'Save Units'}
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Luxury QR Code & Print Studio Modal */}
      <PropertyQrStudioModal
        property={qrProperty}
        onClose={() => setQrProperty(null)}
        onNotify={onNotify}
      />
    </div>
  );
};
