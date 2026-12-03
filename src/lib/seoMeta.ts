export interface SeoHeadPayload {
  title?: string;
  description?: string;
  keywords?: string;
  ogTitle?: string;
  ogDescription?: string;
  ogImage?: string;
  ogType?: string;
  canonicalUrl?: string;
  siteName?: string;
}

export function sanitizePublicHref(raw?: string): string {
  const val = typeof raw === 'string' ? raw.trim() : '';
  if (!val) return '';
  if (val.startsWith('/')) {
    return typeof window !== 'undefined' ? `${window.location.origin}${val}` : val;
  }
  try {
    const parsed = new URL(val);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString();
    }
  } catch {
    // Reject non-http protocols
  }
  return '';
}

function upsertMetaTag(attrName: 'name' | 'property', attrVal: string, content: string): void {
  if (typeof document === 'undefined') return;
  const selector = `meta[${attrName}="${attrVal}"]`;
  let el = document.head.querySelector<HTMLMetaElement>(selector);
  if (!content) {
    if (el) el.remove();
    return;
  }
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attrName, attrVal);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

function upsertCanonicalLink(href: string): void {
  if (typeof document === 'undefined') return;
  let el = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
  if (!href) {
    if (el) el.remove();
    return;
  }
  if (!el) {
    el = document.createElement('link');
    el.setAttribute('rel', 'canonical');
    document.head.appendChild(el);
  }
  el.setAttribute('href', href);
}

export function applySeoMetadata(payload: SeoHeadPayload): void {
  if (typeof document === 'undefined') return;

  const cleanTitle = (payload.title || '').trim();
  const cleanDesc = (payload.description || '').trim();
  const cleanKeywords = (payload.keywords || '').trim();
  const ogTitle = (payload.ogTitle || cleanTitle).trim();
  const ogDesc = (payload.ogDescription || cleanDesc).trim();
  const ogType = (payload.ogType || 'website').trim();
  const ogImage = sanitizePublicHref(payload.ogImage);
  const canonical = sanitizePublicHref(payload.canonicalUrl) || (typeof window !== 'undefined' ? window.location.href : '');

  if (cleanTitle) {
    document.title = cleanTitle;
  }

  upsertMetaTag('name', 'description', cleanDesc);
  upsertMetaTag('name', 'keywords', cleanKeywords);

  upsertMetaTag('property', 'og:title', ogTitle);
  upsertMetaTag('property', 'og:description', ogDesc);
  upsertMetaTag('property', 'og:type', ogType);
  upsertMetaTag('property', 'og:url', canonical);
  if (payload.siteName) {
    upsertMetaTag('property', 'og:site_name', payload.siteName.trim());
  }
  upsertMetaTag('property', 'og:image', ogImage);

  upsertMetaTag('name', 'twitter:card', ogImage ? 'summary_large_image' : 'summary');
  upsertMetaTag('name', 'twitter:title', ogTitle);
  upsertMetaTag('name', 'twitter:description', ogDesc);
  upsertMetaTag('name', 'twitter:image', ogImage);

  upsertCanonicalLink(canonical);
}
