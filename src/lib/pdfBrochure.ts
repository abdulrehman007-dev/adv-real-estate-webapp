import { jsPDF } from 'jspdf';
import QRCode from 'qrcode';
import { api } from './api.ts';
import type { Property, CompanySettings } from '../types/index.ts';

interface LoadedImage {
  dataUrl: string;
  width: number;
  height: number;
  format: 'JPEG' | 'PNG' | 'WEBP';
}

interface BrochureAgent {
  id?: string;
  name: string;
  email?: string;
  phone?: string;
  whatsappNumber?: string;
  designation?: string;
  avatarUrl?: string;
  languagesSpoken?: string[];
}

interface GenerateBrochureParams {
  property: Property;
  agent?: BrochureAgent | null;
  company: CompanySettings | null;
  customizerBranding?: {
    brandName?: string;
    logoUrl?: string;
    tagline?: string;
  };
  formattedDisplayPrice: string;
  formattedOriginalPrice: string;
  formattedInternalArea: string;
  formattedLandArea: string;
  displayCurrency: string;
  documentKind?: 'brochure' | 'dossier';
}

function normalizeImageDataUrl(dataUrl: string): Promise<LoadedImage | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        // Convert WebP or arbitrary raster formats onto a clean JPEG canvas for guaranteed jsPDF compatibility
        const canvas = document.createElement('canvas');
        const maxDim = 1400;
        let w = img.naturalWidth || 800;
        let h = img.naturalHeight || 600;
        if (w > maxDim || h > maxDim) {
          const ratio = Math.min(maxDim / w, maxDim / h);
          w = Math.round(w * ratio);
          h = Math.round(h * ratio);
        }
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(null);
          return;
        }
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, w, h);
        ctx.drawImage(img, 0, 0, w, h);
        const jpegUrl = canvas.toDataURL('image/jpeg', 0.88);
        resolve({ dataUrl: jpegUrl, width: w, height: h, format: 'JPEG' });
      } catch {
        resolve(null);
      }
    };
    img.onerror = () => resolve(null);
    img.src = dataUrl;
  });
}

async function loadSafeImage(url?: string): Promise<LoadedImage | null> {
  if (!url || !url.trim()) return null;
  try {
    if (url.startsWith('data:image/')) {
      return await normalizeImageDataUrl(url);
    }
    const res = await api.getImageBase64(url);
    if (!res?.dataUrl) return null;
    return await normalizeImageDataUrl(res.dataUrl);
  } catch {
    return null;
  }
}

function fitRect(imgW: number, imgH: number, boxW: number, boxH: number) {
  const ratio = Math.min(boxW / imgW, boxH / imgH);
  const w = imgW * ratio;
  const h = imgH * ratio;
  return {
    w,
    h,
    offsetX: (boxW - w) / 2,
    offsetY: (boxH - h) / 2
  };
}

