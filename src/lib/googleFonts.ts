export type GoogleFontCategory = 'serif' | 'sans-serif' | 'display' | 'handwriting' | 'monospace';

export interface GoogleFontEntry {
  family: string;
  category: GoogleFontCategory;
  popularity?: number;
}

export interface FontPairingPreset {
  id: string;
  name: string;
  subtitle: string;
  heading: string;
  body: string;
}

const FONT_NAME_REGEX = /^[A-Za-z0-9\s\-]{1,64}$/;
const LOADED_FONT_FAMILIES = new Set<string>();
const CATALOG_CACHE_KEY = 'rea_google_fonts_catalog_v1';

export function sanitizeGoogleFontName(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const collapsed = raw.trim().replace(/\s+/g, ' ').slice(0, 64);
  if (!collapsed || !FONT_NAME_REGEX.test(collapsed)) return '';
  return collapsed;
}

export function buildGoogleFontCssUrl(family: string): string {
  const safe = sanitizeGoogleFontName(family);
  if (!safe) return '';
  const encoded = encodeURIComponent(safe).replace(/%20/g, '+');
  return `https://fonts.googleapis.com/css2?family=${encoded}:ital,wght@0,300;0,400;0,500;0,600;0,700;1,400&display=swap`;
}

export function buildFallbackStack(family: string, category?: GoogleFontCategory): string {
  const safe = sanitizeGoogleFontName(family) || 'Plus Jakarta Sans';
  const cat = category || inferFontCategory(safe);
  if (cat === 'serif') return `"${safe}", Georgia, Cambria, serif`;
  if (cat === 'monospace') return `"${safe}", ui-monospace, SFMono-Regular, monospace`;
  if (cat === 'handwriting') return `"${safe}", Georgia, cursive, serif`;
  return `"${safe}", system-ui, -apple-system, BlinkMacSystemFont, sans-serif`;
}

export function loadGoogleFont(family: string): Promise<boolean> {
  const safe = sanitizeGoogleFontName(family);
  if (!safe || typeof document === 'undefined') return Promise.resolve(false);

  if (LOADED_FONT_FAMILIES.has(safe)) {
    return Promise.resolve(true);
  }

  const existingLink = document.head.querySelector(
    `link[data-google-font="${CSS.escape ? CSS.escape(safe) : safe}"]`
  ) as HTMLLinkElement | null;
  if (existingLink) {
    LOADED_FONT_FAMILIES.add(safe);
    return Promise.resolve(true);
  }

  const href = buildGoogleFontCssUrl(safe);
  if (!href) return Promise.resolve(false);

  return new Promise<boolean>((resolve) => {
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = href;
    link.setAttribute('data-google-font', safe);
    link.onload = () => {
      LOADED_FONT_FAMILIES.add(safe);
      if (document.fonts && typeof document.fonts.load === 'function') {
        document.fonts.load(`400 16px "${safe}"`).catch(() => {});
      }
      resolve(true);
    };
    link.onerror = () => {
      resolve(false);
    };
    document.head.appendChild(link);
  });
}

export function loadGoogleFontPair(heading?: string, body?: string): void {
  if (heading) void loadGoogleFont(heading);
  if (body) void loadGoogleFont(body);
}

