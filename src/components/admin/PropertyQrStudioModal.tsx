import React, { useEffect, useMemo, useRef, useState } from 'react';
import QRCode from 'qrcode';
import { jsPDF } from 'jspdf';
import {
  X,
  QrCode,
  Download,
  Copy,
  Check,
  RefreshCw,
  Upload,
  FileText,
  Sparkles,
  Image as ImageIcon,
  Layers
} from 'lucide-react';
import { api } from '../../lib/api.ts';
import { useCompany } from '../../context/CompanyContext.tsx';
import { useCustomizer } from '../../context/CustomizerContext.tsx';
import type { Property } from '../../types/index.ts';

interface PropertyQrStudioModalProps {
  property: Property | null;
  onClose: () => void;
  onNotify?: (type: 'success' | 'error', message: string) => void;
}

type ModuleStyle = 'square' | 'rounded' | 'dots' | 'diamond';
type EyeStyle = 'square' | 'rounded' | 'circle';
type LogoSource = 'brand' | 'monogram' | 'custom';
type LogoPlateShape = 'rounded' | 'circle' | 'square';
type PrintLayout = 'placard' | 'standalone';

interface LuxuryPrintPreset {
  id: string;
  label: string;
  subtitle: string;
  bgColor: string;
  moduleColor: string;
  accentColor: string;
  textColor: string;
  moduleStyle: ModuleStyle;
  eyeStyle: EyeStyle;
}

const LUXURY_PRINT_PRESETS: LuxuryPrintPreset[] = [
  {
    id: 'obsidian-champagne',
    label: 'Obsidian & Champagne',
    subtitle: 'Foil-style evening print',
    bgColor: '#0C0A09',
    moduleColor: '#E7C873',
    accentColor: '#C18941',
    textColor: '#FAF5E8',
    moduleStyle: 'rounded',
    eyeStyle: 'rounded'
  },
  {
    id: 'ivory-onyx',
    label: 'Warm Ivory & Onyx',
    subtitle: 'Cotton stock editorial',
    bgColor: '#FAF7F0',
    moduleColor: '#171717',
    accentColor: '#B45309',
    textColor: '#1C1917',
    moduleStyle: 'square',
    eyeStyle: 'rounded'
  },
  {
    id: 'emerald-brass',
    label: 'Heritage Emerald',
    subtitle: 'Private club placard',
    bgColor: '#07281F',
    moduleColor: '#F3E3BD',
    accentColor: '#C59B43',
    textColor: '#FAF5E8',
    moduleStyle: 'dots',
    eyeStyle: 'circle'
  },
  {
    id: 'sapphire-silver',
    label: 'Midnight Sapphire',
    subtitle: 'Waterfront portfolio card',
    bgColor: '#0B132B',
    moduleColor: '#E2E8F0',
    accentColor: '#94A3B8',
    textColor: '#F8FAFC',
    moduleStyle: 'diamond',
    eyeStyle: 'rounded'
  },
  {
    id: 'archival-mono',
    label: 'Archival Monochrome',
    subtitle: 'High-contrast 300DPI',
    bgColor: '#FFFFFF',
    moduleColor: '#09090B',
    accentColor: '#78716C',
    textColor: '#09090B',
    moduleStyle: 'square',
    eyeStyle: 'square'
  }
];

const CAMPAIGN_SOURCES = [
  { id: 'none', label: 'Direct Listing URL' },
  { id: 'brochure', label: 'Print Brochure (?source=brochure)' },
  { id: 'signboard', label: 'Site Signboard (?source=signboard)' },
  { id: 'window_display', label: 'Gallery Window (?source=window_display)' },
  { id: 'private_dossier', label: 'VIP Dossier (?source=private_dossier)' }
];