export async function generatePropertyBrochurePdf(params: GenerateBrochureParams): Promise<string> {
  const {
    property,
    agent,
    company,
    customizerBranding,
    formattedDisplayPrice,
    formattedOriginalPrice,
    formattedInternalArea,
    formattedLandArea,
    displayCurrency,
    documentKind = 'brochure'
  } = params;

  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageW = doc.internal.pageSize.getWidth(); // 210
  const pageH = doc.internal.pageSize.getHeight(); // 297
  const margin = 16;
  const contentW = pageW - margin * 2;

  const companyName = customizerBranding?.brandName || company?.companyName || 'Global Real Estate Brokerage';
  const companyTagline = customizerBranding?.tagline || company?.brandTagline || '';
  const companyLogoUrl = customizerBranding?.logoUrl || company?.logoUrl;
  const companyEmail = company?.email || '';
  const companyPhone = company?.phone || '';
  const companyAddress = company?.officeAddress || '';
  const companyWebsite = company?.websiteUrl || window.location.origin;

  const propertyUrl = `${window.location.origin}/properties/${property.slug || property.id}`;

  // Preload QR Code, Logo, Property Images, and Agent Avatar in parallel
  const allImages = property.images || [];
  const mainImgObj = allImages.find(i => i.isMain) || allImages[0];
  const extraImgs = allImages.filter(i => i.url !== mainImgObj?.url);

  const [qrDataUrl, logoImg, heroImg, agentImg, ...galleryImgs] = await Promise.all([
    QRCode.toDataURL(propertyUrl, { width: 220, margin: 1, color: { dark: '#171717', light: '#ffffff' } }).catch(() => ''),
    loadSafeImage(companyLogoUrl),
    loadSafeImage(mainImgObj?.url),
    loadSafeImage(agent?.avatarUrl),
    ...extraImgs.slice(0, 8).map(img => loadSafeImage(img.url))
  ]);

  const drawHeaderFooter = (pageNum: number, totalPages?: number) => {
    // Top subtle rule
    doc.setDrawColor(193, 137, 65);
    doc.setLineWidth(0.5);
    doc.line(margin, 12, pageW - margin, 12);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(60, 56, 52);
    doc.text(companyName.toUpperCase(), margin, 9.5);

    doc.setFont('helvetica', 'normal');
    doc.setTextColor(120, 113, 108);
    doc.text(`REF: ${property.refNumber}`, pageW - margin, 9.5, { align: 'right' });

    // Bottom footer rule
    doc.setDrawColor(231, 229, 228);
    doc.setLineWidth(0.3);
    doc.line(margin, pageH - 14, pageW - margin, pageH - 14);

    doc.setFontSize(7.5);
    doc.setTextColor(120, 113, 108);
    const footerLeft = [companyName, companyWebsite, companyPhone].filter(Boolean).join('  •  ');
    doc.text(footerLeft.slice(0, 90), margin, pageH - 8.5);
    const pageLabel = totalPages ? `Page ${pageNum} of ${totalPages}` : `Page ${pageNum}`;
    doc.text(pageLabel, pageW - margin, pageH - 8.5, { align: 'right' });
  };

  let y = 18;

  // --- PAGE 1: BRANDING + HERO + KEY OVERVIEW ---
  if (logoImg) {
    const fitted = fitRect(logoImg.width, logoImg.height, 26, 14);
    doc.addImage(logoImg.dataUrl, logoImg.format, margin, y, fitted.w, fitted.h);
  }
  const titleX = logoImg ? margin + 30 : margin;
  doc.setFont('times', 'bold');
  doc.setFontSize(15);
  doc.setTextColor(23, 23, 23);
  doc.text(companyName, titleX, y + 6);
  if (companyTagline) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(167, 110, 51);
    doc.text(companyTagline, titleX, y + 11.5);
  }

  y += 19;

  // Property Category + Status Badge Row (dynamically sized with safe clearance before 22pt title)
  const catLabel = (property.category || property.listingType || 'Property').replace(/_/g, ' ').toUpperCase();
  const txLabel = (property.transactionType || property.listingType || 'Sale').toUpperCase();
  const prefixLabel = documentKind === 'dossier' ? 'SALES DOSSIER  •  ' : '';
  const badgeText = `${prefixLabel}${txLabel}  •  ${catLabel}`;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  const badgeW = Math.max(38, Math.min(92, doc.getTextWidth(badgeText) + 10));
  const badgeH = 7;

  doc.setFillColor(23, 23, 23);
  doc.roundedRect(margin, y, badgeW, badgeH, 1.5, 1.5, 'F');
  doc.setTextColor(252, 211, 77);
  doc.text(badgeText, margin + badgeW / 2, y + 4.7, { align: 'center', maxWidth: badgeW - 6 });

  const metaText = `Reference: ${property.refNumber}   |   Status: ${(property.availabilityStatus || property.status).replace(/_/g, ' ').toUpperCase()}`;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(120, 113, 108);
  const metaWidth = doc.getTextWidth(metaText);
  if (margin + badgeW + 6 + metaWidth <= pageW - margin) {
    doc.text(metaText, margin + badgeW + 6, y + 4.7);
    y += badgeH + 13;
  } else {
    y += badgeH + 6;
    doc.text(metaText, margin, y);
    y += 12;
  }

  // Property Title (baseline positioned with ample clearance below badge pill)
  doc.setFont('times', 'bold');
  doc.setFontSize(22);
  doc.setTextColor(12, 10, 9);
  const titleLines = doc.splitTextToSize(property.title, contentW);
  doc.text(titleLines, margin, y);
  y += titleLines.length * 8.5 + 2;

  // Location & Address (obeys server-side privacy authorization)
  const isConfidentialRestricted = Boolean(property.hideExactAddress && !property.exactLocationDisclosed);
  const publicLoc =
    property.publicLocality ||
    `${property.approximateLocation || property.city}, ${property.region}, ${property.country}`;
  const locationText = isConfidentialRestricted
    ? `${publicLoc} (Confidential Address)`
    : property.hideExactAddress
      ? `${property.address}, ${property.city}, ${property.region}, ${property.country} (Authorized View — Masked Publicly)`
      : `${property.address}, ${property.city}, ${property.region}, ${property.country}`;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(87, 83, 78);
  const locLines = doc.splitTextToSize(locationText, contentW);
  doc.text(locLines, margin, y);
  y += locLines.length * 5 + 4;

  // Price Banner Card
  doc.setFillColor(251, 248, 240);
  doc.setDrawColor(235, 217, 184);
  doc.roundedRect(margin, y, contentW, 18, 2, 2, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(133, 83, 43);
  doc.text(`ASKING PRICE (${displayCurrency})`, margin + 5, y + 5.5);

  doc.setFont('times', 'bold');
  doc.setFontSize(16);
  doc.setTextColor(23, 23, 23);
  doc.text(formattedDisplayPrice, margin + 5, y + 13);

  const origCurrency = property.originalCurrency || property.currency || 'USD';
  if (origCurrency.toUpperCase() !== displayCurrency.toUpperCase()) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(87, 83, 78);
    doc.text(`Original Listing Currency: ${formattedOriginalPrice} (${origCurrency})`, pageW - margin - 5, y + 12.5, { align: 'right' });
  }
  y += 23;

  // Main Hero Photograph
  const heroBoxH = 92;
  if (heroImg) {
    doc.setFillColor(245, 245, 244);
    doc.roundedRect(margin, y, contentW, heroBoxH, 2, 2, 'F');
    const fitted = fitRect(heroImg.width, heroImg.height, contentW, heroBoxH);
    doc.addImage(heroImg.dataUrl, heroImg.format, margin + fitted.offsetX, y + fitted.offsetY, fitted.w, fitted.h);
  } else {
    doc.setFillColor(245, 245, 244);
    doc.roundedRect(margin, y, contentW, heroBoxH, 2, 2, 'F');
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10);
    doc.setTextColor(168, 162, 158);
    doc.text('Main property photograph unavailable', margin + contentW / 2, y + heroBoxH / 2, { align: 'center' });
  }
  y += heroBoxH + 7;

  // Specifications Grid
  const specs = [
    { label: 'BEDROOMS', value: property.bedrooms ? String(property.bedrooms) : '—' },
    { label: 'BATHROOMS', value: property.bathrooms ? String(property.bathrooms) : '—' },
    { label: 'PARKING', value: property.parkingSpaces ? String(property.parkingSpaces) : '—' },
    { label: 'INTERNAL AREA', value: property.propertySize ? formattedInternalArea : '—' },
    { label: 'LAND AREA', value: property.landSize ? formattedLandArea : 'N/A' },
    { label: 'CONDITION', value: (property.condition || 'Excellent').replace(/_/g, ' ').toUpperCase() }
  ];

  const colW = contentW / 3;
  specs.forEach((sp, idx) => {
    const col = idx % 3;
    const row = Math.floor(idx / 3);
    const sx = margin + col * colW;
    const sy = y + row * 17;
    doc.setFillColor(250, 250, 249);
    doc.setDrawColor(231, 229, 228);
    doc.roundedRect(sx + 1, sy, colW - 2, 14.5, 1.5, 1.5, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7);
    doc.setTextColor(120, 113, 108);
    doc.text(sp.label, sx + 4, sy + 5);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(28, 25, 23);
    doc.text(sp.value, sx + 4, sy + 11);
  });

  // --- PAGE 2+: COMPLETE DESCRIPTION, SPECIFICATIONS, AMENITIES & MAP ---
  doc.addPage();
  y = 20;

  const ensureSpace = (neededMm: number) => {
    if (y + neededMm > pageH - 22) {
      doc.addPage();
      y = 20;
    }
  };

  doc.setFont('times', 'bold');
  doc.setFontSize(15);
  doc.setTextColor(23, 23, 23);
  doc.text('Property Overview & Full Description', margin, y);
  y += 3;
  doc.setDrawColor(193, 137, 65);
  doc.line(margin, y, margin + 45, y);
  y += 6;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(50, 48, 46);
  const fullDesc = property.description || 'Detailed description available upon request.';
  const descLines: string[] = doc.splitTextToSize(fullDesc, contentW);
  for (const line of descLines) {
    ensureSpace(6);
    doc.text(line, margin, y);
    y += 5.2;
  }
  y += 6;

  // Additional Specifications if present
  const showExactCoords = Boolean(
    property.coordinates &&
      (!property.hideExactAddress || property.exactLocationDisclosed)
  );
  const privacySpecRow: [string, string] | null = isConfidentialRestricted
    ? [
        'Location Privacy',
        property.publicPinAvailable === false
          ? 'Locality Only (Map Pin Withheld)'
          : 'Protected Neighborhood Enclave (~1.2 km radius)'
      ]
    : property.hideExactAddress
      ? ['Location Privacy', 'Confidential Listing (Exact Coordinates Authorized)']
      : null;

  const specEntries = [
    ['Property Type', (property.category || property.listingType).replace(/_/g, ' ')],
    ['Transaction Type', (property.transactionType || property.listingType).toUpperCase()],
    ['Year Built', property.yearBuilt ? String(property.yearBuilt) : ''],
    ...(privacySpecRow ? [privacySpecRow] : []),
    [
      'Coordinates',
      showExactCoords && property.coordinates
        ? `${property.coordinates.lat.toFixed(5)}, ${property.coordinates.lng.toFixed(5)}`
        : ''
    ],
    ...Object.entries(property.specifications || {})
  ].filter(([, val]) => Boolean(val));

  if (specEntries.length > 0) {
    ensureSpace(24);
    doc.setFont('times', 'bold');
    doc.setFontSize(13);
    doc.setTextColor(23, 23, 23);
    doc.text('Additional Specifications & Location', margin, y);
    y += 6;

    specEntries.forEach(([k, v]) => {
      ensureSpace(8);
      doc.setFillColor(250, 250, 249);
      doc.rect(margin, y - 4, contentW, 7, 'F');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.5);
      doc.setTextColor(87, 83, 78);
      doc.text(String(k), margin + 3, y);
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(23, 23, 23);
      doc.text(String(v), margin + 65, y);
      y += 7.5;
    });
    y += 5;
  }

  // Features & Amenities
  if (property.features && property.features.length > 0) {
    ensureSpace(24);
    doc.setFont('times', 'bold');
    doc.setFontSize(13);
    doc.setTextColor(23, 23, 23);
    doc.text('Features & Curated Amenities', margin, y);
    y += 6;

    const halfW = (contentW - 6) / 2;
    property.features.forEach((feat, idx) => {
      const col = idx % 2;
      if (col === 0) ensureSpace(7);
      const fx = margin + col * (halfW + 6);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9);
      doc.setTextColor(50, 48, 46);
      doc.text(`•  ${feat}`, fx, y);
      if (col === 1 || idx === property.features.length - 1) {
        y += 6;
      }
    });
    y += 6;
  }

  // Additional Property Images Gallery
  const validGallery = galleryImgs
    .map((img, i) => (img ? { img, caption: extraImgs[i]?.caption || '' } : null))
    .filter(Boolean) as Array<{ img: LoadedImage; caption: string }>;

  if (validGallery.length > 0) {
    ensureSpace(75);
    doc.setFont('times', 'bold');
    doc.setFontSize(13);
    doc.setTextColor(23, 23, 23);
    doc.text('Architectural Gallery', margin, y);
    y += 6;

    const cellW = (contentW - 6) / 2;
    const cellH = 56;
    for (let i = 0; i < validGallery.length; i += 2) {
      ensureSpace(cellH + 14);
      for (let c = 0; c < 2 && i + c < validGallery.length; c++) {
        const entry = validGallery[i + c];
        const gx = margin + c * (cellW + 6);
        doc.setFillColor(245, 245, 244);
        doc.roundedRect(gx, y, cellW, cellH, 1.5, 1.5, 'F');
        const fitted = fitRect(entry.img.width, entry.img.height, cellW, cellH);
        doc.addImage(entry.img.dataUrl, entry.img.format, gx + fitted.offsetX, y + fitted.offsetY, fitted.w, fitted.h);
        if (entry.caption) {
          doc.setFont('helvetica', 'normal');
          doc.setFontSize(7.5);
          doc.setTextColor(120, 113, 108);
          doc.text(entry.caption.slice(0, 48), gx, y + cellH + 4.5);
        }
      }
      y += cellH + 10;
    }
  }

  // --- AGENT CONTACT & QR CODE BLOCK ---
  ensureSpace(64);
  y += 4;
  doc.setFillColor(23, 23, 23);
  doc.roundedRect(margin, y, contentW, 56, 3, 3, 'F');

  const cardInnerY = y + 8;
  let infoStartX = margin + 8;

  if (agentImg) {
    const fitted = fitRect(agentImg.width, agentImg.height, 26, 32);
    doc.addImage(agentImg.dataUrl, agentImg.format, margin + 7 + fitted.offsetX, cardInnerY + fitted.offsetY, fitted.w, fitted.h);
    infoStartX = margin + 38;
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(217, 154, 78);
  doc.text(agent ? 'PRIVATE ADVISORY REPRESENTATIVE' : 'COMPANY ADVISORY DESK', infoStartX, cardInnerY + 3);

  doc.setFont('times', 'bold');
  doc.setFontSize(13);
  doc.setTextColor(255, 255, 255);
  doc.text(agent?.name || companyName, infoStartX, cardInnerY + 10);

  if (agent?.designation) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(214, 211, 209);
    doc.text(agent.designation, infoStartX, cardInnerY + 15.5);
  }

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(245, 245, 244);
  let contactY = cardInnerY + 23;
  const tel = agent?.phone || companyPhone;
  const wa = agent?.whatsappNumber || company?.whatsappNumber;
  const mail = agent?.email || companyEmail;

  if (tel) {
    doc.text(`Telephone: ${tel}`, infoStartX, contactY);
    contactY += 5;
  }
  if (wa) {
    doc.text(`WhatsApp: ${wa}`, infoStartX, contactY);
    contactY += 5;
  }
  if (mail) {
    doc.text(`Email: ${mail}`, infoStartX, contactY);
    contactY += 5;
  }
  if (companyAddress) {
    doc.setFontSize(7.5);
    doc.setTextColor(168, 162, 158);
    doc.text(`${companyName}  •  ${companyAddress}`.slice(0, 68), infoStartX, cardInnerY + 42);
  }

  // QR Code on right side
  if (qrDataUrl) {
    const qrX = pageW - margin - 38;
    const qrY = y + 7;
    doc.setFillColor(255, 255, 255);
    doc.roundedRect(qrX - 1.5, qrY - 1.5, 33, 33, 1.5, 1.5, 'F');
    doc.addImage(qrDataUrl, 'PNG', qrX, qrY, 30, 30);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.8);
    doc.setTextColor(214, 211, 209);
    doc.text('Scan for Online Listing', qrX + 15, qrY + 36, { align: 'center' });
  }

  // Apply consistent headers & footers across all generated pages
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    drawHeaderFooter(p, totalPages);
  }

  const safeRef = (property.refNumber || property.id).replace(/[^a-zA-Z0-9-_]/g, '');
  const safeSlug = (property.slug || 'property').replace(/[^a-zA-Z0-9-_]/g, '').slice(0, 40);
  const filePrefix = documentKind === 'dossier' ? 'SalesDossier' : 'Brochure';
  const filename = `${filePrefix}-${safeRef}-${safeSlug}.pdf`;
  doc.save(filename);
  return filename;
}
