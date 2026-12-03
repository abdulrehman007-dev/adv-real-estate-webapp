import React, { useState, useEffect, useMemo } from 'react';
import {
  Search,
  Globe,
  Building2,
  FileText,
  Save,
  Share2,
  ExternalLink,
  CheckCircle2,
  AlertCircle,
  Image as ImageIcon
} from 'lucide-react';
import { api } from '../../lib/api.ts';
import { useCompany } from '../../context/CompanyContext.tsx';
import { useCustomizer } from '../../context/CustomizerContext.tsx';
import type { Property, DynamicPage, CustomizerSettings } from '../../types/index.ts';

interface AdminSeoManagerProps {
  properties: Property[];
  onRefresh: () => Promise<void>;
  onNotify: (type: 'success' | 'error', message: string) => void;
}

type TargetKind = 'properties' | 'pages' | 'global';

interface SeoDraft {
  seoTitle: string;
  seoDescription: string;
  seoKeywords: string;
  ogTitle: string;
  ogDescription: string;
  ogImage: string;
  ogType: string;
  canonicalUrl: string;
}

function getTitleHealth(len: number): { label: string; cls: string } {
  if (len === 0) return { label: 'Empty', cls: 'text-stone-500' };
  if (len >= 30 && len <= 60) return { label: `${len}/60 Optimal`, cls: 'text-emerald-600 dark:text-emerald-400' };
  if (len < 30) return { label: `${len}/60 Too short`, cls: 'text-amber-600 dark:text-amber-400' };
  return { label: `${len}/60 Truncates`, cls: 'text-red-600 dark:text-red-400' };
}

function getDescHealth(len: number): { label: string; cls: string } {
  if (len === 0) return { label: 'Empty', cls: 'text-stone-500' };
  if (len >= 120 && len <= 160) return { label: `${len}/160 Optimal`, cls: 'text-emerald-600 dark:text-emerald-400' };
  if (len < 120) return { label: `${len}/160 Short`, cls: 'text-amber-600 dark:text-amber-400' };
  return { label: `${len}/160 Truncates`, cls: 'text-red-600 dark:text-red-400' };
}