export const CURATED_GOOGLE_FONTS: GoogleFontEntry[] = [
  // Editorial & Luxury Serif
  { family: 'Playfair Display', category: 'serif' },
  { family: 'Cormorant Garamond', category: 'serif' },
  { family: 'Cormorant', category: 'serif' },
  { family: 'Cinzel', category: 'serif' },
  { family: 'Bodoni Moda', category: 'serif' },
  { family: 'Fraunces', category: 'serif' },
  { family: 'Lora', category: 'serif' },
  { family: 'Merriweather', category: 'serif' },
  { family: 'Libre Baskerville', category: 'serif' },
  { family: 'EB Garamond', category: 'serif' },
  { family: 'Source Serif 4', category: 'serif' },
  { family: 'Crimson Pro', category: 'serif' },
  { family: 'Spectral', category: 'serif' },
  { family: 'DM Serif Display', category: 'serif' },
  { family: 'DM Serif Text', category: 'serif' },
  { family: 'Bitter', category: 'serif' },
  { family: 'Vollkorn', category: 'serif' },
  { family: 'Cardo', category: 'serif' },
  { family: 'Prata', category: 'serif' },
  { family: 'Marcellus', category: 'serif' },
  { family: 'Gilda Display', category: 'serif' },
  { family: 'Italiana', category: 'serif' },
  { family: 'Yeseva One', category: 'serif' },
  { family: 'Noticia Text', category: 'serif' },
  { family: 'ZCOOL XiaoWei', category: 'serif' },
  { family: 'Amiri', category: 'serif' },
  { family: 'Noto Serif', category: 'serif' },
  { family: 'PT Serif', category: 'serif' },
  { family: 'Newsreader', category: 'serif' },
  { family: 'Instrument Serif', category: 'serif' },

  // Modern Sans-Serif
  { family: 'Plus Jakarta Sans', category: 'sans-serif' },
  { family: 'DM Sans', category: 'sans-serif' },
  { family: 'Manrope', category: 'sans-serif' },
  { family: 'Outfit', category: 'sans-serif' },
  { family: 'Urbanist', category: 'sans-serif' },
  { family: 'Public Sans', category: 'sans-serif' },
  { family: 'Sora', category: 'sans-serif' },
  { family: 'Figtree', category: 'sans-serif' },
  { family: 'Onest', category: 'sans-serif' },
  { family: 'Work Sans', category: 'sans-serif' },
  { family: 'Rubik', category: 'sans-serif' },
  { family: 'Montserrat', category: 'sans-serif' },
  { family: 'Poppins', category: 'sans-serif' },
  { family: 'Raleway', category: 'sans-serif' },
  { family: 'Lato', category: 'sans-serif' },
  { family: 'Nunito Sans', category: 'sans-serif' },
  { family: 'Open Sans', category: 'sans-serif' },
  { family: 'Source Sans 3', category: 'sans-serif' },
  { family: 'Inter', category: 'sans-serif' },
  { family: 'Roboto', category: 'sans-serif' },
  { family: 'Jost', category: 'sans-serif' },
  { family: 'Karla', category: 'sans-serif' },
  { family: 'Cabin', category: 'sans-serif' },
  { family: 'Mulish', category: 'sans-serif' },
  { family: 'Quicksand', category: 'sans-serif' },
  { family: 'Archivo', category: 'sans-serif' },
  { family: 'Barlow', category: 'sans-serif' },
  { family: 'Barlow Condensed', category: 'sans-serif' },
  { family: 'Red Hat Display', category: 'sans-serif' },
  { family: 'Albert Sans', category: 'sans-serif' },
  { family: 'Schibsted Grotesk', category: 'sans-serif' },
  { family: 'Hanken Grotesk', category: 'sans-serif' },
  { family: 'Noto Sans', category: 'sans-serif' },
  { family: 'Noto Naskh Arabic', category: 'sans-serif' },
  { family: 'Cairo', category: 'sans-serif' },

  // Expressive Display
  { family: 'Bricolage Grotesque', category: 'display' },
  { family: 'Syne', category: 'display' },
  { family: 'Oswald', category: 'display' },
  { family: 'Bebas Neue', category: 'display' },
  { family: 'Antonio', category: 'display' },
  { family: 'Big Shoulders Display', category: 'display' },
  { family: 'Tenor Sans', category: 'display' },
  { family: 'Forum', category: 'display' },
  { family: 'Poiret One', category: 'display' },
  { family: 'Philosopher', category: 'display' },
  { family: 'Julius Sans One', category: 'display' },
  { family: 'Cinzel Decorative', category: 'display' },
  { family: 'Abril Fatface', category: 'display' },
  { family: 'Righteous', category: 'display' },
  { family: 'Unbounded', category: 'display' },
  { family: 'Space Grotesk', category: 'display' },

  // Handwriting & Signature Script
  { family: 'Great Vibes', category: 'handwriting' },
  { family: 'Alex Brush', category: 'handwriting' },
  { family: 'Allura', category: 'handwriting' },
  { family: 'Cormorant Upright', category: 'handwriting' },
  { family: 'Caveat', category: 'handwriting' },
  { family: 'Dancing Script', category: 'handwriting' },
  { family: 'Sacramento', category: 'handwriting' },
  { family: 'Pacifico', category: 'handwriting' },
  { family: 'Parisienne', category: 'handwriting' },
  { family: 'Pinyon Script', category: 'handwriting' },

  // Technical & Monospace
  { family: 'JetBrains Mono', category: 'monospace' },
  { family: 'IBM Plex Mono', category: 'monospace' },
  { family: 'Space Mono', category: 'monospace' },
  { family: 'Fira Code', category: 'monospace' },
  { family: 'Source Code Pro', category: 'monospace' },
  { family: 'Roboto Mono', category: 'monospace' },
  { family: 'Inconsolata', category: 'monospace' }
];

