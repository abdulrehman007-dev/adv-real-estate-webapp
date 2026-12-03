import React, { useState, useEffect } from 'react';
import { ArrowLeft, Calendar, User as UserIcon } from 'lucide-react';
import { api } from '../lib/api.ts';
import { useCompany } from '../context/CompanyContext.tsx';
import type { BlogPost, DynamicPageCustomConfig } from '../types/index.ts';

interface BlogPageProps {
  slug?: string;
  navigate: (path: string) => void;
  pageCustomConfig?: DynamicPageCustomConfig;
}

export const BlogPage: React.FC<BlogPageProps> = ({ slug, navigate, pageCustomConfig }) => {
  const { t, selectedLanguage } = useCompany();
  const tx = (customVal: string | undefined, key: string, fallback: string) =>
    selectedLanguage !== 'en' ? t(key, customVal || fallback) : (customVal || t(key, fallback));
  const [posts, setPosts] = useState<BlogPost[]>([]);
  const [activePost, setActivePost] = useState<BlogPost | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const load = async () => {
      setLoading(true);
      try {
        if (slug) {
          const res = await api.getPublicBlogPost(slug);
          setActivePost(res.post);
        } else {
          const res = await api.getPublicBlogPosts();
          setPosts(res.posts || []);
          setActivePost(null);
        }
      } catch (err) {
        console.warn('Failed to load blog posts:', err);
      } finally {
        setLoading(false);
      }
    };
    load();
  }, [slug]);

  if (loading) {
    return (
      <div className="min-h-screen bg-stone-50 dark:bg-stone-950 flex items-center justify-center p-8">
        <div className="w-8 h-8 border-4 border-amber-600 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  if (slug && activePost) {
    return (
      <div className="min-h-screen bg-stone-50 dark:bg-stone-950 text-stone-900 dark:text-stone-100 py-12">
        <article className="max-w-4xl mx-auto px-4 sm:px-6 space-y-8">
          <button
            type="button"
            onClick={() => navigate('/blog')}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-stone-500 hover:text-stone-900 dark:hover:text-white cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to Market Journal</span>
          </button>

          <div className="space-y-4">
            <div className="flex items-center gap-3 text-xs text-stone-500 dark:text-stone-400">
              <span className="font-semibold text-amber-700 dark:text-amber-400">{activePost.category}</span>
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1">
                <Calendar className="w-3.5 h-3.5" />
                <span>{new Date(activePost.publishedAt).toLocaleDateString()}</span>
              </span>
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1">
                <UserIcon className="w-3.5 h-3.5" />
                <span>{activePost.authorName}</span>
              </span>
            </div>

            <h1 className="font-serif text-3xl sm:text-5xl font-bold leading-tight text-balance">
              {activePost.title}
            </h1>
            <p className="text-base text-stone-600 dark:text-stone-300 leading-relaxed">
              {activePost.excerpt}
            </p>
          </div>

          {activePost.coverImage && (
            <div className="aspect-[16/9] rounded-2xl overflow-hidden border border-stone-200 dark:border-stone-800 shadow-lg">
              <img src={activePost.coverImage} alt={activePost.title} referrerPolicy="no-referrer" className="w-full h-full object-cover" />
            </div>
          )}

          <div className="bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 p-8 sm:p-10 text-sm text-stone-700 dark:text-stone-300 leading-loose whitespace-pre-line">
            {activePost.content}
          </div>
        </article>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-stone-50 dark:bg-stone-950 text-stone-900 dark:text-stone-100 py-12">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
        <div className="border-b border-stone-200 dark:border-stone-800 pb-6 space-y-1">
          <p className="text-xs font-semibold uppercase tracking-[0.22em] text-amber-700 dark:text-amber-400">
            {tx(pageCustomConfig?.bannerEyebrow, 'nav.blog', 'Research & Insights')}
          </p>
          <h1 className="font-serif text-3xl sm:text-4xl font-bold mt-1">
            {tx(pageCustomConfig?.bannerTitle, 'page.blogTitle', 'Global Real Estate Journal')}
          </h1>
          <p className="text-xs text-stone-500 dark:text-stone-400">
            {tx(
              pageCustomConfig?.bannerSubtitle,
              'page.blogSubtitle',
              'Global real estate intelligence, architectural spotlights, and investment commentary.'
            )}
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
          {posts.map(post => (
            <article
              key={post.id}
              onClick={() => navigate(`/blog/${post.slug}`)}
              className="bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 overflow-hidden cursor-pointer luxury-card flex flex-col justify-between"
            >
              <div>
                {post.coverImage && (
                  <div className="aspect-[16/10] bg-stone-900 overflow-hidden">
                    <img src={post.coverImage} alt={post.title} referrerPolicy="no-referrer" className="w-full h-full object-cover" />
                  </div>
                )}
                <div className="p-6 space-y-3">
                  <div className="flex items-center gap-2 text-xs text-stone-500">
                    <span className="font-semibold text-amber-700 dark:text-amber-400">{post.category}</span>
                    <span aria-hidden="true">·</span>
                    <span>{new Date(post.publishedAt).toLocaleDateString()}</span>
                  </div>
                  <h2 className="font-serif text-xl font-bold line-clamp-2">{post.title}</h2>
                  <p className="text-xs text-stone-600 dark:text-stone-400 line-clamp-3 leading-relaxed">
                    {post.excerpt}
                  </p>
                </div>
              </div>
              <div className="px-6 py-4 border-t border-stone-100 dark:border-stone-800 text-xs font-semibold text-amber-700 dark:text-amber-400">
                Read Article →
              </div>
            </article>
          ))}
        </div>
      </div>
    </div>
  );
};
