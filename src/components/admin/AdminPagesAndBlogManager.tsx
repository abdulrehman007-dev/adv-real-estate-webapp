import React, { useState, useEffect } from 'react';
import {
  FileText,
  Plus,
  Edit,
  Copy,
  Trash2,
  Eye,
  ArrowUp,
  ArrowDown,
  GripVertical,
  Globe,
  BookOpen,
  X,
  CheckCircle
} from 'lucide-react';
import { api } from '../../lib/api.ts';
import type { DynamicPage, PageSectionBlock, PageSectionType, BlogPost, DynamicPageCustomConfig } from '../../types/index.ts';

interface AdminPagesAndBlogManagerProps {
  onNavigate: (path: string) => void;
  onNotify: (type: 'success' | 'error', message: string) => void;
}

const SECTION_TYPES: Array<{ id: PageSectionType; label: string }> = [
  { id: 'hero', label: 'Hero Banner' },
  { id: 'rich_text', label: 'Rich Editorial Text' },
  { id: 'property_grid', label: 'Live Property Grid' },
  { id: 'feature_cards', label: 'Feature / Service Cards' },
  { id: 'stats_band', label: 'Statistics Band' },
  { id: 'media_gallery', label: 'Media Gallery' },
  { id: 'video_showcase', label: 'Video Showcase' },
  { id: 'cta_banner', label: 'Call-To-Action Banner' },
  { id: 'faq_accordion', label: 'FAQ Accordion' },
  { id: 'contact_block', label: 'Contact & Inquiry Block' },
  { id: 'testimonials', label: 'Client Testimonials' }
];