export const GOOGLE_FONT_PAIRINGS: FontPairingPreset[] = [
  {
    id: 'heritage-estate',
    name: 'Heritage Estate',
    subtitle: 'Editorial luxury serif headings with crisp neo-grotesque prose',
    heading: 'Playfair Display',
    body: 'Plus Jakarta Sans'
  },
  {
    id: 'private-treaty',
    name: 'Private Treaty',
    subtitle: 'High-contrast gallery typography for waterfront villas',
    heading: 'Cormorant Garamond',
    body: 'DM Sans'
  },
  {
    id: 'architectural-pavilion',
    name: 'Architectural Pavilion',
    subtitle: 'Modern geometric structure ideal for commercial & sky towers',
    heading: 'Outfit',
    body: 'Manrope'
  },
  {
    id: 'monaco-salon',
    name: 'Monaco Salon',
    subtitle: 'Sharp Roman capitals paired with refined neutral readability',
    heading: 'Cinzel',
    body: 'Public Sans'
  },
  {
    id: 'tribeca-modern',
    name: 'Tribeca Modern',
    subtitle: 'Expressive soft-serif headline with balanced contemporary text',
    heading: 'Fraunces',
    body: 'Plus Jakarta Sans'
  },
  {
    id: 'alpine-atelier',
    name: 'Alpine Atelier',
    subtitle: 'Sculptural couture serif with airy geometric body',
    heading: 'Bodoni Moda',
    body: 'Work Sans'
  }
];

export function inferFontCategory(family: string): GoogleFontCategory {
  const lower = family.toLowerCase();
  const match = CURATED_GOOGLE_FONTS.find(f => f.family.toLowerCase() === lower);
  if (match) return match.category;
  if (lower.includes('mono') || lower.includes('code')) return 'monospace';
  if (lower.includes('script') || lower.includes('brush') || lower.includes('hand')) return 'handwriting';
  if (lower.includes('serif') || lower.includes('garamond') || lower.includes('baskerville') || lower.includes('lora')) {
    return 'serif';
  }
  return 'sans-serif';
}

let inMemoryFullCatalog: GoogleFontEntry[] | null = null;
let catalogFetchPromise: Promise<GoogleFontEntry[]> | null = null;

function mapMetadataCategory(raw: unknown): GoogleFontCategory {
  const s = String(raw || '').toLowerCase();
  if (s === 'serif') return 'serif';
  if (s === 'display') return 'display';
  if (s === 'handwriting') return 'handwriting';
  if (s === 'monospace') return 'monospace';
  return 'sans-serif';
}

export async function getFullGoogleFontsCatalog(): Promise<GoogleFontEntry[]> {
  if (inMemoryFullCatalog && inMemoryFullCatalog.length > 0) {
    return inMemoryFullCatalog;
  }

  try {
    const cachedRaw = localStorage.getItem(CATALOG_CACHE_KEY);
    if (cachedRaw) {
      const parsed = JSON.parse(cachedRaw) as { fetchedAt: number; fonts: GoogleFontEntry[] };
      if (Array.isArray(parsed.fonts) && parsed.fonts.length > 100 && Date.now() - parsed.fetchedAt < 7 * 24 * 3600 * 1000) {
        inMemoryFullCatalog = parsed.fonts;
        return parsed.fonts;
      }
    }
  } catch {
    // Ignore localStorage parse error
  }

  if (catalogFetchPromise) return catalogFetchPromise;

  catalogFetchPromise = (async () => {
    try {
      const controller = new AbortController();
      const timer = window.setTimeout(() => controller.abort(), 3500);
      const res = await fetch('https://fonts.google.com/metadata/fonts', {
        signal: controller.signal
      });
      window.clearTimeout(timer);
      if (res.ok) {
        const text = await res.text();
        // Google Fonts metadata payload starts with XSS prefix )]}'\n
        const jsonStr = text.startsWith(")]}'") ? text.slice(text.indexOf('\n') + 1) : text;
        const parsed = JSON.parse(jsonStr);
        if (Array.isArray(parsed?.familyMetadataList)) {
          const map = new Map<string, GoogleFontEntry>();
          for (const curated of CURATED_GOOGLE_FONTS) {
            map.set(curated.family.toLowerCase(), curated);
          }
          for (const item of parsed.familyMetadataList) {
            const family = sanitizeGoogleFontName(item?.family);
            if (!family) continue;
            if (!map.has(family.toLowerCase())) {
              map.set(family.toLowerCase(), {
                family,
                category: mapMetadataCategory(item?.category),
                popularity: Number(item?.popularity) || 999
              });
            }
          }
          const combined = Array.from(map.values());
          inMemoryFullCatalog = combined;
          try {
            localStorage.setItem(CATALOG_CACHE_KEY, JSON.stringify({ fetchedAt: Date.now(), fonts: combined }));
          } catch {
            // Ignore quota issues
          }
          return combined;
        }
      }
    } catch {
      // Offline / CORS restricted environments seamlessly fall back to the built-in curated catalog
    } finally {
      catalogFetchPromise = null;
    }

    inMemoryFullCatalog = CURATED_GOOGLE_FONTS;
    return CURATED_GOOGLE_FONTS;
  })();

  return catalogFetchPromise;
}