function escapeXml(str: string): string {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function getBrandInitials(name: string): string {
  const words = (name || 'RE').trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return 'RE';
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return `${words[0][0]}${words[1][0]}`.toUpperCase();
}

function resolvePublicBaseUrl(websiteUrl?: string): string {
  if (
    websiteUrl &&
    websiteUrl.trim() &&
    !websiteUrl.includes('example.com') &&
    !websiteUrl.includes('example.org')
  ) {
    try {
      const u = new URL(websiteUrl.startsWith('http') ? websiteUrl : `https://${websiteUrl}`);
      return u.origin;
    } catch {
      // fallback to origin
    }
  }
  return window.location.origin;
}

function buildListingUrl(base: string, property: Property, campaignTag: string): string {
  const cleanBase = base.replace(/\/$/, '');
  const raw = `${cleanBase}/properties/${property.slug || property.id}`;
  if (!campaignTag || campaignTag === 'none') return raw;
  try {
    const parsed = new URL(raw);
    parsed.searchParams.set('source', campaignTag);
    return parsed.toString();
  } catch {
    return `${raw}?source=${encodeURIComponent(campaignTag)}`;
  }
}

function isInFinderZone(r: number, c: number, size: number): boolean {
  const topLeft = r < 7 && c < 7;
  const topRight = r < 7 && c >= size - 7;
  const bottomLeft = r >= size - 7 && c < 7;
  return topLeft || topRight || bottomLeft;
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function loadHtmlImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    if (!src) {
      resolve(null);
      return;
    }
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

export const PropertyQrStudioModal: React.FC<PropertyQrStudioModalProps> = ({
  property,
  onClose,
  onNotify
}) => {
  const { settings, formatPrice, formatOriginalPrice, selectedCurrency } = useCompany();
  const { customizer } = useCustomizer();

  const brandName = customizer?.brandName || settings?.companyName || 'Private Estate Advisory';
  const brandLogoUrl = customizer?.logoUrl || settings?.logoUrl || '';
  const brandInitials = useMemo(() => getBrandInitials(brandName), [brandName]);

  const [campaignTag, setCampaignTag] = useState<string>('brochure');
  const [targetUrl, setTargetUrl] = useState<string>('');
  const [copiedUrl, setCopiedUrl] = useState(false);

  // Luxury Styling State
  const [activePresetId, setActivePresetId] = useState<string>('obsidian-champagne');
  const [bgColor, setBgColor] = useState<string>('#0C0A09');
  const [moduleColor, setModuleColor] = useState<string>('#E7C873');
  const [accentColor, setAccentColor] = useState<string>('#C18941');
  const [textColor, setTextColor] = useState<string>('#FAF5E8');
  const [moduleStyle, setModuleStyle] = useState<ModuleStyle>('rounded');
  const [eyeStyle, setEyeStyle] = useState<EyeStyle>('rounded');
  const [quietZone, setQuietZone] = useState<number>(3);
  const [printLayout, setPrintLayout] = useState<PrintLayout>('placard');
  const [exportResolution, setExportResolution] = useState<number>(2048);
  const [scanCaption, setScanCaption] = useState<string>('SCAN FOR PRIVATE DOSSIER & VIEWING');

  // Logo Embedding State
  const [embedLogo, setEmbedLogo] = useState<boolean>(true);
  const [logoSource, setLogoSource] = useState<LogoSource>(brandLogoUrl ? 'brand' : 'monogram');
  const [logoScalePct, setLogoScalePct] = useState<number>(20);
  const [logoPlateShape, setLogoPlateShape] = useState<LogoPlateShape>('rounded');
  const [customLogoDataUrl, setCustomLogoDataUrl] = useState<string>('');
  const [safeBrandLogoDataUrl, setSafeBrandLogoDataUrl] = useState<string>('');
  const [errorLevel, setErrorLevel] = useState<'M' | 'Q' | 'H'>('H');

  const [exportingType, setExportingType] = useState<string | null>(null);
  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);

  // Initialize URL when property changes
  useEffect(() => {
    if (!property) return;
    const base = resolvePublicBaseUrl(settings?.websiteUrl);
    setTargetUrl(buildListingUrl(base, property, campaignTag));
  }, [property?.id, settings?.websiteUrl]);

  // Escape key close
  useEffect(() => {
    if (!property) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [property, onClose]);

  // Fetch CORS-safe base64 brand logo so Canvas/PDF exports never taint
  useEffect(() => {
    let active = true;
    const resolveLogo = async () => {
      if (!brandLogoUrl) {
        if (active) setSafeBrandLogoDataUrl('');
        return;
      }
      if (brandLogoUrl.startsWith('data:image/')) {
        if (active) setSafeBrandLogoDataUrl(brandLogoUrl);
        return;
      }
      try {
        const res = await api.getImageBase64(brandLogoUrl);
        if (active && res?.dataUrl) {
          setSafeBrandLogoDataUrl(res.dataUrl);
        }
      } catch {
        if (active) setSafeBrandLogoDataUrl('');
      }
    };
    resolveLogo();
    return () => {
      active = false;
    };
  }, [brandLogoUrl]);

  const effectiveErrorLevel = embedLogo ? 'H' : errorLevel;

  const activeLogoDataUrl = useMemo(() => {
    if (!embedLogo) return '';
    if (logoSource === 'custom' && customLogoDataUrl) return customLogoDataUrl;
    if (logoSource === 'brand' && safeBrandLogoDataUrl) return safeBrandLogoDataUrl;
    return '';
  }, [embedLogo, logoSource, customLogoDataUrl, safeBrandLogoDataUrl]);

  const qrMatrix = useMemo(() => {
    const safeText = (targetUrl || window.location.origin).trim();
    try {
      return QRCode.create(safeText, { errorCorrectionLevel: effectiveErrorLevel });
    } catch {
      return QRCode.create(window.location.origin, { errorCorrectionLevel: 'H' });
    }
  }, [targetUrl, effectiveErrorLevel]);

  const displayPrice = useMemo(() => {
    if (!property) return '';
    const origCurr = property.originalCurrency || property.currency || 'USD';
    const origAmt = property.originalPrice ?? property.price;
    return formatPrice(origAmt, property.rentPeriod, origCurr);
  }, [property, formatPrice]);

  const nativePriceNote = useMemo(() => {
    if (!property) return '';
    const origCurr = (property.originalCurrency || property.currency || 'USD').toUpperCase();
    if (origCurr === selectedCurrency.toUpperCase()) return '';
    const origAmt = property.originalPrice ?? property.price;
    return `Listed ${formatOriginalPrice(origAmt, origCurr, property.rentPeriod)}`;
  }, [property, selectedCurrency, formatOriginalPrice]);

  const applyPreset = (preset: LuxuryPrintPreset) => {
    setActivePresetId(preset.id);
    setBgColor(preset.bgColor);
    setModuleColor(preset.moduleColor);
    setAccentColor(preset.accentColor);
    setTextColor(preset.textColor);
    setModuleStyle(preset.moduleStyle);
    setEyeStyle(preset.eyeStyle);
  };

  const handleCampaignChange = (nextTag: string) => {
    setCampaignTag(nextTag);
    if (property) {
      const base = resolvePublicBaseUrl(settings?.websiteUrl);
      setTargetUrl(buildListingUrl(base, property, nextTag));
    }
  };

  const handleCustomLogoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      onNotify?.('error', 'Please upload a PNG, JPG, SVG, or WebP logo image.');
      return;
    }
    if (file.size > 3 * 1024 * 1024) {
      onNotify?.('error', 'Logo file must be under 3 MB for print rendering.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setCustomLogoDataUrl(reader.result);
        setLogoSource('custom');
        setEmbedLogo(true);
      }
    };
    reader.readAsDataURL(file);
  };

  // Core Canvas Renderer (used for both live preview and high-DPI PNG / PDF export)
  const renderCompositeToCanvas = async (canvas: HTMLCanvasElement, targetSize: number) => {
    const ctx = canvas.getContext('2d');
    if (!ctx || !property) return;

    const isPlacard = printLayout === 'placard';
    const width = targetSize;
    const height = isPlacard ? Math.round(targetSize * 1.38) : targetSize;
    canvas.width = width;
    canvas.height = height;

    // Background fill
    ctx.fillStyle = bgColor;
    ctx.fillRect(0, 0, width, height);

    const qrBoxSize = isPlacard ? Math.round(width * 0.68) : width;
    const qrOffsetX = Math.round((width - qrBoxSize) / 2);
    const qrOffsetY = isPlacard ? Math.round(height * 0.165) : 0;

    if (isPlacard) {
      // Double luxury hairlines
      const outerPad = Math.round(width * 0.042);
      const innerPad = Math.round(width * 0.056);

      ctx.strokeStyle = accentColor;
      ctx.lineWidth = Math.max(2, width * 0.003);
      drawRoundedRectPath(ctx, outerPad, outerPad, width - outerPad * 2, height - outerPad * 2, width * 0.02);
      ctx.stroke();

      ctx.globalAlpha = 0.4;
      ctx.lineWidth = Math.max(1, width * 0.0014);
      drawRoundedRectPath(ctx, innerPad, innerPad, width - innerPad * 2, height - innerPad * 2, width * 0.015);
      ctx.stroke();
      ctx.globalAlpha = 1;

      // Top Brand Header
      ctx.fillStyle = accentColor;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = `700 ${Math.round(width * 0.025)}px "Plus Jakarta Sans", Arial, sans-serif`;
      ctx.fillText(brandName.toUpperCase(), width / 2, height * 0.088, width * 0.78);

      // Subtle divider bar under brand name
      const ruleW = width * 0.14;
      ctx.fillRect(width / 2 - ruleW / 2, height * 0.115, ruleW, Math.max(1.5, width * 0.0018));

      // Subtle inset behind QR zone on dark/light stock
      ctx.save();
      ctx.strokeStyle = accentColor;
      ctx.globalAlpha = 0.28;
      ctx.lineWidth = Math.max(1.5, width * 0.002);
      drawRoundedRectPath(
        ctx,
        qrOffsetX - width * 0.018,
        qrOffsetY - width * 0.018,
        qrBoxSize + width * 0.036,
        qrBoxSize + width * 0.036,
        width * 0.024
      );
      ctx.stroke();
      ctx.restore();
    }

    // Draw QR Matrix
    const matrixSize = qrMatrix.modules.size;
    const totalModules = matrixSize + quietZone * 2;
    const cell = qrBoxSize / totalModules;
    const originX = qrOffsetX + quietZone * cell;
    const originY = qrOffsetY + quietZone * cell;

    // Center cutout bounds if logo embedded
    const logoRatio = embedLogo ? logoScalePct / 100 : 0;
    const haloSide = qrBoxSize * (logoRatio + 0.055);
    const haloCenterX = qrOffsetX + qrBoxSize / 2;
    const haloCenterY = qrOffsetY + qrBoxSize / 2;
    const haloHalf = haloSide / 2;

    const isObscuredByLogo = (cx: number, cy: number) => {
      if (!embedLogo) return false;
      if (logoPlateShape === 'circle') {
        const dx = cx - haloCenterX;
        const dy = cy - haloCenterY;
        return Math.sqrt(dx * dx + dy * dy) < haloHalf + cell * 0.35;
      }
      return (
        Math.abs(cx - haloCenterX) < haloHalf + cell * 0.25 &&
        Math.abs(cy - haloCenterY) < haloHalf + cell * 0.25
      );
    };

    ctx.fillStyle = moduleColor;

    for (let r = 0; r < matrixSize; r++) {
      for (let c = 0; c < matrixSize; c++) {
        if (isInFinderZone(r, c, matrixSize)) continue;
        const isDark = qrMatrix.modules.get(r, c) === 1;
        if (!isDark) continue;

        const x = originX + c * cell;
        const y = originY + r * cell;
        const cx = x + cell / 2;
        const cy = y + cell / 2;
        if (isObscuredByLogo(cx, cy)) continue;

        if (moduleStyle === 'square') {
          ctx.fillRect(x, y, cell + 0.35, cell + 0.35);
        } else if (moduleStyle === 'rounded') {
          const pad = cell * 0.07;
          drawRoundedRectPath(ctx, x + pad, y + pad, cell - pad * 2, cell - pad * 2, cell * 0.3);
          ctx.fill();
        } else if (moduleStyle === 'dots') {
          ctx.beginPath();
          ctx.arc(cx, cy, cell * 0.4, 0, Math.PI * 2);
          ctx.fill();
        } else if (moduleStyle === 'diamond') {
          const rad = cell * 0.47;
          ctx.beginPath();
          ctx.moveTo(cx, cy - rad);
          ctx.lineTo(cx + rad, cy);
          ctx.lineTo(cx, cy + rad);
          ctx.lineTo(cx - rad, cy);
          ctx.closePath();
          ctx.fill();
        }
      }
    }

    // Draw the 3 Finder Patterns cleanly
    const finderOrigins = [
      { r: 0, c: 0 },
      { r: 0, c: matrixSize - 7 },
      { r: matrixSize - 7, c: 0 }
    ];

    finderOrigins.forEach(({ r, c }) => {
      const fx = originX + c * cell;
      const fy = originY + r * cell;
      const outerSize = cell * 7;
      const innerCutout = cell * 5;
      const eyeDot = cell * 3;

      const outerRadius = eyeStyle === 'circle' ? outerSize / 2 : eyeStyle === 'rounded' ? cell * 1.5 : 0;
      const midRadius = eyeStyle === 'circle' ? innerCutout / 2 : eyeStyle === 'rounded' ? cell * 1.0 : 0;
      const coreRadius = eyeStyle === 'circle' ? eyeDot / 2 : eyeStyle === 'rounded' ? cell * 0.75 : 0;

      // Outer Frame
      ctx.fillStyle = moduleColor;
      if (outerRadius > 0) {
        drawRoundedRectPath(ctx, fx, fy, outerSize, outerSize, outerRadius);
        ctx.fill();
      } else {
        ctx.fillRect(fx, fy, outerSize, outerSize);
      }

      // Inner Negative Ring
      ctx.fillStyle = bgColor;
      if (midRadius > 0) {
        drawRoundedRectPath(ctx, fx + cell, fy + cell, innerCutout, innerCutout, midRadius);
        ctx.fill();
      } else {
        ctx.fillRect(fx + cell, fy + cell, innerCutout, innerCutout);
      }

      // Center Eye Core
      ctx.fillStyle = accentColor;
      if (coreRadius > 0) {
        drawRoundedRectPath(ctx, fx + cell * 2, fy + cell * 2, eyeDot, eyeDot, coreRadius);
        ctx.fill();
      } else {
        ctx.fillRect(fx + cell * 2, fy + cell * 2, eyeDot, eyeDot);
      }
    });

    // Draw Embedded Logo or Engraved Monogram
    if (embedLogo) {
      const plateSize = qrBoxSize * (logoScalePct / 100);
      const platePadding = plateSize * 0.14;
      const totalPlate = plateSize + platePadding * 2;
      const px = haloCenterX - totalPlate / 2;
      const py = haloCenterY - totalPlate / 2;
      const plateRadius =
        logoPlateShape === 'circle'
          ? totalPlate / 2
          : logoPlateShape === 'rounded'
            ? totalPlate * 0.22
            : 0;

      // Backing plate
      ctx.fillStyle = bgColor;
      if (plateRadius > 0) {
        drawRoundedRectPath(ctx, px, py, totalPlate, totalPlate, plateRadius);
        ctx.fill();
      } else {
        ctx.fillRect(px, py, totalPlate, totalPlate);
      }

      // Accent border ring around logo plate
      ctx.strokeStyle = accentColor;
      ctx.lineWidth = Math.max(2, qrBoxSize * 0.004);
      if (plateRadius > 0) {
        drawRoundedRectPath(ctx, px, py, totalPlate, totalPlate, plateRadius);
        ctx.stroke();
      } else {
        ctx.strokeRect(px, py, totalPlate, totalPlate);
      }

      const imgToDraw = activeLogoDataUrl ? await loadHtmlImage(activeLogoDataUrl) : null;
      if (imgToDraw) {
        const innerSize = plateSize * 0.88;
        const ratio = Math.min(innerSize / imgToDraw.naturalWidth, innerSize / imgToDraw.naturalHeight);
        const dw = imgToDraw.naturalWidth * ratio;
        const dh = imgToDraw.naturalHeight * ratio;
        ctx.save();
        if (plateRadius > 0) {
          drawRoundedRectPath(
            ctx,
            haloCenterX - plateSize / 2,
            haloCenterY - plateSize / 2,
            plateSize,
            plateSize,
            logoPlateShape === 'circle' ? plateSize / 2 : plateSize * 0.18
          );
          ctx.clip();
        }
        ctx.drawImage(imgToDraw, haloCenterX - dw / 2, haloCenterY - dh / 2, dw, dh);
        ctx.restore();
      } else {
        // Engraved Luxury Monogram Crest
        ctx.fillStyle = accentColor;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.font = `700 ${Math.round(plateSize * 0.44)}px "Playfair Display", Georgia, serif`;
        ctx.fillText(brandInitials, haloCenterX, haloCenterY + plateSize * 0.03);
      }
    }

    // Bottom Typography on Luxury Print Placard
    if (isPlacard) {
      const textStartY = qrOffsetY + qrBoxSize + height * 0.05;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      // Property Title
      ctx.fillStyle = textColor;
      ctx.font = `700 ${Math.round(width * 0.037)}px "Playfair Display", Georgia, serif`;
      ctx.fillText(property.title, width / 2, textStartY, width * 0.82);

      // Location + Ref Number
      ctx.fillStyle = accentColor;
      ctx.font = `600 ${Math.round(width * 0.022)}px "Plus Jakarta Sans", Arial, sans-serif`;
      const metaLine = `${property.city}, ${property.country}  ·  REF ${property.refNumber}`;
      ctx.fillText(metaLine.toUpperCase(), width / 2, textStartY + height * 0.038, width * 0.82);

      // Price Line
      ctx.fillStyle = textColor;
      ctx.font = `700 ${Math.round(width * 0.034)}px "Playfair Display", Georgia, serif`;
      ctx.fillText(displayPrice, width / 2, textStartY + height * 0.082, width * 0.82);

      if (nativePriceNote) {
        ctx.globalAlpha = 0.72;
        ctx.font = `500 ${Math.round(width * 0.018)}px "Plus Jakarta Sans", Arial, sans-serif`;
        ctx.fillText(nativePriceNote, width / 2, textStartY + height * 0.112, width * 0.82);
        ctx.globalAlpha = 1;
      }

      // Bottom Scan Instruction CTA
      ctx.fillStyle = accentColor;
      ctx.font = `700 ${Math.round(width * 0.019)}px "Plus Jakarta Sans", Arial, sans-serif`;
      ctx.fillText(
        (scanCaption || 'SCAN FOR PRIVATE DOSSIER').toUpperCase(),
        width / 2,
        height * 0.922,
        width * 0.8
      );
    }
  };

  // Live preview render
  useEffect(() => {
    if (!property || !previewCanvasRef.current) return;
    let cancelled = false;
    const renderPreview = async () => {
      if (!previewCanvasRef.current || cancelled) return;
      await renderCompositeToCanvas(previewCanvasRef.current, 760);
    };
    renderPreview();
    return () => {
      cancelled = true;
    };
  }, [
    property,
    qrMatrix,
    bgColor,
    moduleColor,
    accentColor,
    textColor,
    moduleStyle,
    eyeStyle,
    quietZone,
    printLayout,
    scanCaption,
    embedLogo,
    logoScalePct,
    logoPlateShape,
    activeLogoDataUrl,
    brandName,
    brandInitials,
    displayPrice,
    nativePriceNote
  ]);

  if (!property) return null;

  const slugBase = `qr-${(property.refNumber || property.slug || property.id).toLowerCase().replace(/[^a-z0-9-_]/g, '-')}`;

  const handleCopyUrl = async () => {
    try {
      await navigator.clipboard.writeText(targetUrl);
      setCopiedUrl(true);
      onNotify?.('success', 'Listing public URL copied to clipboard.');
      setTimeout(() => setCopiedUrl(false), 2000);
    } catch {
      onNotify?.('error', 'Failed to copy URL.');
    }
  };

  const handleDownloadPng = async () => {
    setExportingType('png');
    try {
      const offscreen = document.createElement('canvas');
      await renderCompositeToCanvas(offscreen, exportResolution);
      const dataUrl = offscreen.toDataURL('image/png', 1.0);
      const link = document.createElement('a');
      link.download = `${slugBase}-${printLayout}-${exportResolution}px.png`;
      link.href = dataUrl;
      link.click();
      onNotify?.('success', `Exported ${exportResolution}px print-ready PNG.`);
    } catch (err) {
      console.error(err);
      onNotify?.('error', 'Failed to generate PNG export.');
    } finally {
      setExportingType(null);
    }
  };

  const handleDownloadSvg = () => {
    setExportingType('svg');
    try {
      const isPlacard = printLayout === 'placard';
      const width = 1000;
      const height = isPlacard ? 1380 : 1000;
      const qrBoxSize = isPlacard ? 680 : 1000;
      const qrOffsetX = (width - qrBoxSize) / 2;
      const qrOffsetY = isPlacard ? Math.round(height * 0.165) : 0;

      const matrixSize = qrMatrix.modules.size;
      const totalModules = matrixSize + quietZone * 2;
      const cell = qrBoxSize / totalModules;
      const originX = qrOffsetX + quietZone * cell;
      const originY = qrOffsetY + quietZone * cell;

      const haloCenterX = qrOffsetX + qrBoxSize / 2;
      const haloCenterY = qrOffsetY + qrBoxSize / 2;
      const logoRatio = embedLogo ? logoScalePct / 100 : 0;
      const haloSide = qrBoxSize * (logoRatio + 0.055);
      const haloHalf = haloSide / 2;

      const isObscuredByLogo = (cx: number, cy: number) => {
        if (!embedLogo) return false;
        if (logoPlateShape === 'circle') {
          const dx = cx - haloCenterX;
          const dy = cy - haloCenterY;
          return Math.sqrt(dx * dx + dy * dy) < haloHalf + cell * 0.35;
        }
        return (
          Math.abs(cx - haloCenterX) < haloHalf + cell * 0.25 &&
          Math.abs(cy - haloCenterY) < haloHalf + cell * 0.25
        );
      };

      const parts: string[] = [];
      parts.push(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}">`);
      parts.push(`<rect width="${width}" height="${height}" fill="${escapeXml(bgColor)}" />`);

      if (isPlacard) {
        const outerPad = 42;
        const innerPad = 56;
        parts.push(
          `<rect x="${outerPad}" y="${outerPad}" width="${width - outerPad * 2}" height="${height - outerPad * 2}" rx="20" fill="none" stroke="${escapeXml(accentColor)}" stroke-width="3" />`
        );
        parts.push(
          `<rect x="${innerPad}" y="${innerPad}" width="${width - innerPad * 2}" height="${height - innerPad * 2}" rx="15" fill="none" stroke="${escapeXml(accentColor)}" stroke-opacity="0.4" stroke-width="1.4" />`
        );
        parts.push(
          `<text x="${width / 2}" y="${Math.round(height * 0.09)}" text-anchor="middle" fill="${escapeXml(accentColor)}" font-family="Plus Jakarta Sans, Arial, sans-serif" font-size="25" font-weight="700" letter-spacing="4">${escapeXml(brandName.toUpperCase())}</text>`
        );
        parts.push(
          `<rect x="${width / 2 - 70}" y="${Math.round(height * 0.115)}" width="140" height="2" fill="${escapeXml(accentColor)}" />`
        );
        parts.push(
          `<rect x="${qrOffsetX - 18}" y="${qrOffsetY - 18}" width="${qrBoxSize + 36}" height="${qrBoxSize + 36}" rx="24" fill="none" stroke="${escapeXml(accentColor)}" stroke-opacity="0.28" stroke-width="2" />`
        );
      }

      // Data Modules
      const moduleShapes: string[] = [];
      for (let r = 0; r < matrixSize; r++) {
        for (let c = 0; c < matrixSize; c++) {
          if (isInFinderZone(r, c, matrixSize)) continue;
          if (qrMatrix.modules.get(r, c) !== 1) continue;
          const x = originX + c * cell;
          const y = originY + r * cell;
          const cx = x + cell / 2;
          const cy = y + cell / 2;
          if (isObscuredByLogo(cx, cy)) continue;

          if (moduleStyle === 'square') {
            moduleShapes.push(`<rect x="${x.toFixed(2)}" y="${y.toFixed(2)}" width="${(cell + 0.25).toFixed(2)}" height="${(cell + 0.25).toFixed(2)}" />`);
          } else if (moduleStyle === 'rounded') {
            const pad = cell * 0.07;
            moduleShapes.push(`<rect x="${(x + pad).toFixed(2)}" y="${(y + pad).toFixed(2)}" width="${(cell - pad * 2).toFixed(2)}" height="${(cell - pad * 2).toFixed(2)}" rx="${(cell * 0.3).toFixed(2)}" />`);
          } else if (moduleStyle === 'dots') {
            moduleShapes.push(`<circle cx="${cx.toFixed(2)}" cy="${cy.toFixed(2)}" r="${(cell * 0.4).toFixed(2)}" />`);
          } else if (moduleStyle === 'diamond') {
            const rad = cell * 0.47;
            moduleShapes.push(
              `<polygon points="${cx.toFixed(2)},${(cy - rad).toFixed(2)} ${(cx + rad).toFixed(2)},${cy.toFixed(2)} ${cx.toFixed(2)},${(cy + rad).toFixed(2)} ${(cx - rad).toFixed(2)},${cy.toFixed(2)}" />`
            );
          }
        }
      }
      parts.push(`<g fill="${escapeXml(moduleColor)}">${moduleShapes.join('')}</g>`);

      // Finder Eyes
      const finderOrigins = [
        { r: 0, c: 0 },
        { r: 0, c: matrixSize - 7 },
        { r: matrixSize - 7, c: 0 }
      ];
      finderOrigins.forEach(({ r, c }) => {
        const fx = originX + c * cell;
        const fy = originY + r * cell;
        const outerSize = cell * 7;
        const innerCutout = cell * 5;
        const eyeDot = cell * 3;
        const outerRadius = eyeStyle === 'circle' ? outerSize / 2 : eyeStyle === 'rounded' ? cell * 1.5 : 0;
        const midRadius = eyeStyle === 'circle' ? innerCutout / 2 : eyeStyle === 'rounded' ? cell : 0;
        const coreRadius = eyeStyle === 'circle' ? eyeDot / 2 : eyeStyle === 'rounded' ? cell * 0.75 : 0;

        parts.push(`<rect x="${fx.toFixed(2)}" y="${fy.toFixed(2)}" width="${outerSize.toFixed(2)}" height="${outerSize.toFixed(2)}" rx="${outerRadius.toFixed(2)}" fill="${escapeXml(moduleColor)}" />`);
        parts.push(`<rect x="${(fx + cell).toFixed(2)}" y="${(fy + cell).toFixed(2)}" width="${innerCutout.toFixed(2)}" height="${innerCutout.toFixed(2)}" rx="${midRadius.toFixed(2)}" fill="${escapeXml(bgColor)}" />`);
        parts.push(`<rect x="${(fx + cell * 2).toFixed(2)}" y="${(fy + cell * 2).toFixed(2)}" width="${eyeDot.toFixed(2)}" height="${eyeDot.toFixed(2)}" rx="${coreRadius.toFixed(2)}" fill="${escapeXml(accentColor)}" />`);
      });

      // Embedded Logo / Monogram
      if (embedLogo) {
        const plateSize = qrBoxSize * (logoScalePct / 100);
        const platePadding = plateSize * 0.14;
        const totalPlate = plateSize + platePadding * 2;
        const px = haloCenterX - totalPlate / 2;
        const py = haloCenterY - totalPlate / 2;
        const plateRadius =
          logoPlateShape === 'circle'
            ? totalPlate / 2
            : logoPlateShape === 'rounded'
              ? totalPlate * 0.22
              : 0;

        parts.push(
          `<rect x="${px.toFixed(2)}" y="${py.toFixed(2)}" width="${totalPlate.toFixed(2)}" height="${totalPlate.toFixed(2)}" rx="${plateRadius.toFixed(2)}" fill="${escapeXml(bgColor)}" stroke="${escapeXml(accentColor)}" stroke-width="${Math.max(2, qrBoxSize * 0.004).toFixed(2)}" />`
        );

        if (activeLogoDataUrl) {
          const clipId = `qr-logo-clip-${Date.now()}`;
          const innerR = logoPlateShape === 'circle' ? plateSize / 2 : logoPlateShape === 'rounded' ? plateSize * 0.18 : 0;
          const ix = haloCenterX - plateSize / 2;
          const iy = haloCenterY - plateSize / 2;
          parts.push(`<defs><clipPath id="${clipId}"><rect x="${ix.toFixed(2)}" y="${iy.toFixed(2)}" width="${plateSize.toFixed(2)}" height="${plateSize.toFixed(2)}" rx="${innerR.toFixed(2)}" /></clipPath></defs>`);
          parts.push(
            `<image href="${escapeXml(activeLogoDataUrl)}" x="${ix.toFixed(2)}" y="${iy.toFixed(2)}" width="${plateSize.toFixed(2)}" height="${plateSize.toFixed(2)}" preserveAspectRatio="xMidYMid meet" clip-path="url(#${clipId})" />`
          );
        } else {
          parts.push(
            `<text x="${haloCenterX.toFixed(2)}" y="${(haloCenterY + plateSize * 0.14).toFixed(2)}" text-anchor="middle" fill="${escapeXml(accentColor)}" font-family="Playfair Display, Georgia, serif" font-size="${Math.round(plateSize * 0.44)}" font-weight="700">${escapeXml(brandInitials)}</text>`
          );
        }
      }

      if (isPlacard) {
        const textStartY = qrOffsetY + qrBoxSize + height * 0.055;
        parts.push(
          `<text x="${width / 2}" y="${Math.round(textStartY)}" text-anchor="middle" fill="${escapeXml(textColor)}" font-family="Playfair Display, Georgia, serif" font-size="35" font-weight="700">${escapeXml(property.title)}</text>`
        );
        parts.push(
          `<text x="${width / 2}" y="${Math.round(textStartY + height * 0.04)}" text-anchor="middle" fill="${escapeXml(accentColor)}" font-family="Plus Jakarta Sans, Arial, sans-serif" font-size="21" font-weight="600" letter-spacing="2">${escapeXml(`${property.city}, ${property.country} · REF ${property.refNumber}`.toUpperCase())}</text>`
        );
        parts.push(
          `<text x="${width / 2}" y="${Math.round(textStartY + height * 0.084)}" text-anchor="middle" fill="${escapeXml(textColor)}" font-family="Playfair Display, Georgia, serif" font-size="33" font-weight="700">${escapeXml(displayPrice)}</text>`
        );
        if (nativePriceNote) {
          parts.push(
            `<text x="${width / 2}" y="${Math.round(textStartY + height * 0.114)}" text-anchor="middle" fill="${escapeXml(textColor)}" fill-opacity="0.72" font-family="Plus Jakarta Sans, Arial, sans-serif" font-size="18" font-weight="500">${escapeXml(nativePriceNote)}</text>`
          );
        }
        parts.push(
          `<text x="${width / 2}" y="${Math.round(height * 0.922)}" text-anchor="middle" fill="${escapeXml(accentColor)}" font-family="Plus Jakarta Sans, Arial, sans-serif" font-size="19" font-weight="700" letter-spacing="2">${escapeXml((scanCaption || 'SCAN FOR PRIVATE DOSSIER').toUpperCase())}</text>`
        );
      }

      parts.push('</svg>');
      const blob = new Blob([parts.join('\n')], { type: 'image/svg+xml;charset=utf-8' });
      const blobUrl = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.download = `${slugBase}-${printLayout}.svg`;
      link.href = blobUrl;
      link.click();
      setTimeout(() => URL.revokeObjectURL(blobUrl), 1500);
      onNotify?.('success', 'Exported crisp vector SVG for print software.');
    } catch (err) {
      console.error(err);
      onNotify?.('error', 'Failed to generate SVG export.');
    } finally {
      setExportingType(null);
    }
  };

  const handleDownloadPdf = async () => {
    setExportingType('pdf');
    try {
      const offscreen = document.createElement('canvas');
      await renderCompositeToCanvas(offscreen, 2400);
      const imgData = offscreen.toDataURL('image/png', 1.0);

      const isPlacard = printLayout === 'placard';
      // A5 portrait for placard (148x210mm) or 148x148mm square print card
      const doc = new jsPDF({
        orientation: 'portrait',
        unit: 'mm',
        format: isPlacard ? 'a5' : [150, 150]
      });
      const pageW = doc.internal.pageSize.getWidth();
      const pageH = doc.internal.pageSize.getHeight();
      doc.setFillColor(bgColor);
      doc.rect(0, 0, pageW, pageH, 'F');

      const margin = isPlacard ? 8 : 6;
      const availW = pageW - margin * 2;
      const availH = pageH - margin * 2;
      const aspect = offscreen.width / offscreen.height;
      let drawW = availW;
      let drawH = drawW / aspect;
      if (drawH > availH) {
        drawH = availH;
        drawW = drawH * aspect;
      }
      const x = (pageW - drawW) / 2;
      const y = (pageH - drawH) / 2;

      doc.addImage(imgData, 'PNG', x, y, drawW, drawH, undefined, 'FAST');
      doc.save(`${slugBase}-${printLayout}-print.pdf`);
      onNotify?.('success', 'Exported print-ready PDF placard.');
    } catch (err) {
      console.error(err);
      onNotify?.('error', 'Failed to generate PDF print sheet.');
    } finally {
      setExportingType(null);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4 overflow-y-auto"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-white dark:bg-stone-950 border border-stone-200 dark:border-stone-800 text-stone-900 dark:text-stone-100 rounded-2xl w-full max-w-6xl my-6 overflow-hidden shadow-2xl flex flex-col max-h-[92vh]"
      >
        {/* Top Bar */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-stone-200 dark:border-stone-800 bg-stone-50 dark:bg-stone-900 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-amber-600 dark:text-amber-400 shrink-0">
              <QrCode className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h3 className="font-serif text-lg font-bold tracking-tight truncate">
                Luxury Print & QR Code Studio
              </h3>
              <p className="text-xs text-stone-500 dark:text-stone-400 truncate">
                {property.title} · <span className="font-mono">{property.refNumber}</span>
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-stone-500 hover:text-stone-900 dark:text-stone-400 dark:hover:text-white hover:bg-stone-200/70 dark:hover:bg-stone-800 transition-colors cursor-pointer shrink-0"
            aria-label="Close QR Studio"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Workspace Body */}
        <div className="grid grid-cols-1 lg:grid-cols-12 flex-1 overflow-y-auto">
          {/* Left Column: Controls */}
          <div className="lg:col-span-7 p-6 space-y-6 border-b lg:border-b-0 lg:border-r border-stone-200 dark:border-stone-800 overflow-y-auto text-xs">
            {/* 1. Target Public URL & Tracking */}
            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="font-semibold uppercase tracking-wider text-[11px] text-amber-700 dark:text-amber-400">
                  1. Public Listing Destination
                </h4>
                <button
                  type="button"
                  onClick={() => handleCampaignChange(campaignTag)}
                  className="inline-flex items-center gap-1 text-[11px] text-stone-500 hover:text-stone-900 dark:text-stone-400 dark:hover:text-white cursor-pointer"
                >
                  <RefreshCw className="w-3 h-3" />
                  <span>Reset Default URL</span>
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <div className="sm:col-span-2 flex items-center gap-1.5">
                  <input
                    type="url"
                    value={targetUrl}
                    onChange={(e) => setTargetUrl(e.target.value)}
                    placeholder="https://..."
                    className="w-full bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg px-3 py-2 font-mono text-[11px] text-stone-900 dark:text-white"
                  />
                  <button
                    type="button"
                    onClick={handleCopyUrl}
                    className="px-3 py-2 rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-stone-900 hover:bg-stone-100 dark:hover:bg-stone-800 text-stone-700 dark:text-stone-200 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {copiedUrl ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiedUrl ? 'Copied' : 'Copy'}</span>
                  </button>
                </div>

                <select
                  value={campaignTag}
                  onChange={(e) => handleCampaignChange(e.target.value)}
                  className="bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg px-2.5 py-2 text-[11px] text-stone-900 dark:text-white"
                >
                  {CAMPAIGN_SOURCES.map(src => (
                    <option key={src.id} value={src.id}>{src.label}</option>
                  ))}
                </select>
              </div>
            </section>

            {/* 2. Print Material Presets */}
            <section className="space-y-3 pt-4 border-t border-stone-200 dark:border-stone-800">
              <div className="flex items-center justify-between">
                <h4 className="font-semibold uppercase tracking-wider text-[11px] text-amber-700 dark:text-amber-400 flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>2. Luxury Print Presets</span>
                </h4>
                <div className="flex items-center gap-1 bg-stone-100 dark:bg-stone-900 p-1 rounded-lg border border-stone-200 dark:border-stone-800">
                  <button
                    type="button"
                    onClick={() => setPrintLayout('placard')}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-semibold whitespace-nowrap cursor-pointer ${
                      printLayout === 'placard'
                        ? 'bg-stone-900 text-amber-300 dark:bg-amber-600 dark:text-stone-950'
                        : 'text-stone-600 dark:text-stone-400'
                    }`}
                  >
                    Print Placard
                  </button>
                  <button
                    type="button"
                    onClick={() => setPrintLayout('standalone')}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-semibold whitespace-nowrap cursor-pointer ${
                      printLayout === 'standalone'
                        ? 'bg-stone-900 text-amber-300 dark:bg-amber-600 dark:text-stone-950'
                        : 'text-stone-600 dark:text-stone-400'
                    }`}
                  >
                    Standalone QR
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                {LUXURY_PRINT_PRESETS.map(preset => {
                  const isActive = activePresetId === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => applyPreset(preset)}
                      className={`text-left p-2.5 rounded-xl border transition-all cursor-pointer ${
                        isActive
                          ? 'border-amber-500 ring-1 ring-amber-500/40 bg-amber-500/5'
                          : 'border-stone-200 dark:border-stone-800 hover:border-stone-400 dark:hover:border-stone-600'
                      }`}
                    >
                      <div className="flex items-center gap-1 mb-2">
                        <span
                          className="w-4 h-4 rounded-sm border border-black/15"
                          style={{ backgroundColor: preset.bgColor }}
                        />
                        <span
                          className="w-4 h-4 rounded-sm border border-black/15"
                          style={{ backgroundColor: preset.moduleColor }}
                        />
                        <span
                          className="w-4 h-4 rounded-sm border border-black/15"
                          style={{ backgroundColor: preset.accentColor }}
                        />
                      </div>
                      <p className="font-semibold text-[11px] text-stone-900 dark:text-white leading-tight">
                        {preset.label}
                      </p>
                      <p className="text-[10px] text-stone-500 dark:text-stone-400 mt-0.5 truncate">
                        {preset.subtitle}
                      </p>
                    </button>
                  );
                })}
              </div>

              {/* Color Swatches */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
                <div>
                  <label className="block text-[10px] font-semibold text-stone-500 dark:text-stone-400 mb-1">Paper / Backdrop</label>
                  <div className="flex items-center gap-2 bg-stone-50 dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-lg px-2 py-1.5">
                    <input
                      type="color"
                      value={bgColor}
                      onChange={(e) => {
                        setBgColor(e.target.value);
                        setActivePresetId('custom');
                      }}
                      className="w-6 h-6 rounded cursor-pointer bg-transparent border-0 p-0"
                    />
                    <span className="font-mono text-[10px] uppercase">{bgColor}</span>
                  </div>
                </div>
                <div>
                  <label className="block text-[10px] font-semibold text-stone-500 dark:text-stone-400 mb-1">QR Matrix Ink</label>
                  <div className="flex items-center gap-2 bg-stone-50 dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-lg px-2 py-1.5">
                    <input
                      type="color"
                      value={moduleColor}
                      onChange={(e) => {
                        setModuleColor(e.target.value);
                        setActivePresetId('custom');
                      }}
                      className="w-6 h-6 rounded cursor-pointer bg-transparent border-0 p-0"
                    />
                    <span className="font-mono text-[10px] uppercase">{moduleColor}</span>
                  </div>
                </div>
                <div>
                  <label className="block text-[10px] font-semibold text-stone-500 dark:text-stone-400 mb-1">Foil Accent / Eyes</label>
                  <div className="flex items-center gap-2 bg-stone-50 dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-lg px-2 py-1.5">
                    <input
                      type="color"
                      value={accentColor}
                      onChange={(e) => {
                        setAccentColor(e.target.value);
                        setActivePresetId('custom');
                      }}
                      className="w-6 h-6 rounded cursor-pointer bg-transparent border-0 p-0"
                    />
                    <span className="font-mono text-[10px] uppercase">{accentColor}</span>
                  </div>
                </div>
                <div>
                  <label className="block text-[10px] font-semibold text-stone-500 dark:text-stone-400 mb-1">Print Typography</label>
                  <div className="flex items-center gap-2 bg-stone-50 dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-lg px-2 py-1.5">
                    <input
                      type="color"
                      value={textColor}
                      onChange={(e) => {
                        setTextColor(e.target.value);
                        setActivePresetId('custom');
                      }}
                      className="w-6 h-6 rounded cursor-pointer bg-transparent border-0 p-0"
                    />
                    <span className="font-mono text-[10px] uppercase">{textColor}</span>
                  </div>
                </div>
              </div>
            </section>

            {/* 3. Brand Logo & Emblem */}
            <section className="space-y-3 pt-4 border-t border-stone-200 dark:border-stone-800">
              <div className="flex items-center justify-between">
                <h4 className="font-semibold uppercase tracking-wider text-[11px] text-amber-700 dark:text-amber-400 flex items-center gap-1.5">
                  <ImageIcon className="w-3.5 h-3.5" />
                  <span>3. Brand Logo & Emblem</span>
                </h4>
                <label className="inline-flex items-center gap-2 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={embedLogo}
                    onChange={(e) => setEmbedLogo(e.target.checked)}
                    className="accent-amber-600 rounded"
                  />
                  <span className="font-semibold text-stone-700 dark:text-stone-200">
                    Embed Center Mark (Enforces H-Level ECC)
                  </span>
                </label>
              </div>

              {embedLogo && (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 bg-stone-50 dark:bg-stone-900/70 border border-stone-200 dark:border-stone-800 rounded-xl p-3.5">
                  <div className="space-y-1.5">
                    <label className="block text-[10px] font-semibold text-stone-500 dark:text-stone-400 uppercase">Mark Source</label>
                    <div className="flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        onClick={() => setLogoSource('brand')}
                        disabled={!safeBrandLogoDataUrl}
                        className={`px-2.5 py-1 rounded-md text-[11px] font-semibold border cursor-pointer disabled:opacity-40 ${
                          logoSource === 'brand'
                            ? 'bg-amber-600 text-stone-950 border-amber-500'
                            : 'bg-white dark:bg-stone-950 border-stone-300 dark:border-stone-700 text-stone-700 dark:text-stone-300'
                        }`}
                      >
                        Company Logo
                      </button>
                      <button
                        type="button"
                        onClick={() => setLogoSource('monogram')}
                        className={`px-2.5 py-1 rounded-md text-[11px] font-semibold border cursor-pointer ${
                          logoSource === 'monogram'
                            ? 'bg-amber-600 text-stone-950 border-amber-500'
                            : 'bg-white dark:bg-stone-950 border-stone-300 dark:border-stone-700 text-stone-700 dark:text-stone-300'
                        }`}
                      >
                        Monogram ({brandInitials})
                      </button>
                      <label className="px-2.5 py-1 rounded-md text-[11px] font-semibold border bg-white dark:bg-stone-950 border-stone-300 dark:border-stone-700 text-stone-700 dark:text-stone-300 hover:border-amber-500 cursor-pointer inline-flex items-center gap-1">
                        <Upload className="w-3 h-3" />
                        <span>Upload</span>
                        <input
                          type="file"
                          accept="image/png,image/jpeg,image/webp,image/svg+xml"
                          onChange={handleCustomLogoUpload}
                          className="hidden"
                        />
                      </label>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label className="block text-[10px] font-semibold text-stone-500 dark:text-stone-400 uppercase">
                      Backing Plate Shape
                    </label>
                    <div className="flex gap-1.5">
                      {(['rounded', 'circle', 'square'] as LogoPlateShape[]).map(shape => (
                        <button
                          key={shape}
                          type="button"
                          onClick={() => setLogoPlateShape(shape)}
                          className={`px-2.5 py-1 rounded-md text-[11px] font-semibold capitalize border cursor-pointer ${
                            logoPlateShape === shape
                              ? 'bg-stone-900 text-amber-300 dark:bg-amber-600 dark:text-stone-950 border-amber-500'
                              : 'bg-white dark:bg-stone-950 border-stone-300 dark:border-stone-700 text-stone-700 dark:text-stone-300'
                          }`}
                        >
                          {shape}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex justify-between text-[10px] font-semibold text-stone-500 dark:text-stone-400 uppercase">
                      <span>Emblem Scale</span>
                      <span className="font-mono tabular-nums">{logoScalePct}%</span>
                    </div>
                    <input
                      type="range"
                      min={14}
                      max={24}
                      value={logoScalePct}
                      onChange={(e) => setLogoScalePct(Number(e.target.value))}
                      className="w-full accent-amber-600 cursor-pointer"
                    />
                  </div>
                </div>
              )}
            </section>

            {/* 4. Geometry & Print Specs */}
            <section className="space-y-3 pt-4 border-t border-stone-200 dark:border-stone-800">
              <h4 className="font-semibold uppercase tracking-wider text-[11px] text-amber-700 dark:text-amber-400 flex items-center gap-1.5">
                <Layers className="w-3.5 h-3.5" />
                <span>4. Geometry, Quiet Zone & Print Specs</span>
              </h4>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[10px] font-semibold text-stone-500 dark:text-stone-400 uppercase mb-1">Module Geometry</label>
                  <div className="grid grid-cols-4 gap-1">
                    {(['square', 'rounded', 'dots', 'diamond'] as ModuleStyle[]).map(style => (
                      <button
                        key={style}
                        type="button"
                        onClick={() => setModuleStyle(style)}
                        className={`px-2 py-1.5 rounded-lg border text-[11px] font-semibold capitalize cursor-pointer ${
                          moduleStyle === style
                            ? 'bg-stone-900 text-amber-300 dark:bg-amber-600 dark:text-stone-950 border-amber-500'
                            : 'bg-stone-50 dark:bg-stone-900 border-stone-200 dark:border-stone-800 text-stone-700 dark:text-stone-300'
                        }`}
                      >
                        {style}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block text-[10px] font-semibold text-stone-500 dark:text-stone-400 uppercase mb-1">Finder Eye Frame</label>
                  <div className="grid grid-cols-3 gap-1">
                    {(['square', 'rounded', 'circle'] as EyeStyle[]).map(eye => (
                      <button
                        key={eye}
                        type="button"
                        onClick={() => setEyeStyle(eye)}
                        className={`px-2 py-1.5 rounded-lg border text-[11px] font-semibold capitalize cursor-pointer ${
                          eyeStyle === eye
                            ? 'bg-stone-900 text-amber-300 dark:bg-amber-600 dark:text-stone-950 border-amber-500'
                            : 'bg-stone-50 dark:bg-stone-900 border-stone-200 dark:border-stone-800 text-stone-700 dark:text-stone-300'
                        }`}
                      >
                        {eye}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <div className="flex justify-between text-[10px] font-semibold text-stone-500 dark:text-stone-400 uppercase mb-1">
                    <span>Quiet Zone Margin</span>
                    <span className="font-mono tabular-nums">{quietZone} modules</span>
                  </div>
                  <input
                    type="range"
                    min={2}
                    max={6}
                    value={quietZone}
                    onChange={(e) => setQuietZone(Number(e.target.value))}
                    className="w-full accent-amber-600 cursor-pointer"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[10px] font-semibold text-stone-500 dark:text-stone-400 uppercase mb-1">PNG Export DPI Size</label>
                    <select
                      value={exportResolution}
                      onChange={(e) => setExportResolution(Number(e.target.value))}
                      className="w-full bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg px-2 py-1.5 text-[11px] text-stone-900 dark:text-white font-mono"
                    >
                      <option value={1024}>1024px (Web)</option>
                      <option value={2048}>2048px (Brochure)</option>
                      <option value={3072}>3072px (Signboard 300DPI)</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-[10px] font-semibold text-stone-500 dark:text-stone-400 uppercase mb-1">Error Correction</label>
                    <select
                      value={effectiveErrorLevel}
                      disabled={embedLogo}
                      onChange={(e) => setErrorLevel(e.target.value as 'M' | 'Q' | 'H')}
                      className="w-full bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg px-2 py-1.5 text-[11px] text-stone-900 dark:text-white disabled:opacity-60"
                    >
                      <option value="M">Medium (15%)</option>
                      <option value="Q">Quartile (25%)</option>
                      <option value="H">High (30% Print)</option>
                    </select>
                  </div>
                </div>

                {printLayout === 'placard' && (
                  <div className="sm:col-span-2">
                    <label className="block text-[10px] font-semibold text-stone-500 dark:text-stone-400 uppercase mb-1">Placard Footer Call-to-Action</label>
                    <input
                      type="text"
                      maxLength={60}
                      value={scanCaption}
                      onChange={(e) => setScanCaption(e.target.value)}
                      placeholder="SCAN FOR PRIVATE DOSSIER & VIEWING"
                      className="w-full bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg px-3 py-1.5 text-[11px] text-stone-900 dark:text-white"
                    />
                  </div>
                )}
              </div>
            </section>
          </div>

          {/* Right Column: Live Print Material Preview & Exports */}
          <div className="lg:col-span-5 p-6 bg-stone-100/80 dark:bg-stone-900/50 flex flex-col justify-between gap-5">
            <div className="space-y-2">
              <div className="flex items-center justify-between text-[11px] text-stone-500 dark:text-stone-400">
                <span className="font-semibold uppercase tracking-wider">Live Print Material Proof</span>
                <span className="font-mono tabular-nums">ECC Level {effectiveErrorLevel}</span>
              </div>

              <div className="flex items-center justify-center rounded-2xl border border-stone-200 dark:border-stone-800 bg-stone-200/70 dark:bg-stone-950/70 p-4 sm:p-6 min-h-[340px]">
                <canvas
                  ref={previewCanvasRef}
                  className="max-w-full max-h-[400px] w-auto h-auto rounded-lg shadow-2xl border border-black/10"
                />
              </div>
            </div>

            {/* Export Action Suite */}
            <div className="space-y-2.5 pt-3 border-t border-stone-200 dark:border-stone-800">
              <p className="text-[11px] text-stone-500 dark:text-stone-400">
                Export vector or high-resolution assets for brochures, gallery placards, and site signage.
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <button
                  type="button"
                  disabled={!!exportingType}
                  onClick={handleDownloadPng}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-500 text-stone-950 font-bold text-xs whitespace-nowrap cursor-pointer disabled:opacity-50"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>{exportingType === 'png' ? 'Exporting...' : 'Print PNG'}</span>
                </button>

                <button
                  type="button"
                  disabled={!!exportingType}
                  onClick={handleDownloadSvg}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl bg-stone-900 hover:bg-stone-800 dark:bg-stone-800 dark:hover:bg-stone-700 text-white font-semibold text-xs whitespace-nowrap cursor-pointer disabled:opacity-50"
                >
                  <QrCode className="w-3.5 h-3.5" />
                  <span>{exportingType === 'svg' ? 'Building...' : 'Vector SVG'}</span>
                </button>

                <button
                  type="button"
                  disabled={!!exportingType}
                  onClick={handleDownloadPdf}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950 hover:bg-stone-50 dark:hover:bg-stone-900 text-stone-900 dark:text-white font-semibold text-xs whitespace-nowrap cursor-pointer disabled:opacity-50"
                >
                  <FileText className="w-3.5 h-3.5" />
                  <span>{exportingType === 'pdf' ? 'Saving...' : 'Print PDF'}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