export const AdminSeoManager: React.FC<AdminSeoManagerProps> = ({
  properties,
  onRefresh,
  onNotify
}) => {
  const { settings } = useCompany();
  const { customizer, refreshCustomizer } = useCustomizer();

  const [targetKind, setTargetKind] = useState<TargetKind>('properties');
  const [pages, setPages] = useState<DynamicPage[]>([]);
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState<string>('');
  const [saving, setSaving] = useState(false);

  const [draft, setDraft] = useState<SeoDraft>({
    seoTitle: '',
    seoDescription: '',
    seoKeywords: '',
    ogTitle: '',
    ogDescription: '',
    ogImage: '',
    ogType: 'website',
    canonicalUrl: ''
  });

  useEffect(() => {
    api
      .getAdminPages()
      .then(res => {
        setPages(res.pages || []);
      })
      .catch(() => {});
  }, []);

  // Ensure a valid item is selected when switching tabs or loading data
  useEffect(() => {
    if (targetKind === 'properties') {
      if (properties.length > 0 && !properties.some(p => p.id === selectedId)) {
        setSelectedId(properties[0].id);
      }
    } else if (targetKind === 'pages') {
      if (pages.length > 0 && !pages.some(pg => pg.id === selectedId)) {
        setSelectedId(pages[0].id);
      }
    } else {
      setSelectedId('global');
    }
  }, [targetKind, properties, pages]);

  const selectedProperty = useMemo(
    () => (targetKind === 'properties' ? properties.find(p => p.id === selectedId) : undefined),
    [targetKind, properties, selectedId]
  );

  const selectedPage = useMemo(
    () => (targetKind === 'pages' ? pages.find(p => p.id === selectedId) : undefined),
    [targetKind, pages, selectedId]
  );

  const brandName = customizer?.brandName || settings?.companyName || 'Luxury Real Estate';
  const baseOrigin = typeof window !== 'undefined' ? window.location.origin : 'https://example.com';

  // Hydrate draft whenever selected target changes
  useEffect(() => {
    if (targetKind === 'properties' && selectedProperty) {
      const autoTitle = `${selectedProperty.title} | ${selectedProperty.city} — ${brandName}`;
      const autoDesc = (selectedProperty.description || '').slice(0, 155);
      setDraft({
        seoTitle: selectedProperty.seoTitle ?? autoTitle,
        seoDescription: selectedProperty.seoDescription ?? autoDesc,
        seoKeywords: selectedProperty.seoKeywords ?? `${selectedProperty.city}, ${selectedProperty.country}, ${selectedProperty.category || 'luxury real estate'}`,
        ogTitle: selectedProperty.ogTitle ?? (selectedProperty.seoTitle || selectedProperty.title),
        ogDescription: selectedProperty.ogDescription ?? (selectedProperty.seoDescription || autoDesc),
        ogImage: selectedProperty.ogImage ?? (selectedProperty.images?.[0]?.url || ''),
        ogType: selectedProperty.ogType || 'article',
        canonicalUrl: selectedProperty.canonicalUrl ?? `/properties/${selectedProperty.slug || selectedProperty.id}`
      });
    } else if (targetKind === 'pages' && selectedPage) {
      const routePath = selectedPage.systemRoute || `/p/${selectedPage.slug}`;
      setDraft({
        seoTitle: selectedPage.seoTitle ?? `${selectedPage.title} | ${brandName}`,
        seoDescription: selectedPage.seoDescription ?? '',
        seoKeywords: selectedPage.seoKeywords ?? '',
        ogTitle: selectedPage.ogTitle ?? (selectedPage.seoTitle || selectedPage.title),
        ogDescription: selectedPage.ogDescription ?? (selectedPage.seoDescription || ''),
        ogImage: selectedPage.ogImage ?? (selectedPage.featuredImage || ''),
        ogType: selectedPage.ogType || 'website',
        canonicalUrl: selectedPage.canonicalUrl ?? routePath
      });
    } else if (targetKind === 'global') {
      setDraft({
        seoTitle: customizer?.seoTitle || brandName,
        seoDescription: customizer?.seoDescription || settings?.companyDescription || '',
        seoKeywords: customizer?.seoKeywords || '',
        ogTitle: customizer?.seoTitle || brandName,
        ogDescription: customizer?.seoDescription || settings?.companyDescription || '',
        ogImage: customizer?.ogImage || customizer?.heroSlider?.[0]?.imageUrl || '',
        ogType: 'website',
        canonicalUrl: '/'
      });
    }
  }, [targetKind, selectedProperty, selectedPage, customizer]);

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (targetKind === 'properties') {
      return properties
        .filter(p => !q || p.title.toLowerCase().includes(q) || p.city.toLowerCase().includes(q) || p.refNumber.toLowerCase().includes(q))
        .map(p => ({
          id: p.id,
          title: p.title,
          subtitle: `${p.refNumber} · ${p.city}, ${p.country}`,
          hasCustomSeo: Boolean(p.seoTitle || p.ogTitle)
        }));
    }
    if (targetKind === 'pages') {
      return pages
        .filter(pg => !q || pg.title.toLowerCase().includes(q) || pg.slug.toLowerCase().includes(q))
        .map(pg => ({
          id: pg.id,
          title: pg.title,
          subtitle: pg.systemRoute || `/p/${pg.slug}`,
          hasCustomSeo: Boolean(pg.seoTitle || pg.ogTitle)
        }));
    }
    return [{ id: 'global', title: 'Global Homepage & Default Fallback', subtitle: '/', hasCustomSeo: true }];
  }, [targetKind, properties, pages, search]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      if (targetKind === 'properties' && selectedProperty) {
        await api.updateProperty(selectedProperty.id, {
          seoTitle: draft.seoTitle,
          seoDescription: draft.seoDescription,
          seoKeywords: draft.seoKeywords,
          ogTitle: draft.ogTitle,
          ogDescription: draft.ogDescription,
          ogImage: draft.ogImage,
          ogType: draft.ogType,
          canonicalUrl: draft.canonicalUrl
        });
        await onRefresh();
        onNotify('success', `Saved SEO & Open Graph tags for ${selectedProperty.title}.`);
      } else if (targetKind === 'pages' && selectedPage) {
        const res = await api.updatePage(selectedPage.id, {
          seoTitle: draft.seoTitle,
          seoDescription: draft.seoDescription,
          seoKeywords: draft.seoKeywords,
          ogTitle: draft.ogTitle,
          ogDescription: draft.ogDescription,
          ogImage: draft.ogImage,
          ogType: draft.ogType,
          canonicalUrl: draft.canonicalUrl
        });
        setPages(prev => prev.map(p => (p.id === selectedPage.id ? res.page : p)));
        onNotify('success', `Saved SEO & Open Graph tags for page '${selectedPage.title}'.`);
      } else if (targetKind === 'global' && customizer) {
        const nextCustomizer: Partial<CustomizerSettings> = {
          ...customizer,
          seoTitle: draft.seoTitle,
          seoDescription: draft.seoDescription,
          seoKeywords: draft.seoKeywords,
          ogImage: draft.ogImage
        };
        await api.publishCustomizer(nextCustomizer, 'Updated global SEO & Open Graph defaults');
        await refreshCustomizer();
        await onRefresh();
        onNotify('success', 'Saved global site SEO & Open Graph defaults.');
      }
    } catch (err: any) {
      onNotify('error', err.message || 'Failed to save SEO metadata.');
    } finally {
      setSaving(false);
    }
  };

  // Compute Google Search & OG Live Preview values
  const previewTitle = (draft.seoTitle || 'Untitled Page').slice(0, 65) + (draft.seoTitle.length > 65 ? '…' : '');
  const previewDesc =
    (draft.seoDescription || 'Add a concise meta description (120–160 characters) to control your search snippet appearance.').slice(0, 160) +
    (draft.seoDescription.length > 160 ? '…' : '');
  const cleanCanon = (draft.canonicalUrl || '/').startsWith('http')
    ? draft.canonicalUrl
    : `${baseOrigin}${draft.canonicalUrl.startsWith('/') ? '' : '/'}${draft.canonicalUrl}`;
  const breadcrumbSegments = useMemo(() => {
    try {
      const u = new URL(cleanCanon);
      const parts = u.pathname.split('/').filter(Boolean);
      return `${u.host}${parts.length ? ' › ' + parts.join(' › ') : ''}`;
    } catch {
      return `${baseOrigin.replace(/^https?:\/\//, '')} › ${draft.canonicalUrl}`;
    }
  }, [cleanCanon, baseOrigin, draft.canonicalUrl]);

  const titleHealth = getTitleHealth(draft.seoTitle.length);
  const descHealth = getDescHealth(draft.seoDescription.length);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-serif text-2xl font-bold text-stone-900 dark:text-white flex items-center gap-2">
            <Globe className="w-6 h-6 text-amber-600 dark:text-amber-400" />
            <span>SEO Metadata &amp; Open Graph Manager</span>
          </h2>
          <p className="text-xs text-stone-600 dark:text-stone-400 mt-0.5">
            Edit search titles, meta descriptions, canonical URLs, and Open Graph tags for every dynamic page and property listing with live Google SERP preview.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 bg-white dark:bg-stone-950 p-1.5 rounded-xl border border-stone-200 dark:border-stone-800 text-xs">
          {[
            { id: 'properties', label: `Property Listings (${properties.length})`, icon: Building2 },
            { id: 'pages', label: `Dynamic Pages (${pages.length})`, icon: FileText },
            { id: 'global', label: 'Global Defaults', icon: Globe }
          ].map(tab => {
            const Icon = tab.icon;
            const active = targetKind === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setTargetKind(tab.id as TargetKind)}
                className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg font-semibold cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
                  active
                    ? 'bg-amber-600 text-stone-950'
                    : 'text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-white'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Target Selector */}
        <div className="lg:col-span-4 bg-white dark:bg-stone-950 rounded-2xl border border-stone-200 dark:border-stone-800 overflow-hidden">
          {targetKind !== 'global' && (
            <div className="p-3 border-b border-stone-200 dark:border-stone-800">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder={targetKind === 'properties' ? 'Filter listings...' : 'Filter pages...'}
                  className="w-full pl-8 pr-3 py-2 bg-stone-50 dark:bg-stone-900 border border-stone-200 dark:border-stone-700 rounded-lg text-xs text-stone-900 dark:text-white focus:outline-none focus:border-amber-500"
                />
              </div>
            </div>
          )}

          <div className="max-h-[540px] overflow-y-auto divide-y divide-stone-100 dark:divide-stone-800">
            {filteredItems.length === 0 ? (
              <div className="p-6 text-center text-xs text-stone-500">No items match your filter.</div>
            ) : (
              filteredItems.map(item => {
                const isSelected = selectedId === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setSelectedId(item.id)}
                    className={`w-full text-left p-3.5 transition-colors cursor-pointer flex items-start justify-between gap-2 ${
                      isSelected
                        ? 'bg-amber-50 dark:bg-amber-950/35 border-l-2 border-amber-500'
                        : 'hover:bg-stone-50 dark:hover:bg-stone-900/60'
                    }`}
                  >
                    <div className="min-w-0">
                      <p className={`text-xs font-bold truncate ${isSelected ? 'text-amber-900 dark:text-amber-300' : 'text-stone-900 dark:text-white'}`}>
                        {item.title}
                      </p>
                      <p className="text-[11px] font-mono text-stone-500 dark:text-stone-400 truncate mt-0.5">
                        {item.subtitle}
                      </p>
                    </div>
                    {item.hasCustomSeo ? (
                      <span title="SEO metadata saved" className="shrink-0 mt-0.5">
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                      </span>
                    ) : (
                      <span title="Using default fallback metadata" className="shrink-0 mt-0.5">
                        <AlertCircle className="w-3.5 h-3.5 text-stone-400" />
                      </span>
                    )}
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Right Editor & Live Previews */}
        <div className="lg:col-span-8 space-y-6">
          {/* Live Google SERP Preview & Open Graph Social Preview */}
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
            {/* Google Search Result Preview */}
            <div className="bg-white dark:bg-stone-950 rounded-2xl border border-stone-200 dark:border-stone-800 p-5 space-y-3">
              <div className="flex items-center justify-between border-b border-stone-100 dark:border-stone-800 pb-2.5">
                <span className="text-[10px] font-bold uppercase tracking-wider text-stone-500 dark:text-stone-400 flex items-center gap-1.5">
                  <Search className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                  <span>Google Search Result Preview</span>
                </span>
                <span className="text-[10px] font-mono text-stone-400">Desktop SERP</span>
              </div>

              <div className="p-4 rounded-xl bg-white border border-stone-200 text-left space-y-1.5 shadow-inner">
                <div className="flex items-center gap-2">
                  <div className="w-5 h-5 rounded-full bg-stone-900 text-amber-300 text-[10px] font-serif font-bold flex items-center justify-center shrink-0">
                    {brandName.charAt(0).toUpperCase()}
                  </div>
                  <div className="min-w-0">
                    <p className="text-[11px] font-medium text-stone-800 truncate">{brandName}</p>
                    <p className="text-[10px] text-stone-500 truncate">{breadcrumbSegments}</p>
                  </div>
                </div>
                <p className="text-[17px] leading-snug font-medium text-[#1a0dab] hover:underline cursor-default line-clamp-1">
                  {previewTitle}
                </p>
                <p className="text-xs leading-relaxed text-[#4d5156] line-clamp-2">
                  {previewDesc}
                </p>
              </div>
            </div>

            {/* Open Graph Social Share Card Preview */}
            <div className="bg-white dark:bg-stone-950 rounded-2xl border border-stone-200 dark:border-stone-800 p-5 space-y-3">
              <div className="flex items-center justify-between border-b border-stone-100 dark:border-stone-800 pb-2.5">
                <span className="text-[10px] font-bold uppercase tracking-wider text-stone-500 dark:text-stone-400 flex items-center gap-1.5">
                  <Share2 className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                  <span>Open Graph Social Card</span>
                </span>
                <span className="text-[10px] font-mono text-stone-400">{draft.ogType || 'website'}</span>
              </div>

              <div className="rounded-xl overflow-hidden border border-stone-200 dark:border-stone-800 bg-stone-50 dark:bg-stone-900">
                <div className="h-32 bg-stone-200 dark:bg-stone-800 flex items-center justify-center overflow-hidden">
                  {draft.ogImage ? (
                    <img
                      src={draft.ogImage}
                      alt={draft.ogTitle || 'Open Graph preview'}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="flex flex-col items-center gap-1 text-stone-400 text-[11px]">
                      <ImageIcon className="w-5 h-5" />
                      <span>No og:image set</span>
                    </div>
                  )}
                </div>
                <div className="p-3 space-y-1">
                  <p className="text-[10px] uppercase tracking-wider text-stone-500 dark:text-stone-400 truncate">
                    {baseOrigin.replace(/^https?:\/\//, '')}
                  </p>
                  <p className="text-xs font-bold text-stone-900 dark:text-white line-clamp-1">
                    {draft.ogTitle || previewTitle}
                  </p>
                  <p className="text-[11px] text-stone-600 dark:text-stone-400 line-clamp-2">
                    {draft.ogDescription || previewDesc}
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Metadata Edit Form */}
          <form onSubmit={handleSave} className="bg-white dark:bg-stone-950 rounded-2xl border border-stone-200 dark:border-stone-800 p-6 space-y-5 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-100 dark:border-stone-800 pb-3">
              <div>
                <h3 className="font-serif text-lg font-bold text-stone-900 dark:text-white">
                  Search &amp; Social Tag Configuration
                </h3>
                <p className="text-[11px] text-stone-500 dark:text-stone-400 font-mono">
                  Target: {draft.canonicalUrl || '/'}
                </p>
              </div>
              {draft.canonicalUrl && (
                <a
                  href={draft.canonicalUrl.startsWith('http') ? draft.canonicalUrl : draft.canonicalUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-700 dark:text-amber-400 hover:underline"
                >
                  <span>Open Route</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              )}
            </div>

            <div className="space-y-4">
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="font-semibold text-stone-700 dark:text-stone-300">Meta Title (&lt;title&gt;)</label>
                  <span className={`font-mono text-[11px] tabular-nums font-semibold ${titleHealth.cls}`}>
                    {titleHealth.label}
                  </span>
                </div>
                <input
                  type="text"
                  value={draft.seoTitle}
                  onChange={(e) => setDraft(prev => ({ ...prev, seoTitle: e.target.value }))}
                  placeholder="Recommended: 30–60 characters"
                  className="w-full px-3 py-2.5 bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg text-stone-900 dark:text-white focus:outline-none focus:border-amber-500"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="font-semibold text-stone-700 dark:text-stone-300">Meta Description</label>
                  <span className={`font-mono text-[11px] tabular-nums font-semibold ${descHealth.cls}`}>
                    {descHealth.label}
                  </span>
                </div>
                <textarea
                  rows={3}
                  value={draft.seoDescription}
                  onChange={(e) => setDraft(prev => ({ ...prev, seoDescription: e.target.value }))}
                  placeholder="Recommended: 120–160 characters summarizing location, architecture, and key value..."
                  className="w-full px-3 py-2.5 bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg text-stone-900 dark:text-white focus:outline-none focus:border-amber-500 resize-none"
                />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block font-semibold text-stone-700 dark:text-stone-300 mb-1">Meta Keywords</label>
                  <input
                    type="text"
                    value={draft.seoKeywords}
                    onChange={(e) => setDraft(prev => ({ ...prev, seoKeywords: e.target.value }))}
                    placeholder="luxury villa, waterfront estate, private treaty..."
                    className="w-full px-3 py-2.5 bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg text-stone-900 dark:text-white focus:outline-none focus:border-amber-500"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-stone-700 dark:text-stone-300 mb-1">Canonical URL</label>
                  <input
                    type="text"
                    value={draft.canonicalUrl}
                    onChange={(e) => setDraft(prev => ({ ...prev, canonicalUrl: e.target.value }))}
                    placeholder="/properties/azure-horizon-villa or https://..."
                    className="w-full px-3 py-2.5 bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg text-stone-900 dark:text-white font-mono focus:outline-none focus:border-amber-500"
                  />
                </div>
              </div>

              <div className="pt-3 border-t border-stone-200 dark:border-stone-800 space-y-4">
                <h4 className="font-bold uppercase tracking-wider text-[11px] text-amber-700 dark:text-amber-400">
                  Open Graph &amp; Social Share Tags
                </h4>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block font-semibold text-stone-700 dark:text-stone-300 mb-1">og:title</label>
                    <input
                      type="text"
                      value={draft.ogTitle}
                      onChange={(e) => setDraft(prev => ({ ...prev, ogTitle: e.target.value }))}
                      className="w-full px-3 py-2.5 bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg text-stone-900 dark:text-white focus:outline-none focus:border-amber-500"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-stone-700 dark:text-stone-300 mb-1">og:type</label>
                    <select
                      value={draft.ogType}
                      onChange={(e) => setDraft(prev => ({ ...prev, ogType: e.target.value }))}
                      className="w-full px-3 py-2.5 bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg text-stone-900 dark:text-white focus:outline-none focus:border-amber-500 cursor-pointer"
                    >
                      <option value="website">website</option>
                      <option value="article">article</option>
                      <option value="real_estate.listing">real_estate.listing</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block font-semibold text-stone-700 dark:text-stone-300 mb-1">og:description</label>
                  <textarea
                    rows={2}
                    value={draft.ogDescription}
                    onChange={(e) => setDraft(prev => ({ ...prev, ogDescription: e.target.value }))}
                    className="w-full px-3 py-2.5 bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg text-stone-900 dark:text-white focus:outline-none focus:border-amber-500 resize-none"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-stone-700 dark:text-stone-300 mb-1">og:image URL</label>
                  <input
                    type="text"
                    value={draft.ogImage}
                    onChange={(e) => setDraft(prev => ({ ...prev, ogImage: e.target.value }))}
                    placeholder="https://... or /uploads/properties/..."
                    className="w-full px-3 py-2.5 bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg text-stone-900 dark:text-white font-mono focus:outline-none focus:border-amber-500"
                  />
                </div>
              </div>
            </div>

            <div className="flex justify-end pt-2">
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-2 bg-amber-600 hover:bg-amber-500 text-stone-950 font-bold px-6 py-2.5 rounded-xl text-xs uppercase tracking-wider cursor-pointer shadow-md disabled:opacity-50"
              >
                <Save className="w-3.5 h-3.5" />
                <span>{saving ? 'Saving Metadata...' : 'Save SEO & Open Graph Tags'}</span>
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
};