export const AdminPagesAndBlogManager: React.FC<AdminPagesAndBlogManagerProps> = ({
  onNavigate,
  onNotify
}) => {
  const [subTab, setSubTab] = useState<'pages' | 'blog'>('pages');
  const [pages, setPages] = useState<DynamicPage[]>([]);
  const [posts, setPosts] = useState<BlogPost[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  // Page Builder Modal
  const [showPageModal, setShowPageModal] = useState(false);
  const [editingPage, setEditingPage] = useState<DynamicPage | null>(null);
  const [pageForm, setPageForm] = useState<{
    title: string;
    slug: string;
    status: 'published' | 'draft' | 'unpublished';
    visibility: 'public' | 'authenticated' | 'hidden';
    showInNav: boolean;
    navOrder: number;
    showHeader: boolean;
    showFooter: boolean;
    layout: 'standard' | 'full_width' | 'sidebar' | 'landing';
    seoTitle: string;
    seoDescription: string;
    seoKeywords: string;
    featuredImage: string;
    customConfig: DynamicPageCustomConfig;
    sections: PageSectionBlock[];
  }>({
    title: '',
    slug: '',
    status: 'draft',
    visibility: 'public',
    showInNav: false,
    navOrder: 10,
    showHeader: true,
    showFooter: true,
    layout: 'standard',
    seoTitle: '',
    seoDescription: '',
    seoKeywords: '',
    featuredImage: '',
    customConfig: {
      bannerEyebrow: '',
      bannerTitle: '',
      bannerSubtitle: '',
      accentNote: '',
      showHero: false,
      showDefaultContent: true
    },
    sections: []
  });

  const [dragSecIdx, setDragSecIdx] = useState<number | null>(null);

  // Blog Modal
  const [showPostModal, setShowPostModal] = useState(false);
  const [editingPost, setEditingPost] = useState<BlogPost | null>(null);
  const [postForm, setPostForm] = useState({
    title: '',
    slug: '',
    category: 'Market Intelligence',
    tagsText: '',
    coverImage: '',
    excerpt: '',
    content: '',
    status: 'published' as 'published' | 'draft'
  });

  const loadData = async () => {
    setLoading(true);
    try {
      const [pRes, bRes] = await Promise.all([api.getAdminPages(), api.getAdminBlogPosts()]);
      setPages(pRes.pages || []);
      setPosts(bRes.posts || []);
    } catch (err: any) {
      onNotify('error', err.message || 'Failed to load CMS pages');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const openCreatePage = () => {
    setEditingPage(null);
    setPageForm({
      title: '',
      slug: '',
      status: 'draft',
      visibility: 'public',
      showInNav: false,
      navOrder: pages.length + 1,
      showHeader: true,
      showFooter: true,
      layout: 'standard',
      seoTitle: '',
      seoDescription: '',
      seoKeywords: '',
      featuredImage: '',
      customConfig: {
        bannerEyebrow: '',
        bannerTitle: '',
        bannerSubtitle: '',
        accentNote: '',
        showHero: false,
        showDefaultContent: true
      },
      sections: [
        {
          id: `sec-${Date.now()}`,
          type: 'hero',
          title: 'New Custom Page',
          subtitle: 'Bespoke luxury real estate advisory and global portfolio insights.',
          order: 0,
          settings: { visible: true, padding: 'lg', alignment: 'center' }
        }
      ]
    });
    setShowPageModal(true);
  };

  const openEditPage = (p: DynamicPage) => {
    setEditingPage(p);
    setPageForm({
      title: p.title,
      slug: p.slug,
      status: p.status,
      visibility: p.visibility,
      showInNav: p.showInNav,
      navOrder: p.navOrder,
      showHeader: p.showHeader,
      showFooter: p.showFooter,
      layout: p.layout,
      seoTitle: p.seoTitle || '',
      seoDescription: p.seoDescription || '',
      seoKeywords: p.seoKeywords || '',
      featuredImage: p.featuredImage || '',
      customConfig: {
        bannerEyebrow: p.customConfig?.bannerEyebrow || '',
        bannerTitle: p.customConfig?.bannerTitle || '',
        bannerSubtitle: p.customConfig?.bannerSubtitle || '',
        accentNote: p.customConfig?.accentNote || '',
        showHero: p.customConfig?.showHero ?? false,
        showDefaultContent: p.customConfig?.showDefaultContent ?? true
      },
      sections: JSON.parse(JSON.stringify(p.sections || []))
    });
    setShowPageModal(true);
  };

  const handleSavePage = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const normalizedSections = pageForm.sections.map((s, idx) => ({ ...s, order: idx }));
      const payload = { ...pageForm, sections: normalizedSections };
      if (editingPage) {
        await api.updatePage(editingPage.id, payload);
        onNotify('success', `Page '${pageForm.title}' saved.`);
      } else {
        await api.createPage(payload);
        onNotify('success', `Page '${pageForm.title}' created.`);
      }
      setShowPageModal(false);
      await loadData();
    } catch (err: any) {
      onNotify('error', err.message || 'Page save failed');
    } finally {
      setSaving(false);
    }
  };

  const handleReorderPage = async (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= pages.length) return;
    const copy = [...pages];
    const [moved] = copy.splice(idx, 1);
    copy.splice(target, 0, moved);
    setPages(copy);
    try {
      await api.reorderPages(copy.map(p => p.id));
    } catch (err: any) {
      onNotify('error', err.message || 'Reorder failed');
    }
  };

  const addPageSection = (type: PageSectionType) => {
    const newSec: PageSectionBlock = {
      id: `sec-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      type,
      title:
        type === 'testimonials'
          ? 'Trusted by Global Buyers & Principals'
          : `New ${SECTION_TYPES.find(t => t.id === type)?.label || type}`,
      subtitle:
        type === 'testimonials'
          ? 'Client Advisory Accolades'
          : 'Add a subtitle or section lead',
      content:
        type === 'testimonials'
          ? 'Verified client experiences managed dynamically from the Testimonials Manager.'
          : 'Edit this section content in the Page Builder.',
      buttonText: type === 'cta_banner' || type === 'hero' ? 'Explore Properties' : undefined,
      buttonLink: type === 'cta_banner' || type === 'hero' ? '/properties' : undefined,
      items:
        type === 'feature_cards' || type === 'stats_band' || type === 'faq_accordion'
          ? [
              { id: `item-${Date.now()}-1`, title: 'Item Title', description: 'Detailed description text', value: '98%' },
              { id: `item-${Date.now()}-2`, title: 'Second Item', description: 'Additional highlight detail', value: '$4.2B' }
            ]
          : undefined,
      galleryImages: type === 'media_gallery' ? ['https://images.unsplash.com/photo-1600596542815-ffad4c1539a9?auto=format&fit=crop&w=1000&q=80'] : undefined,
      settings: { visible: true, padding: 'md', alignment: type === 'testimonials' ? 'center' : 'left' },
      order: pageForm.sections.length
    };
    setPageForm(prev => ({ ...prev, sections: [...prev.sections, newSec] }));
  };

  const movePageSection = (from: number, to: number) => {
    if (to < 0 || to >= pageForm.sections.length) return;
    const copy = [...pageForm.sections];
    const [item] = copy.splice(from, 1);
    copy.splice(to, 0, item);
    setPageForm(prev => ({ ...prev, sections: copy.map((s, i) => ({ ...s, order: i })) }));
  };

  const openCreatePost = () => {
    setEditingPost(null);
    setPostForm({
      title: '',
      slug: '',
      category: 'Market Intelligence',
      tagsText: '',
      coverImage: '',
      excerpt: '',
      content: '',
      status: 'published'
    });
    setShowPostModal(true);
  };

  const openEditPost = (post: BlogPost) => {
    setEditingPost(post);
    setPostForm({
      title: post.title,
      slug: post.slug,
      category: post.category,
      tagsText: (post.tags || []).join(', '),
      coverImage: post.coverImage || '',
      excerpt: post.excerpt,
      content: post.content,
      status: post.status
    });
    setShowPostModal(true);
  };

  const handleSavePost = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        title: postForm.title,
        slug: postForm.slug || undefined,
        category: postForm.category,
        tags: postForm.tagsText.split(',').map(s => s.trim()).filter(Boolean),
        coverImage: postForm.coverImage || undefined,
        excerpt: postForm.excerpt,
        content: postForm.content,
        status: postForm.status
      };
      if (editingPost) {
        await api.updateBlogPost(editingPost.id, payload);
        onNotify('success', 'Blog post updated.');
      } else {
        await api.createBlogPost(payload);
        onNotify('success', 'Blog article published.');
      }
      setShowPostModal(false);
      await loadData();
    } catch (err: any) {
      onNotify('error', err.message || 'Blog save failed');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-serif text-2xl font-bold text-stone-900 dark:text-white">Dynamic Page Management & Blog CMS</h2>
          <p className="text-xs text-stone-600 dark:text-stone-400">
            Customize all website &amp; system pages (banners, headers, footers, SEO, section blocks), or publish editorial blog insights.
          </p>
        </div>

        <button
          onClick={subTab === 'pages' ? openCreatePage : openCreatePost}
          className="inline-flex items-center gap-1.5 bg-amber-600 hover:bg-amber-500 text-stone-950 font-bold px-4 py-2 rounded-lg text-xs uppercase tracking-wider cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>{subTab === 'pages' ? 'Create New Page' : 'Write New Article'}</span>
        </button>
      </div>

      {/* Sub-Tabs */}
      <div className="flex gap-2 bg-white dark:bg-stone-950 p-2 rounded-xl border border-stone-200 dark:border-stone-800 text-xs shadow-sm">
        <button
          onClick={() => setSubTab('pages')}
          className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-lg font-semibold cursor-pointer ${
            subTab === 'pages' ? 'bg-amber-600 text-stone-950' : 'text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-white'
          }`}
        >
          <Globe className="w-3.5 h-3.5" />
          <span>Dynamic Pages ({pages.length})</span>
        </button>
        <button
          onClick={() => setSubTab('blog')}
          className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-lg font-semibold cursor-pointer ${
            subTab === 'blog' ? 'bg-amber-600 text-stone-950' : 'text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-white'
          }`}
        >
          <BookOpen className="w-3.5 h-3.5" />
          <span>Blog Articles ({posts.length})</span>
        </button>
      </div>

      {/* PAGES TABLE */}
      {subTab === 'pages' && (
        <div className="bg-white dark:bg-stone-950 rounded-2xl border border-stone-200 dark:border-stone-800 overflow-x-auto text-xs shadow-sm">
          <table className="w-full text-left border-collapse min-w-[820px]">
            <thead className="bg-stone-100 dark:bg-stone-900 text-stone-600 dark:text-stone-400 uppercase text-[10px] tracking-wider border-b border-stone-200 dark:border-stone-800">
              <tr>
                <th className="p-3.5">Order</th>
                <th className="p-3.5">Page Title &amp; Slug</th>
                <th className="p-3.5">Layout &amp; Placement</th>
                <th className="p-3.5">Sections</th>
                <th className="p-3.5">Status</th>
                <th className="p-3.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-200 dark:divide-stone-800">
              {pages.map((p, idx) => (
                <tr key={p.id} className="hover:bg-stone-50 dark:hover:bg-stone-900/60">
                  <td className="p-3.5">
                    <div className="flex items-center gap-1">
                      <button onClick={() => handleReorderPage(idx, -1)} className="p-1 bg-stone-100 dark:bg-stone-900 text-stone-600 dark:text-stone-300 rounded hover:text-amber-600 dark:hover:text-amber-400 cursor-pointer"><ArrowUp className="w-3 h-3" /></button>
                      <button onClick={() => handleReorderPage(idx, 1)} className="p-1 bg-stone-100 dark:bg-stone-900 text-stone-600 dark:text-stone-300 rounded hover:text-amber-600 dark:hover:text-amber-400 cursor-pointer"><ArrowDown className="w-3 h-3" /></button>
                    </div>
                  </td>
                  <td className="p-3.5">
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-stone-900 dark:text-white">{p.title}</span>
                      {p.isSystemPage && (
                        <span className="px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 text-[9px] font-bold uppercase">
                          System
                        </span>
                      )}
                    </div>
                    <span className="text-[10px] font-mono text-amber-700 dark:text-amber-400">
                      {p.systemRoute || `/p/${p.slug}`}
                    </span>
                  </td>
                  <td className="p-3.5 text-stone-700 dark:text-stone-300">
                    <span className="capitalize block">{p.layout.replace('_', ' ')} • {p.visibility}</span>
                    <span className="text-[10px] text-stone-500">
                      {p.showInNav ? 'In Navbar' : 'Hidden from Nav'} • {p.showHeader ? 'Header' : 'No Header'} • {p.showFooter ? 'Footer' : 'No Footer'}
                    </span>
                  </td>
                  <td className="p-3.5 text-stone-600 dark:text-stone-400">{p.sections?.length || 0} blocks</td>
                  <td className="p-3.5">
                    <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                      p.status === 'published' ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-400' :
                      p.status === 'draft' ? 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300' : 'bg-stone-200 text-stone-700 dark:bg-stone-800 dark:text-stone-400'
                    }`}>
                      {p.status}
                    </span>
                  </td>
                  <td className="p-3.5 text-right">
                    <div className="flex items-center justify-end gap-1.5">
                      <button
                        onClick={async () => {
                          const nextStatus = p.status === 'published' ? 'unpublished' : 'published';
                          await api.updatePage(p.id, { status: nextStatus });
                          onNotify('success', `Page '${p.title}' is now ${nextStatus}.`);
                          await loadData();
                        }}
                        className="px-2 py-1 bg-stone-100 hover:bg-stone-200 dark:hover:bg-stone-800 dark:hover:bg-stone-700 text-stone-800 dark:text-stone-200 rounded text-[10px] cursor-pointer"
                      >
                        {p.status === 'published' ? 'Unpublish' : 'Publish'}
                      </button>
                      <button onClick={() => openEditPage(p)} className="p-1.5 hover:bg-stone-100 dark:hover:bg-stone-800 rounded text-amber-600 dark:text-amber-400 cursor-pointer" title="Edit in Page Builder">
                        <Edit className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={async () => {
                          await api.duplicatePage(p.id);
                          onNotify('success', `Duplicated '${p.title}'.`);
                          await loadData();
                        }}
                        className="p-1.5 hover:bg-stone-100 dark:hover:bg-stone-800 rounded text-stone-500 hover:text-stone-900 dark:text-stone-400 dark:hover:text-white cursor-pointer"
                        title="Duplicate Page"
                      >
                        <Copy className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => onNavigate(p.systemRoute || `/p/${p.slug}`)}
                        className="p-1.5 hover:bg-stone-100 dark:hover:bg-stone-800 rounded text-stone-500 hover:text-stone-900 dark:text-stone-400 dark:hover:text-white cursor-pointer"
                        title="Preview Live Page"
                      >
                        <Eye className="w-3.5 h-3.5" />
                      </button>
                      {!p.isDefault && (
                        <button
                          onClick={async () => {
                            await api.deletePage(p.id);
                            onNotify('success', `Deleted '${p.title}'.`);
                            await loadData();
                          }}
                          className="p-1.5 hover:bg-red-50 dark:hover:bg-red-950 rounded text-red-600 dark:text-red-400 cursor-pointer"
                          title="Delete Page"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* BLOG POSTS TABLE */}
      {subTab === 'blog' && (
        <div className="bg-white dark:bg-stone-950 rounded-2xl border border-stone-200 dark:border-stone-800 overflow-x-auto text-xs shadow-sm">
          <table className="w-full text-left border-collapse min-w-[740px]">
            <thead className="bg-stone-100 dark:bg-stone-900 text-stone-600 dark:text-stone-400 uppercase text-[10px] tracking-wider border-b border-stone-200 dark:border-stone-800">
              <tr>
                <th className="p-3.5">Article Title</th>
                <th className="p-3.5">Category</th>
                <th className="p-3.5">Author</th>
                <th className="p-3.5">Status</th>
                <th className="p-3.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-200 dark:divide-stone-800">
              {posts.map(post => (
                <tr key={post.id} className="hover:bg-stone-50 dark:hover:bg-stone-900/60">
                  <td className="p-3.5">
                    <span className="font-bold text-stone-900 dark:text-white block">{post.title}</span>
                    <span className="text-[10px] font-mono text-stone-500 dark:text-stone-400">/blog/{post.slug}</span>
                  </td>
                  <td className="p-3.5 text-amber-700 dark:text-amber-400">{post.category}</td>
                  <td className="p-3.5 text-stone-700 dark:text-stone-300">{post.authorName}</td>
                  <td className="p-3.5">
                    <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${post.status === 'published' ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-400' : 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'}`}>
                      {post.status}
                    </span>
                  </td>
                  <td className="p-3.5 text-right">
                    <div className="flex items-center justify-end gap-1.5">
                      <button onClick={() => openEditPost(post)} className="p-1.5 hover:bg-stone-100 dark:hover:bg-stone-800 rounded text-amber-600 dark:text-amber-400 cursor-pointer"><Edit className="w-3.5 h-3.5" /></button>
                      <button onClick={() => onNavigate(`/blog/${post.slug}`)} className="p-1.5 hover:bg-stone-100 dark:hover:bg-stone-800 rounded text-stone-600 dark:text-stone-300 cursor-pointer"><Eye className="w-3.5 h-3.5" /></button>
                      <button
                        onClick={async () => {
                          await api.deleteBlogPost(post.id);
                          onNotify('success', 'Article deleted.');
                          await loadData();
                        }}
                        className="p-1.5 hover:bg-red-50 dark:hover:bg-red-950 rounded text-red-600 dark:text-red-400 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* PAGE BUILDER MODAL */}
      {showPageModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 dark:bg-black/85 backdrop-blur-sm p-4 overflow-y-auto">
          <div className="bg-white dark:bg-stone-950 border border-stone-200 dark:border-stone-800 text-stone-900 dark:text-white rounded-2xl w-full max-w-5xl my-8 overflow-hidden shadow-2xl">
            <div className="flex items-center justify-between px-6 py-4 border-b border-stone-200 dark:border-stone-800 bg-stone-50 dark:bg-stone-900">
              <h3 className="font-serif text-lg font-bold text-amber-700 dark:text-amber-400">
                {editingPage ? `Page Builder: ${editingPage.title}` : 'Create Dynamic Page & Sections'}
              </h3>
              <button onClick={() => setShowPageModal(false)} className="text-stone-500 hover:text-stone-900 dark:text-stone-400 dark:hover:text-white cursor-pointer"><X className="w-5 h-5" /></button>
            </div>

            <form onSubmit={handleSavePage} className="p-6 space-y-6 max-h-[82vh] overflow-y-auto text-xs">
              {/* Page Settings & SEO */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div>
                  <label className="block text-stone-600 dark:text-stone-400 mb-1">Page Title *</label>
                  <input required value={pageForm.title} onChange={(e) => setPageForm({ ...pageForm, title: e.target.value })} className="w-full bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg p-2.5 text-stone-900 dark:text-white" />
                </div>
                <div>
                  <label className="block text-stone-600 dark:text-stone-400 mb-1">URL Slug</label>
                  <input value={pageForm.slug} onChange={(e) => setPageForm({ ...pageForm, slug: e.target.value })} placeholder="auto-from-title" className="w-full bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg p-2.5 text-stone-900 dark:text-white font-mono" />
                </div>
                <div>
                  <label className="block text-stone-600 dark:text-stone-400 mb-1">Status</label>
                  <select value={pageForm.status} onChange={(e) => setPageForm({ ...pageForm, status: e.target.value as any })} className="w-full bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg p-2.5 text-stone-900 dark:text-white">
                    <option value="published">Published</option>
                    <option value="draft">Draft</option>
                    <option value="unpublished">Unpublished</option>
                  </select>
                </div>
                <div>
                  <label className="block text-stone-600 dark:text-stone-400 mb-1">Visibility</label>
                  <select value={pageForm.visibility} onChange={(e) => setPageForm({ ...pageForm, visibility: e.target.value as any })} className="w-full bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg p-2.5 text-stone-900 dark:text-white">
                    <option value="public">Public</option>
                    <option value="authenticated">Authenticated Users Only</option>
                    <option value="hidden">Hidden</option>
                  </select>
                </div>
                <div>
                  <label className="block text-stone-600 dark:text-stone-400 mb-1">Page Layout</label>
                  <select value={pageForm.layout} onChange={(e) => setPageForm({ ...pageForm, layout: e.target.value as any })} className="w-full bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg p-2.5 text-stone-900 dark:text-white">
                    <option value="standard">Standard Editorial</option>
                    <option value="full_width">Full Width</option>
                    <option value="landing">Landing Showcase</option>
                    <option value="sidebar">With Sidebar</option>
                  </select>
                </div>
                <div className="flex items-center gap-4 pt-5 text-stone-700 dark:text-stone-300">
                  <label className="flex items-center gap-1.5 cursor-pointer"><input type="checkbox" checked={pageForm.showInNav} onChange={(e) => setPageForm({ ...pageForm, showInNav: e.target.checked })} /> Show in Nav</label>
                  <label className="flex items-center gap-1.5 cursor-pointer"><input type="checkbox" checked={pageForm.showHeader} onChange={(e) => setPageForm({ ...pageForm, showHeader: e.target.checked })} /> Header</label>
                  <label className="flex items-center gap-1.5 cursor-pointer"><input type="checkbox" checked={pageForm.showFooter} onChange={(e) => setPageForm({ ...pageForm, showFooter: e.target.checked })} /> Footer</label>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3 border-t border-stone-200 dark:border-stone-800 pt-4">
                <input value={pageForm.seoTitle} onChange={(e) => setPageForm({ ...pageForm, seoTitle: e.target.value })} placeholder="SEO Meta Title" className="bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg p-2 text-stone-900 dark:text-white" />
                <input value={pageForm.seoDescription} onChange={(e) => setPageForm({ ...pageForm, seoDescription: e.target.value })} placeholder="SEO Meta Description" className="bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg p-2 text-stone-900 dark:text-white" />
                <input value={pageForm.featuredImage} onChange={(e) => setPageForm({ ...pageForm, featuredImage: e.target.value })} placeholder="Featured Cover Image URL" className="bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg p-2 text-stone-900 dark:text-white" />
              </div>

              {/* Page Banner & System Page Overrides */}
              <div className="border-t border-stone-200 dark:border-stone-800 pt-4 space-y-3 bg-stone-50/70 dark:bg-stone-900/50 p-4 rounded-xl border">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h4 className="font-serif text-sm font-bold text-amber-700 dark:text-amber-300">
                      Page Banner &amp; System Page Overrides
                    </h4>
                    <p className="text-[11px] text-stone-600 dark:text-stone-400">
                      Customize the top banner, eyebrow badge, heading, subtitle, or hide built-in modules for routes like /properties, /map, /services, /agents, /blog, /contact, and /submit-property.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-4 text-stone-700 dark:text-stone-300">
                    <label className="flex items-center gap-1.5 cursor-pointer font-semibold">
                      <input
                        type="checkbox"
                        checked={!!pageForm.customConfig.showHero}
                        onChange={(e) =>
                          setPageForm(prev => ({
                            ...prev,
                            customConfig: { ...prev.customConfig, showHero: e.target.checked }
                          }))
                        }
                        className="accent-amber-500"
                      />
                      <span>Show Custom Top Banner</span>
                    </label>
                    <label className="flex items-center gap-1.5 cursor-pointer font-semibold">
                      <input
                        type="checkbox"
                        checked={pageForm.customConfig.showDefaultContent !== false}
                        onChange={(e) =>
                          setPageForm(prev => ({
                            ...prev,
                            customConfig: { ...prev.customConfig, showDefaultContent: e.target.checked }
                          }))
                        }
                        className="accent-amber-500"
                      />
                      <span>Show Built-in Page Content</span>
                    </label>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <input
                    value={pageForm.customConfig.bannerEyebrow || ''}
                    onChange={(e) =>
                      setPageForm(prev => ({
                        ...prev,
                        customConfig: { ...prev.customConfig, bannerEyebrow: e.target.value }
                      }))
                    }
                    placeholder="Banner Eyebrow (e.g. Global Portfolio)"
                    className="bg-white dark:bg-stone-950 border border-stone-300 dark:border-stone-700 rounded-lg p-2 text-stone-900 dark:text-white"
                  />
                  <input
                    value={pageForm.customConfig.bannerTitle || ''}
                    onChange={(e) =>
                      setPageForm(prev => ({
                        ...prev,
                        customConfig: { ...prev.customConfig, bannerTitle: e.target.value }
                      }))
                    }
                    placeholder="Custom Banner Headline Override"
                    className="bg-white dark:bg-stone-950 border border-stone-300 dark:border-stone-700 rounded-lg p-2 text-stone-900 dark:text-white"
                  />
                  <input
                    value={pageForm.customConfig.bannerSubtitle || ''}
                    onChange={(e) =>
                      setPageForm(prev => ({
                        ...prev,
                        customConfig: { ...prev.customConfig, bannerSubtitle: e.target.value }
                      }))
                    }
                    placeholder="Custom Banner Subtitle / Intro Copy"
                    className="bg-white dark:bg-stone-950 border border-stone-300 dark:border-stone-700 rounded-lg p-2 text-stone-900 dark:text-white"
                  />
                  <input
                    value={pageForm.customConfig.accentNote || ''}
                    onChange={(e) =>
                      setPageForm(prev => ({
                        ...prev,
                        customConfig: { ...prev.customConfig, accentNote: e.target.value }
                      }))
                    }
                    placeholder="Optional Highlight / Advisory Notice"
                    className="bg-white dark:bg-stone-950 border border-stone-300 dark:border-stone-700 rounded-lg p-2 text-stone-900 dark:text-white"
                  />
                </div>
              </div>

              {/* Section-Based Drag & Drop Page Builder */}
              <div className="border-t border-stone-200 dark:border-stone-800 pt-4 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h4 className="font-serif text-sm font-bold text-amber-700 dark:text-amber-300">Drag-and-Drop Page Sections ({pageForm.sections.length})</h4>
                  <div className="flex flex-wrap gap-1.5">
                    {SECTION_TYPES.map(st => (
                      <button
                        key={st.id}
                        type="button"
                        onClick={() => addPageSection(st.id)}
                        className="px-2.5 py-1 bg-stone-100 hover:bg-stone-200 dark:bg-stone-800 dark:hover:bg-stone-700 text-amber-700 dark:text-amber-300 rounded text-[11px] font-semibold cursor-pointer"
                      >
                        + {st.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-3">
                  {pageForm.sections.map((sec, idx) => (
                    <div
                      key={sec.id}
                      draggable
                      onDragStart={() => setDragSecIdx(idx)}
                      onDragOver={(e) => e.preventDefault()}
                      onDrop={() => {
                        if (dragSecIdx !== null && dragSecIdx !== idx) movePageSection(dragSecIdx, idx);
                        setDragSecIdx(null);
                      }}
                      className="p-4 bg-stone-50 dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-xl space-y-3"
                    >
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <GripVertical className="w-4 h-4 text-stone-500 cursor-grab" />
                          <span className="font-bold text-amber-700 dark:text-amber-400 uppercase text-[10px]">{sec.type}</span>
                          <span className="text-stone-900 dark:text-white font-semibold">{sec.title}</span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <button type="button" onClick={() => movePageSection(idx, idx - 1)} className="p-1 bg-white dark:bg-stone-950 border border-stone-200 dark:border-stone-800 rounded cursor-pointer"><ArrowUp className="w-3 h-3" /></button>
                          <button type="button" onClick={() => movePageSection(idx, idx + 1)} className="p-1 bg-white dark:bg-stone-950 border border-stone-200 dark:border-stone-800 rounded cursor-pointer"><ArrowDown className="w-3 h-3" /></button>
                          <button
                            type="button"
                            onClick={() => {
                              const copy: PageSectionBlock = { ...JSON.parse(JSON.stringify(sec)), id: `sec-${Date.now()}` };
                              setPageForm(prev => ({ ...prev, sections: [...prev.sections, copy] }));
                            }}
                            className="p-1 bg-white dark:bg-stone-950 border border-stone-200 dark:border-stone-800 rounded text-stone-600 dark:text-stone-300 cursor-pointer"
                          >
                            <Copy className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setPageForm(prev => ({ ...prev, sections: prev.sections.filter(s => s.id !== sec.id) }))}
                            className="p-1 bg-white dark:bg-stone-950 border border-stone-200 dark:border-stone-800 rounded text-red-600 dark:text-red-400 cursor-pointer"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                        <input
                          value={sec.title}
                          onChange={(e) =>
                            setPageForm(prev => ({
                              ...prev,
                              sections: prev.sections.map(s => (s.id === sec.id ? { ...s, title: e.target.value } : s))
                            }))
                          }
                          placeholder="Section Heading"
                          className="bg-white dark:bg-stone-950 border border-stone-300 dark:border-stone-700 rounded p-2 text-stone-900 dark:text-white"
                        />
                        <input
                          value={sec.subtitle || ''}
                          onChange={(e) =>
                            setPageForm(prev => ({
                              ...prev,
                              sections: prev.sections.map(s => (s.id === sec.id ? { ...s, subtitle: e.target.value } : s))
                            }))
                          }
                          placeholder="Subtitle"
                          className="bg-white dark:bg-stone-950 border border-stone-300 dark:border-stone-700 rounded p-2 text-stone-900 dark:text-white"
                        />
                        <input
                          value={sec.buttonText || ''}
                          onChange={(e) =>
                            setPageForm(prev => ({
                              ...prev,
                              sections: prev.sections.map(s => (s.id === sec.id ? { ...s, buttonText: e.target.value } : s))
                            }))
                          }
                          placeholder="Button Text (optional)"
                          className="bg-white dark:bg-stone-950 border border-stone-300 dark:border-stone-700 rounded p-2 text-stone-900 dark:text-white"
                        />
                        <input
                          value={sec.buttonLink || ''}
                          onChange={(e) =>
                            setPageForm(prev => ({
                              ...prev,
                              sections: prev.sections.map(s => (s.id === sec.id ? { ...s, buttonLink: e.target.value } : s))
                            }))
                          }
                          placeholder="Button Link (/properties)"
                          className="bg-white dark:bg-stone-950 border border-stone-300 dark:border-stone-700 rounded p-2 text-stone-900 dark:text-white font-mono"
                        />
                      </div>

                      <textarea
                        rows={2}
                        value={sec.content || ''}
                        onChange={(e) =>
                          setPageForm(prev => ({
                            ...prev,
                            sections: prev.sections.map(s => (s.id === sec.id ? { ...s, content: e.target.value } : s))
                          }))
                        }
                        placeholder="Body copy..."
                        className="w-full bg-white dark:bg-stone-950 border border-stone-300 dark:border-stone-700 rounded p-2 text-stone-900 dark:text-white resize-none"
                      />

                      {sec.type === 'testimonials' && (!sec.items || sec.items.length === 0) && (
                        <div className="p-3 rounded-lg bg-white dark:bg-stone-950 border border-stone-200 dark:border-stone-800 text-[11px] text-stone-600 dark:text-stone-300 flex items-center justify-between gap-2">
                          <span>
                            Synced automatically with your live Testimonials Manager (quotes, authors, roles, locations &amp; 5-star ratings).
                          </span>
                        </div>
                      )}

                      {sec.type === 'testimonials' && Array.isArray(sec.items) && sec.items.length > 0 && (
                        <div className="p-3 rounded-lg bg-amber-50 dark:bg-stone-950 border border-amber-300 dark:border-amber-600/40 text-[11px] text-amber-800 dark:text-amber-200 flex items-center justify-between gap-2">
                          <span>Custom page-level override items are active on this block.</span>
                          <button
                            type="button"
                            onClick={() =>
                              setPageForm(prev => ({
                                ...prev,
                                sections: prev.sections.map(s => (s.id === sec.id ? { ...s, items: undefined } : s))
                              }))
                            }
                            className="px-2.5 py-1 rounded bg-amber-600 text-stone-950 font-bold cursor-pointer shrink-0"
                          >
                            Switch to Live Testimonials
                          </button>
                        </div>
                      )}

                      {Array.isArray(sec.items) && (
                        <div className="space-y-1.5 pl-3 border-l border-amber-600/40">
                          <div className="flex justify-between items-center">
                            <span className="text-[10px] text-stone-500 dark:text-stone-400 uppercase font-bold">Repeatable Cards / Items</span>
                            <button
                              type="button"
                              onClick={() =>
                                setPageForm(prev => ({
                                  ...prev,
                                  sections: prev.sections.map(s =>
                                    s.id === sec.id
                                      ? {
                                          ...s,
                                          items: [...(s.items || []), { id: `item-${Date.now()}`, title: 'New Item', description: 'Details', value: '100%' }]
                                        }
                                      : s
                                  )
                                }))
                              }
                              className="text-[10px] text-amber-700 dark:text-amber-400 hover:underline cursor-pointer"
                            >
                              + Add Item
                            </button>
                          </div>
                          {sec.items.map(it => (
                            <div key={it.id} className="grid grid-cols-3 gap-1.5">
                              <input
                                value={it.title}
                                onChange={(e) =>
                                  setPageForm(prev => ({
                                    ...prev,
                                    sections: prev.sections.map(s =>
                                      s.id === sec.id
                                        ? { ...s, items: s.items!.map(x => (x.id === it.id ? { ...x, title: e.target.value } : x)) }
                                        : s
                                    )
                                  }))
                                }
                                className="bg-white dark:bg-stone-950 border border-stone-200 dark:border-stone-800 rounded p-1.5 text-stone-900 dark:text-white"
                              />
                              <input
                                value={it.description}
                                onChange={(e) =>
                                  setPageForm(prev => ({
                                    ...prev,
                                    sections: prev.sections.map(s =>
                                      s.id === sec.id
                                        ? { ...s, items: s.items!.map(x => (x.id === it.id ? { ...x, description: e.target.value } : x)) }
                                        : s
                                    )
                                  }))
                                }
                                className="bg-white dark:bg-stone-950 border border-stone-200 dark:border-stone-800 rounded p-1.5 text-stone-700 dark:text-stone-300"
                              />
                              <div className="flex gap-1">
                                <input
                                  value={it.value || ''}
                                  onChange={(e) =>
                                    setPageForm(prev => ({
                                      ...prev,
                                      sections: prev.sections.map(s =>
                                        s.id === sec.id
                                          ? { ...s, items: s.items!.map(x => (x.id === it.id ? { ...x, value: e.target.value } : x)) }
                                          : s
                                      )
                                    }))
                                  }
                                  placeholder="Stat/Role"
                                  className="flex-1 bg-white dark:bg-stone-950 border border-stone-200 dark:border-stone-800 rounded p-1.5 text-amber-700 dark:text-amber-300"
                                />
                                <button
                                  type="button"
                                  onClick={() =>
                                    setPageForm(prev => ({
                                      ...prev,
                                      sections: prev.sections.map(s =>
                                        s.id === sec.id ? { ...s, items: s.items!.filter(x => x.id !== it.id) } : s
                                      )
                                    }))
                                  }
                                  className="text-red-600 dark:text-red-400 px-1.5 cursor-pointer"
                                >
                                  <X className="w-3 h-3" />
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              <div className="flex justify-end gap-3 pt-4 border-t border-stone-200 dark:border-stone-800">
                <button type="button" onClick={() => setShowPageModal(false)} className="px-4 py-2 border border-stone-300 dark:border-stone-700 rounded-lg text-stone-700 dark:text-stone-300 cursor-pointer">Cancel</button>
                <button type="submit" disabled={saving} className="px-6 py-2 bg-amber-600 hover:bg-amber-500 text-stone-950 font-bold rounded-lg uppercase cursor-pointer">
                  {saving ? 'Saving...' : 'Save Page'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* BLOG POST MODAL */}
      {showPostModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 dark:bg-black/85 backdrop-blur-sm p-4 overflow-y-auto">
          <div className="bg-white dark:bg-stone-950 border border-stone-200 dark:border-stone-800 text-stone-900 dark:text-white rounded-2xl w-full max-w-2xl p-6 space-y-4 my-8 shadow-2xl">
            <div className="flex items-center justify-between border-b border-stone-200 dark:border-stone-800 pb-3">
              <h3 className="font-serif text-lg font-bold text-amber-700 dark:text-amber-400">{editingPost ? 'Edit Article' : 'Publish New Editorial Article'}</h3>
              <button onClick={() => setShowPostModal(false)} className="text-stone-500 hover:text-stone-900 dark:text-stone-400 dark:hover:text-white cursor-pointer"><X className="w-5 h-5" /></button>
            </div>
            <form onSubmit={handleSavePost} className="space-y-3 text-xs">
              <input required placeholder="Article Title *" value={postForm.title} onChange={(e) => setPostForm({ ...postForm, title: e.target.value })} className="w-full bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg p-2.5 text-stone-900 dark:text-white" />
              <div className="grid grid-cols-3 gap-2">
                <input placeholder="Category" value={postForm.category} onChange={(e) => setPostForm({ ...postForm, category: e.target.value })} className="bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg p-2 text-stone-900 dark:text-white" />
                <input placeholder="Tags (comma-separated)" value={postForm.tagsText} onChange={(e) => setPostForm({ ...postForm, tagsText: e.target.value })} className="bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg p-2 text-stone-900 dark:text-white" />
                <select value={postForm.status} onChange={(e) => setPostForm({ ...postForm, status: e.target.value as any })} className="bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg p-2 text-stone-900 dark:text-white">
                  <option value="published">Published</option>
                  <option value="draft">Draft</option>
                </select>
              </div>
              <input placeholder="Cover Image URL" value={postForm.coverImage} onChange={(e) => setPostForm({ ...postForm, coverImage: e.target.value })} className="w-full bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg p-2.5 text-stone-900 dark:text-white" />
              <textarea rows={2} required placeholder="Excerpt / Summary *" value={postForm.excerpt} onChange={(e) => setPostForm({ ...postForm, excerpt: e.target.value })} className="w-full bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg p-2.5 text-stone-900 dark:text-white resize-none" />
              <textarea rows={8} required placeholder="Full Article Content *" value={postForm.content} onChange={(e) => setPostForm({ ...postForm, content: e.target.value })} className="w-full bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg p-2.5 text-stone-900 dark:text-white" />
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowPostModal(false)} className="px-4 py-2 border border-stone-300 dark:border-stone-700 rounded-lg text-stone-700 dark:text-stone-300 cursor-pointer">Cancel</button>
                <button type="submit" disabled={saving} className="px-6 py-2 bg-amber-600 text-stone-950 font-bold rounded-lg uppercase cursor-pointer">
                  {saving ? 'Saving...' : 'Save Article'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
