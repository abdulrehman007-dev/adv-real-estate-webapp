import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import {
  Bed,
  Bath,
  Car,
  Maximize2,
  MapPin,
  Calendar,
  Clock,
  Shield,
  Video,
  CheckCircle,
  Phone,
  Mail,
  MessageSquare,
  ArrowLeft,
  Send,
  FileDown,
  Heart,
  FileText,
  User as UserIcon,
  ExternalLink,
  Sparkles,
  Bell,
  BellOff,
  TrendingDown,
  Copy,
  Check
} from 'lucide-react';
import { api } from '../lib/api.ts';
import { useCompany } from '../context/CompanyContext.tsx';
import { useCustomizer } from '../context/CustomizerContext.tsx';
import { useAuth } from '../context/AuthContext.tsx';
import { PropertyCard } from '../components/PropertyCard.tsx';
import { PropertyMap } from '../components/PropertyMap.tsx';
import { PropertyVirtualTour } from '../components/PropertyVirtualTour.tsx';
import { PropertyShareWidget } from '../components/PropertyShareWidget.tsx';
import { PropertyConciergePanel } from '../components/PropertyConciergePanel.tsx';
import { PropertyPriceTrendsChart } from '../components/PropertyPriceTrendsChart.tsx';
import { PropertyHistoryTimeline } from '../components/PropertyHistoryTimeline.tsx';
import { ScrollReveal } from '../components/ScrollReveal.tsx';
import { generatePropertyBrochurePdf } from '../lib/pdfBrochure.ts';
import { applySeoMetadata } from '../lib/seoMeta.ts';
import { getCategoryLabel, getTransactionLabel } from '../lib/propertyConstants.ts';
import type { Property } from '../types/index.ts';

interface PropertyDetailPageProps {
  idOrSlug: string;
  navigate: (path: string) => void;
  openLoginModal?: () => void;
}

export const PropertyDetailPage: React.FC<PropertyDetailPageProps> = ({ idOrSlug, navigate, openLoginModal }) => {
  const {
    settings,
    formatPrice,
    formatOriginalPrice,
    formatArea,
    selectedCurrency,
    getWhatsAppChatUrl,
    propertyCategories,
    t
  } = useCompany();
  const { user, savedPropertyIds, toggleSavedProperty } = useAuth();
  const { customizer } = useCustomizer();

  const [property, setProperty] = useState<Property | null>(null);
  const [agent, setAgent] = useState<any>(null);
  const [related, setRelated] = useState<Property[]>([]);
  const [activeImageIndex, setActiveImageIndex] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // PDF Brochure Generation State
  const [generatingPdf, setGeneratingPdf] = useState(false);
  const [pdfFeedback, setPdfFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Price Drop Alert State
  const [priceAlertSubscribed, setPriceAlertSubscribed] = useState(false);
  const [priceAlertId, setPriceAlertId] = useState<string | null>(null);
  const [priceAlertSmtpConfigured, setPriceAlertSmtpConfigured] = useState(false);
  const [togglingAlert, setTogglingAlert] = useState(false);
  const [alertFeedback, setAlertFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // AI Quick Summary State
  const [quickSummary, setQuickSummary] = useState<string | null>(null);
  const [generatingSummary, setGeneratingSummary] = useState(false);
  const [summaryError, setSummaryError] = useState('');
  const [copiedSummary, setCopiedSummary] = useState(false);

  // Inquiry Form State
  const [inquiryName, setInquiryName] = useState(user?.name || '');
  const [inquiryEmail, setInquiryEmail] = useState(user?.email || '');
  const [inquiryPhone, setInquiryPhone] = useState(user?.phone || '');
  const [preferredContact, setPreferredContact] = useState<'phone' | 'email' | 'whatsapp'>('email');
  const [inquiryType, setInquiryType] = useState<'property_inquiry' | 'viewing_request'>('property_inquiry');
  const [inquiryMessage, setInquiryMessage] = useState('I would like to receive more details and arrange a private viewing.');
  const [consentGiven, setConsentGiven] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [inquiryError, setInquiryError] = useState('');
  const [submittedSuccess, setSubmittedSuccess] = useState(false);
  const [notificationInfo, setNotificationInfo] = useState<any>(null);

  // Quick Viewing Booking Modal State
  const [bookingModalOpen, setBookingModalOpen] = useState(false);
  const [bookingDate, setBookingDate] = useState('');
  const [bookingTime, setBookingTime] = useState('10:00');
  const [bookingType, setBookingType] = useState<'in_person' | 'video_tour' | 'private_charter'>('in_person');
  const [bookingNotes, setBookingNotes] = useState('');
  const [bookingSubmitting, setBookingSubmitting] = useState(false);
  const [bookingSuccess, setBookingSuccess] = useState('');
  const [bookingError, setBookingError] = useState('');

  useEffect(() => {
    const fetchDetail = async () => {
      setLoading(true);
      setError('');
      setQuickSummary(null);
      setSummaryError('');
      setAlertFeedback(null);
      try {
        const res = await api.getProperty(idOrSlug);
        setProperty(res.property);
        setAgent(res.agent || null);
        setRelated(res.related || []);
        setActiveImageIndex(0);
      } catch (err: any) {
        setError(err.message || 'Property not found');
      } finally {
        setLoading(false);
      }
    };
    fetchDetail();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [idOrSlug]);

  useEffect(() => {
    if (!property) return;
    const brandName = customizer?.brandName || settings?.companyName || 'Global Real Estate';
    const seoLocality = property.hideExactAddress
      ? `${property.approximateLocation || property.city}, ${property.country}`
      : `${property.city}, ${property.country}`;
    const fallbackTitle = `${property.title} | ${seoLocality} — ${brandName}`;
    const fallbackDesc = (property.description || '').slice(0, 160);
    applySeoMetadata({
      title: property.seoTitle || fallbackTitle,
      description: property.seoDescription || fallbackDesc,
      keywords: property.seoKeywords || `${property.title}, ${seoLocality}, ${property.category || 'real estate'}`,
      ogTitle: property.ogTitle || property.seoTitle || `${property.title} — ${seoLocality}`,
      ogDescription: property.ogDescription || property.seoDescription || fallbackDesc,
      ogImage: property.ogImage || property.images?.[0]?.url,
      ogType: property.ogType || 'article',
      canonicalUrl: property.canonicalUrl || `/properties/${property.slug || property.id}`,
      siteName: brandName
    });
  }, [property, customizer?.brandName, settings?.companyName]);

  useEffect(() => {
    if (!property?.id || !user) {
      setPriceAlertSubscribed(false);
      setPriceAlertId(null);
      return;
    }
    let cancelled = false;
    api
      .getPropertyPriceAlertStatus(property.id)
      .then(res => {
        if (cancelled) return;
        setPriceAlertSubscribed(!!res.subscribed);
        setPriceAlertId(res.alert?.id || null);
        setPriceAlertSmtpConfigured(!!res.smtpConfigured);
      })
      .catch(() => {
        if (!cancelled) {
          setPriceAlertSubscribed(false);
          setPriceAlertId(null);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [property?.id, user?.id]);

  const handleDownloadBrochure = async () => {
    if (!property) return;
    setGeneratingPdf(true);
    setPdfFeedback(null);
    try {
      const origCurrency = property.originalCurrency || property.currency || 'USD';
      const origAmount = property.originalPrice ?? property.price;
      const filename = await generatePropertyBrochurePdf({
        property,
        agent,
        company: settings,
        customizerBranding: {
          brandName: customizer?.brandName,
          logoUrl: customizer?.logoUrl,
          tagline: customizer?.tagline
        },
        formattedDisplayPrice: formatPrice(origAmount, property.rentPeriod, origCurrency),
        formattedOriginalPrice: formatOriginalPrice(origAmount, origCurrency, property.rentPeriod),
        formattedInternalArea: property.propertySize ? formatArea(property.propertySize, property.sizeUnit) : '—',
        formattedLandArea: property.landSize ? formatArea(property.landSize, property.sizeUnit) : 'N/A',
        displayCurrency: selectedCurrency
      });
      setPdfFeedback({ type: 'success', text: `Brochure downloaded: ${filename}` });
    } catch (err: any) {
      setPdfFeedback({ type: 'error', text: err.message || 'Unable to generate PDF brochure.' });
    } finally {
      setGeneratingPdf(false);
    }
  };

  const handleTogglePriceAlert = async () => {
    if (!property) return;
    if (!user) {
      setAlertFeedback({
        type: 'error',
        text: 'Please sign in or register to subscribe to email price drop alerts.'
      });
      if (openLoginModal) openLoginModal();
      return;
    }

    setTogglingAlert(true);
    setAlertFeedback(null);
    try {
      if (priceAlertSubscribed && priceAlertId) {
        const res = await api.deletePriceAlert(priceAlertId);
        setPriceAlertSubscribed(false);
        setPriceAlertId(null);
        setAlertFeedback({ type: 'success', text: res.message || 'Unsubscribed from price drop alerts.' });
      } else {
        const res = await api.subscribePriceAlert(property.id);
        setPriceAlertSubscribed(true);
        setPriceAlertId(res.alert.id);
        setPriceAlertSmtpConfigured(!!res.smtpConfigured);
        setAlertFeedback({
          type: 'success',
          text: res.smtpConfigured
            ? `Subscribed! Email alerts will be sent to ${res.alert.email} if the asking price drops.`
            : `Price alert saved for ${res.alert.email}. Email notifications activate automatically once SMTP is configured.`
        });
      }
    } catch (err: any) {
      setAlertFeedback({ type: 'error', text: err.message || 'Could not update price alert subscription.' });
    } finally {
      setTogglingAlert(false);
    }
  };

  const handleGenerateQuickSummary = async () => {
    if (!property) return;
    setGeneratingSummary(true);
    setSummaryError('');
    try {
      const res = await api.generatePropertyQuickSummary(property.id);
      setQuickSummary(res.summary);
      setCopiedSummary(false);
    } catch (err: any) {
      setSummaryError(err.message || 'Unable to generate AI quick summary right now.');
    } finally {
      setGeneratingSummary(false);
    }
  };

  const handleCopyQuickSummary = async () => {
    if (!quickSummary) return;
    try {
      await navigator.clipboard.writeText(quickSummary);
      setCopiedSummary(true);
      setTimeout(() => setCopiedSummary(false), 2500);
    } catch {
      setCopiedSummary(false);
    }
  };

  const handleInquirySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!property) return;
    setSubmitting(true);
    setInquiryError('');
    try {
      const res = await api.submitInquiry({
        name: inquiryName,
        email: inquiryEmail,
        phone: inquiryPhone,
        preferredContact,
        propertyId: property.id,
        propertyTitle: property.title,
        type: inquiryType,
        message: inquiryMessage,
        consentGiven
      });
      setSubmittedSuccess(true);
      setNotificationInfo(res.notificationStatus);
    } catch (err: any) {
      setInquiryError(err.message || 'Submission failed. Please check your details.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleBookingSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!property) return;
    setBookingSubmitting(true);
    setBookingError('');
    setBookingSuccess('');
    try {
      const res = await api.createAppointment({
        propertyId: property.id,
        propertyTitle: property.title,
        clientName: inquiryName || user?.name,
        clientEmail: inquiryEmail || user?.email,
        clientPhone: inquiryPhone || user?.phone,
        scheduledDate: bookingDate,
        scheduledTime: bookingTime,
        meetingType: bookingType,
        notes: bookingNotes
      });
      setBookingSuccess(res.message || 'Viewing appointment requested successfully.');
      setBookingDate('');
      setBookingNotes('');
    } catch (err: any) {
      setBookingError(err.message || 'Could not schedule viewing.');
    } finally {
      setBookingSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-stone-50 dark:bg-stone-950 flex items-center justify-center p-8">
        <div className="text-center space-y-3">
          <div className="w-10 h-10 border-4 border-amber-600 border-t-transparent rounded-full animate-spin mx-auto" />
          <p className="text-xs text-stone-500 font-mono tracking-wider uppercase">Loading Property Dossier...</p>
        </div>
      </div>
    );
  }

  if (error || !property) {
    return (
      <div className="min-h-screen bg-stone-50 dark:bg-stone-950 flex items-center justify-center p-8">
        <div className="bg-white dark:bg-stone-900 rounded-2xl p-8 max-w-md text-center border border-stone-200 dark:border-stone-800 shadow-xl space-y-4">
          <h2 className="font-serif text-xl font-bold text-stone-900 dark:text-white">Listing Unavailable</h2>
          <p className="text-xs text-stone-600 dark:text-stone-400">{error || 'This listing may have been reserved or archived.'}</p>
          <button
            type="button"
            onClick={() => navigate('/properties')}
            className="inline-flex items-center gap-2 bg-stone-900 text-white px-5 py-2.5 rounded-lg text-xs font-semibold uppercase tracking-wider cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Return to Portfolio</span>
          </button>
        </div>
      </div>
    );
  }

  const images = property.images.length > 0 ? property.images : [];
  const origCurrency = (property.originalCurrency || property.currency || 'USD').toUpperCase();
  const origAmount = property.originalPrice ?? property.price;
  const isSaved = savedPropertyIds.includes(property.id);

  return (
    <div className="min-h-screen bg-stone-50 dark:bg-stone-950 text-stone-900 dark:text-stone-100 py-8 sm:py-12">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
        {/* Top Action Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-stone-500 dark:text-stone-400">
          <button
            type="button"
            onClick={() => navigate('/properties')}
            className="inline-flex items-center gap-1.5 hover:text-stone-900 dark:hover:text-white transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to All Properties</span>
          </button>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => toggleSavedProperty(property.id)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                isSaved
                  ? 'bg-amber-500 text-stone-950 border-amber-500'
                  : 'bg-white dark:bg-stone-900 text-stone-700 dark:text-stone-200 border-stone-200 dark:border-stone-700 hover:border-amber-500'
              }`}
            >
              <Heart className={`w-3.5 h-3.5 ${isSaved ? 'fill-current' : ''}`} />
              <span>{isSaved ? 'Saved' : 'Save Property'}</span>
            </button>

            <button
              type="button"
              onClick={handleTogglePriceAlert}
              disabled={togglingAlert}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-60 ${
                priceAlertSubscribed
                  ? 'bg-emerald-600 text-white border-emerald-600 hover:bg-emerald-700'
                  : 'bg-white dark:bg-stone-900 text-stone-700 dark:text-stone-200 border-stone-200 dark:border-stone-700 hover:border-amber-500'
              }`}
            >
              {priceAlertSubscribed ? <BellOff className="w-3.5 h-3.5" /> : <TrendingDown className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />}
              <span>{togglingAlert ? 'Updating...' : priceAlertSubscribed ? 'Price Alert Active' : 'Price Drop Alert'}</span>
            </button>

            <button
              type="button"
              onClick={() => setBookingModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900 text-stone-800 dark:text-stone-100 hover:border-amber-500 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <Calendar className="w-3.5 h-3.5 text-amber-600" />
              <span>Schedule Viewing</span>
            </button>

            <button
              type="button"
              data-guide="guide-brochure"
              onClick={handleDownloadBrochure}
              disabled={generatingPdf}
              className="btn-luxury inline-flex items-center gap-2 bg-stone-900 hover:bg-stone-800 dark:bg-amber-600 dark:hover:bg-amber-500 text-amber-300 dark:text-stone-950 px-4 py-2 rounded-lg text-xs font-bold uppercase tracking-wider transition-all cursor-pointer shadow-md disabled:opacity-60 whitespace-nowrap shrink-0"
            >
              <FileDown className="w-4 h-4" />
              <span>{generatingPdf ? t('common.loading', 'Generating PDF...') : t('common.downloadBrochure', 'Download Brochure')}</span>
            </button>
          </div>
        </div>

        {alertFeedback && (
          <div
            className={`p-3 rounded-xl border text-xs flex flex-wrap items-center justify-between gap-3 ${
              alertFeedback.type === 'success'
                ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200'
                : 'bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-800 text-amber-900 dark:text-amber-200'
            }`}
          >
            <div className="flex items-center gap-2">
              <Bell className="w-4 h-4 shrink-0" />
              <span>{alertFeedback.text}</span>
            </div>
            <div className="flex items-center gap-3">
              {user && priceAlertSubscribed && (
                <button
                  type="button"
                  onClick={() => navigate('/client?tab=subscriptions')}
                  className="font-bold underline cursor-pointer"
                >
                  Manage Subscriptions
                </button>
              )}
              <button type="button" onClick={() => setAlertFeedback(null)} className="underline cursor-pointer">
                Dismiss
              </button>
            </div>
          </div>
        )}

        {pdfFeedback && (
          <div
            className={`p-3 rounded-xl border text-xs flex items-center justify-between ${
              pdfFeedback.type === 'success'
                ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200'
                : 'bg-red-50 dark:bg-red-950/40 border-red-200 dark:border-red-800 text-red-700 dark:text-red-300'
            }`}
          >
            <span>{pdfFeedback.text}</span>
            <button type="button" onClick={() => setPdfFeedback(null)} className="underline ml-3 cursor-pointer">
              Dismiss
            </button>
          </div>
        )}

        {/* Property Header Banner */}
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 pb-6 border-b border-stone-200 dark:border-stone-800">
          <div className="space-y-2 max-w-3xl">
            <div className="flex flex-wrap items-center gap-2 text-xs text-stone-500 dark:text-stone-400">
              <span className="font-semibold text-amber-700 dark:text-amber-400">
                {getTransactionLabel(property.transactionType, property.listingType)}
              </span>
              <span aria-hidden="true">·</span>
              <span>{getCategoryLabel(property.category, property.listingType, propertyCategories)}</span>
              <span aria-hidden="true">·</span>
              <span className="capitalize">Condition: {property.condition.replace('_', ' ')}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono">Ref: {property.refNumber}</span>
              {property.hideExactAddress && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="inline-flex items-center gap-1">
                    <Shield className="w-3 h-3 text-amber-600" />
                    <span>Confidential Address</span>
                  </span>
                </>
              )}
            </div>

            <h1 className="font-serif text-3xl sm:text-5xl font-bold tracking-tight text-stone-900 dark:text-white text-balance">
              {property.title}
            </h1>

            <div className="flex flex-wrap items-center gap-2 text-sm text-stone-600 dark:text-stone-400">
              <MapPin className="w-4 h-4 text-amber-600 flex-shrink-0" />
              <span>
                {property.hideExactAddress && !property.exactLocationDisclosed
                  ? `${property.approximateLocation || property.city}, ${property.region}, ${property.country}`
                  : `${property.address}, ${property.city}, ${property.country}`}
              </span>
              {property.hideExactAddress && property.exactLocationDisclosed && (
                <span className="text-[11px] font-medium text-amber-700 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/60 px-2 py-0.5 rounded-md">
                  Authorized View · Masked Publicly
                </span>
              )}
            </div>
          </div>

          <div className="text-left lg:text-right space-y-1">
            <p className="text-xs uppercase tracking-wider font-semibold text-stone-500 dark:text-stone-400">
              Asking Price ({selectedCurrency})
            </p>
            <p className="font-serif text-3xl sm:text-4xl font-bold text-stone-950 dark:text-amber-300 tabular-nums">
              {formatPrice(origAmount, property.rentPeriod, origCurrency)}
            </p>
            {origCurrency !== selectedCurrency.toUpperCase() && (
              <p className="text-xs text-stone-500 dark:text-stone-400 font-mono tabular-nums">
                Listing Currency: {formatOriginalPrice(origAmount, origCurrency, property.rentPeriod)} ({origCurrency})
              </p>
            )}
            <p className="text-xs text-stone-400 font-mono tabular-nums">Views: {property.viewsCount}</p>
          </div>
        </div>

        {/* Main Media Gallery */}
        {images.length > 0 && (
          <div className="space-y-4">
            <div className="relative aspect-[16/9] lg:aspect-[21/10] rounded-2xl overflow-hidden bg-stone-950 shadow-2xl border border-stone-200 dark:border-stone-800">
              <img
                src={images[activeImageIndex]?.url}
                alt={images[activeImageIndex]?.altText || property.title}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover object-center transition-all duration-500"
              />
              {images[activeImageIndex]?.caption && (
                <div className="absolute bottom-4 left-4 bg-stone-950/80 backdrop-blur-md px-4 py-2 rounded-lg text-xs text-white border border-stone-800">
                  {images[activeImageIndex].caption}
                </div>
              )}
              <div className="absolute bottom-4 right-4 bg-stone-950/80 backdrop-blur-md px-3 py-1.5 rounded-lg text-xs text-white border border-stone-800 font-mono tabular-nums">
                {activeImageIndex + 1} / {images.length}
              </div>
            </div>

            {images.length > 1 && (
              <div className="flex items-center gap-3 overflow-x-auto pb-2 scrollbar-none">
                {images.map((img, idx) => (
                  <button
                    key={img.id || idx}
                    type="button"
                    onClick={() => setActiveImageIndex(idx)}
                    className={`relative w-28 h-20 rounded-xl overflow-hidden flex-shrink-0 border-2 transition-all cursor-pointer ${
                      activeImageIndex === idx ? 'border-amber-600 ring-2 ring-amber-400/40' : 'border-stone-200 dark:border-stone-800 opacity-70 hover:opacity-100'
                    }`}
                  >
                    <img src={img.url} alt={`Thumbnail ${idx + 1}`} referrerPolicy="no-referrer" className="w-full h-full object-cover" />
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Social Media Sharing Widget */}
        <PropertyShareWidget
          property={property}
          formattedPrice={formatPrice(origAmount, property.rentPeriod, origCurrency)}
        />

        {/* 360-Degree Virtual Tour & Interactive Walkthrough */}
        <PropertyVirtualTour
          property={property}
          onRequestVideoViewing={() => {
            setBookingType('video_tour');
            setBookingModalOpen(true);
          }}
        />

        {/* Video Tour */}
        {property.videos && property.videos.length > 0 && (
          <div className="bg-stone-900 text-white rounded-2xl p-6 sm:p-8 space-y-4 border border-stone-800 shadow-xl">
            <div className="flex items-center gap-2">
              <Video className="w-5 h-5 text-amber-400" />
              <h3 className="font-serif text-lg font-bold">Property Video Tour</h3>
            </div>
            <div className="aspect-video w-full rounded-xl overflow-hidden bg-black">
              <video
                controls
                src={property.videos[0].url}
                className="w-full h-full object-cover"
                poster={images[0]?.url}
              >
                Your browser does not support video playback.
              </video>
            </div>
          </div>
        )}

        {/* Key Facts Strip */}
        <div className="bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 p-6 sm:p-8 shadow-sm grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-6 text-center tabular-nums">
          <div className="space-y-1">
            <div className="flex items-center justify-center gap-1.5 text-stone-400 mb-1">
              <Bed className="w-4 h-4 text-amber-600" />
              <span className="text-[11px] uppercase tracking-wider font-semibold">{t('common.bedrooms', 'Bedrooms')}</span>
            </div>
            <p className="font-serif text-2xl font-bold">{property.bedrooms || '—'}</p>
          </div>

          <div className="space-y-1">
            <div className="flex items-center justify-center gap-1.5 text-stone-400 mb-1">
              <Bath className="w-4 h-4 text-amber-600" />
              <span className="text-[11px] uppercase tracking-wider font-semibold">{t('common.bathrooms', 'Bathrooms')}</span>
            </div>
            <p className="font-serif text-2xl font-bold">{property.bathrooms || '—'}</p>
          </div>

          <div className="space-y-1">
            <div className="flex items-center justify-center gap-1.5 text-stone-400 mb-1">
              <Car className="w-4 h-4 text-amber-600" />
              <span className="text-[11px] uppercase tracking-wider font-semibold">Parking</span>
            </div>
            <p className="font-serif text-2xl font-bold">{property.parkingSpaces || '—'}</p>
          </div>

          <div className="space-y-1">
            <div className="flex items-center justify-center gap-1.5 text-stone-400 mb-1">
              <Maximize2 className="w-4 h-4 text-amber-600" />
              <span className="text-[11px] uppercase tracking-wider font-semibold">{t('common.area', 'Internal Area')}</span>
            </div>
            <p className="font-serif text-xl font-bold">
              {property.propertySize ? formatArea(property.propertySize, property.sizeUnit) : '—'}
            </p>
          </div>

          <div className="space-y-1">
            <div className="flex items-center justify-center gap-1.5 text-stone-400 mb-1">
              <Maximize2 className="w-4 h-4 text-amber-600" />
              <span className="text-[11px] uppercase tracking-wider font-semibold">Land Size</span>
            </div>
            <p className="font-serif text-xl font-bold">
              {property.landSize ? formatArea(property.landSize, property.sizeUnit) : 'N/A'}
            </p>
          </div>

          <div className="space-y-1">
            <div className="flex items-center justify-center gap-1.5 text-stone-400 mb-1">
              <CheckCircle className="w-4 h-4 text-amber-600" />
              <span className="text-[11px] uppercase tracking-wider font-semibold">Availability</span>
            </div>
            <p className="font-serif text-lg font-bold text-emerald-700 dark:text-emerald-400 capitalize">
              {(property.availabilityStatus || property.status).replace(/_/g, ' ')}
            </p>
          </div>
        </div>

        {/* Main Content Columns */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-10">
          <div className="lg:col-span-2 space-y-8">
            {/* Description & AI Quick Summary */}
            <div className="bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 p-8 shadow-sm space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="font-serif text-2xl font-bold">Overview &amp; Highlights</h2>
                <button
                  type="button"
                  onClick={handleGenerateQuickSummary}
                  disabled={generatingSummary}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-stone-900 hover:bg-stone-800 dark:bg-amber-600 dark:hover:bg-amber-500 text-amber-300 dark:text-stone-950 text-xs font-bold uppercase tracking-wider transition-all cursor-pointer shadow-sm disabled:opacity-60 whitespace-nowrap shrink-0"
                >
                  <Sparkles className={`w-3.5 h-3.5 ${generatingSummary ? 'animate-pulse' : ''}`} />
                  <span>{generatingSummary ? 'Composing Summary...' : quickSummary ? 'Regenerate Quick Summary' : 'Quick Summary'}</span>
                </button>
              </div>

              {summaryError && (
                <div className="p-3.5 rounded-xl border border-red-200 dark:border-red-800 bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300 text-xs flex items-center justify-between gap-3">
                  <span>{summaryError}</span>
                  <button type="button" onClick={() => setSummaryError('')} className="underline cursor-pointer shrink-0">
                    Dismiss
                  </button>
                </div>
              )}

              {quickSummary && (
                <div className="rounded-xl border border-amber-300/70 dark:border-amber-700/60 bg-gradient-to-br from-amber-50/90 via-stone-50 to-amber-100/50 dark:from-amber-950/35 dark:via-stone-900 dark:to-stone-900 p-5 space-y-3 shadow-inner">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-amber-800 dark:text-amber-400">
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>Editorial Quick Summary</span>
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={handleCopyQuickSummary}
                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-stone-700 dark:text-stone-300 hover:text-amber-700 dark:hover:text-amber-400 cursor-pointer"
                      >
                        {copiedSummary ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
                        <span>{copiedSummary ? 'Copied' : 'Copy Summary'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setQuickSummary(null)}
                        className="text-[11px] text-stone-500 hover:text-stone-900 dark:hover:text-white underline cursor-pointer"
                      >
                        Dismiss
                      </button>
                    </div>
                  </div>
                  <p className="text-sm text-stone-800 dark:text-stone-100 leading-relaxed font-serif italic">
                    {quickSummary}
                  </p>
                </div>
              )}

              <div className="text-stone-700 dark:text-stone-300 text-sm leading-relaxed whitespace-pre-line space-y-3">
                {property.description}
              </div>
            </div>

            {/* Specifications */}
            {property.specifications && Object.keys(property.specifications).length > 0 && (
              <div className="bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 p-8 shadow-sm space-y-4">
                <h3 className="font-serif text-xl font-bold">Additional Specifications</h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  {Object.entries(property.specifications).map(([key, val]) => (
                    <div key={key} className="flex items-center justify-between p-3 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-100 dark:border-stone-700">
                      <span className="text-stone-500 dark:text-stone-400 font-medium">{key}</span>
                      <span className="font-semibold">{val}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Features */}
            {property.features && property.features.length > 0 && (
              <div className="bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 p-8 shadow-sm space-y-6">
                <h3 className="font-serif text-xl font-bold">Features & Amenities</h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  {property.features.map((feat, i) => (
                    <div key={i} className="flex items-center gap-2.5 p-3 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-100 dark:border-stone-700">
                      <CheckCircle className="w-4 h-4 text-amber-600 flex-shrink-0" />
                      <span className="font-medium">{feat}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Floor Plans & Property Documents */}
            {((property.floorPlans && property.floorPlans.length > 0) || (property.documents && property.documents.length > 0)) && (
              <div className="bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 p-8 shadow-sm space-y-4">
                <h3 className="font-serif text-xl font-bold">Floor Plans & Property Documents</h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  {[...(property.floorPlans || []), ...(property.documents || [])].map(doc => (
                    <a
                      key={doc.id}
                      href={doc.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center justify-between p-3.5 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 hover:border-amber-500 transition-colors"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <FileText className="w-4 h-4 text-amber-600 shrink-0" />
                        <span className="font-semibold truncate">{doc.title}</span>
                      </div>
                      <ExternalLink className="w-3.5 h-3.5 text-stone-400 shrink-0" />
                    </a>
                  ))}
                </div>
              </div>
            )}

            {/* Inspection Schedule */}
            {property.inspectionSchedule && property.inspectionSchedule.length > 0 && (
              <div className="bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 p-8 shadow-sm space-y-4">
                <div className="flex items-center gap-2">
                  <Calendar className="w-5 h-5 text-amber-600" />
                  <h3 className="font-serif text-xl font-bold">Scheduled Private Viewing Windows</h3>
                </div>
                <div className="space-y-3 text-xs">
                  {property.inspectionSchedule.map((slot) => (
                    <div
                      key={slot.id}
                      className="p-4 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="space-y-1">
                        <div className="flex items-center gap-2 font-semibold">
                          <Calendar className="w-4 h-4 text-stone-500" />
                          <span>{slot.date}</span>
                          <span aria-hidden="true">·</span>
                          <Clock className="w-4 h-4 text-stone-500" />
                          <span>{slot.startTime} – {slot.endTime}</span>
                        </div>
                        {slot.notes && <p className="text-stone-500 dark:text-stone-400 text-[11px]">{slot.notes}</p>}
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setBookingDate(slot.date);
                          setBookingTime(slot.startTime);
                          setBookingModalOpen(true);
                        }}
                        className="bg-stone-900 hover:bg-stone-800 text-amber-300 px-4 py-2 rounded-lg font-semibold text-xs transition-colors cursor-pointer"
                      >
                        Reserve Viewing
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* White-Glove Concierge Service Requests */}
            <ScrollReveal>
              <div data-guide="guide-concierge">
                <PropertyConciergePanel
                  property={property}
                  navigate={navigate}
                  openLoginModal={openLoginModal}
                />
              </div>
            </ScrollReveal>

            {/* Price Trends Visualization */}
            <ScrollReveal delayMs={40}>
              <PropertyPriceTrendsChart property={property} />
            </ScrollReveal>

            {/* Interactive Historical Timeline */}
            <ScrollReveal delayMs={60}>
              <PropertyHistoryTimeline property={property} />
            </ScrollReveal>

            {/* Geographic Map */}
            <ScrollReveal delayMs={80}>
              <div className="bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 p-6 sm:p-8 shadow-sm space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <MapPin className="w-5 h-5 text-amber-600 flex-shrink-0" />
                      <h3 className="font-serif text-xl font-bold">Location & Locality</h3>
                    </div>
                    <p className="text-xs text-stone-500 dark:text-stone-400">
                      {property.hideExactAddress && !property.exactLocationDisclosed
                        ? `${property.approximateLocation || property.city}, ${property.region}, ${property.country}`
                        : `${property.address}, ${property.city}, ${property.region}, ${property.country}`}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {property.hideExactAddress && !property.exactLocationDisclosed ? (
                      <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 px-2.5 py-1 rounded-md border border-amber-200 dark:border-amber-800/50">
                        <Shield className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                        <span>
                          {property.publicPinAvailable === false
                            ? 'Locality Only (Map Pin Withheld)'
                            : `Protected Enclave (~${((property.locationPrivacyRadiusMeters || 1200) / 1000).toFixed(1)} km radius)`}
                        </span>
                      </span>
                    ) : (
                      <>
                        {property.hideExactAddress && (
                          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-amber-700 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/40 px-2 py-1 rounded-md border border-amber-200 dark:border-amber-800/50">
                            <Shield className="w-3 h-3" />
                            <span>Authorized View</span>
                          </span>
                        )}
                        {property.coordinates &&
                        Number.isFinite(property.coordinates.lat) &&
                        Number.isFinite(property.coordinates.lng) &&
                        !(property.coordinates.lat === 0 && property.coordinates.lng === 0) ? (
                          <>
                            <span className="text-[11px] font-mono text-stone-500 bg-stone-100 dark:bg-stone-800 px-2.5 py-1 rounded-md border border-stone-200 dark:border-stone-700 tabular-nums">
                              {property.coordinates.lat.toFixed(4)}°, {property.coordinates.lng.toFixed(4)}°
                            </span>
                            <a
                              href={`https://www.google.com/maps/search/?api=1&query=${property.coordinates.lat},${property.coordinates.lng}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1.5 text-xs text-amber-700 dark:text-amber-400 font-semibold underline underline-offset-2"
                            >
                              <span>Google Maps</span>
                            </a>
                          </>
                        ) : (
                          <span className="text-[11px] text-stone-500 bg-stone-100 dark:bg-stone-800 px-2.5 py-1 rounded-md border border-stone-200 dark:border-stone-700">
                            Locality Only (No Pin Coordinates)
                          </span>
                        )}
                      </>
                    )}
                  </div>
                </div>

              <div className="rounded-xl overflow-hidden border border-stone-200 dark:border-stone-800 shadow-inner">
                <PropertyMap
                  properties={[property]}
                  singlePropertyMode={true}
                  height="420px"
                  initialZoom={property.hideExactAddress ? 12 : 14}
                />
              </div>
              </div>
            </ScrollReveal>
          </div>

          {/* Right Column: Assigned Agent Card + Inquiry Form */}
          <div className="lg:col-span-1 space-y-6">
            {/* Real Assigned Agent Card (Gracefully handles if unassigned) */}
            {agent && (
              <div className="bg-stone-900 text-white rounded-2xl border border-stone-800 p-6 shadow-xl space-y-4">
                <div className="flex items-center gap-4">
                  {agent.avatarUrl ? (
                    <img
                      src={agent.avatarUrl}
                      alt={agent.name}
                      referrerPolicy="no-referrer"
                      className="w-16 h-16 rounded-xl object-cover border border-amber-500/40 shrink-0"
                    />
                  ) : (
                    <div className="w-16 h-16 rounded-xl bg-stone-800 border border-stone-700 flex items-center justify-center shrink-0">
                      <UserIcon className="w-7 h-7 text-amber-400" />
                    </div>
                  )}
                  <div className="min-w-0">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-amber-400">
                      Listing Representative
                    </p>
                    <h3 className="font-serif text-lg font-bold text-white truncate">{agent.name}</h3>
                    <p className="text-xs text-stone-400 truncate">{agent.designation || 'Property Advisor'}</p>
                  </div>
                </div>

                <div className="space-y-2 text-xs text-stone-300 pt-2 border-t border-stone-800">
                  {agent.phone && (
                    <a href={`tel:${agent.phone}`} className="flex items-center gap-2 hover:text-amber-300 transition-colors">
                      <Phone className="w-3.5 h-3.5 text-amber-400" />
                      <span>{agent.phone}</span>
                    </a>
                  )}
                  {agent.email && (
                    <a href={`mailto:${agent.email}`} className="flex items-center gap-2 hover:text-amber-300 transition-colors truncate">
                      <Mail className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                      <span className="truncate">{agent.email}</span>
                    </a>
                  )}
                </div>

                <div className="flex flex-wrap gap-2 pt-1">
                  {agent.whatsappNumber && (
                    <a
                      href={`https://wa.me/${agent.whatsappNumber.replace(/[^0-9]/g, '')}?text=${encodeURIComponent(`Hello ${agent.name}, I am inquiring about ${property.title} (Ref: ${property.refNumber}).`)}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex-1 inline-flex items-center justify-center gap-1.5 bg-emerald-600 hover:bg-emerald-500 text-white py-2 px-3 rounded-lg text-xs font-semibold transition-colors"
                    >
                      <MessageSquare className="w-3.5 h-3.5" />
                      <span>WhatsApp Agent</span>
                    </a>
                  )}
                  <button
                    type="button"
                    onClick={() => navigate(`/agents/${agent.id}`)}
                    className="flex-1 border border-stone-700 hover:border-amber-400 text-stone-200 py-2 px-3 rounded-lg text-xs font-semibold transition-colors cursor-pointer"
                  >
                    Agent Profile
                  </button>
                </div>
              </div>
            )}

            {/* Inquiry & Advisory Form */}
            <div id="inquiry-form-card" className="sticky top-28 bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 p-6 sm:p-7 shadow-xl space-y-5">
              <div className="space-y-1">
                <p className="text-[11px] font-bold uppercase tracking-wider text-amber-700 dark:text-amber-400">
                  Property Inquiry
                </p>
                <h3 className="font-serif text-xl font-bold">Request Dossier or Viewing</h3>
              </div>

              {inquiryError && (
                <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-red-700 dark:text-red-300 text-xs">
                  {inquiryError}
                </div>
              )}

              {submittedSuccess ? (
                <div className="p-6 bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 rounded-xl text-center space-y-3">
                  <div className="w-12 h-12 rounded-full bg-emerald-600 text-white flex items-center justify-center mx-auto">
                    <CheckCircle className="w-6 h-6" />
                  </div>
                  <h4 className="font-serif text-base font-bold text-emerald-950 dark:text-emerald-200">Inquiry Dispatched</h4>
                  <p className="text-xs text-emerald-800 dark:text-emerald-300 leading-relaxed">
                    Thank you, {inquiryName}. An advisor will respond via {preferredContact}.
                  </p>
                  {notificationInfo?.email === 'not_configured' && (
                    <div className="text-[11px] bg-amber-50 border border-amber-200 text-amber-900 p-2.5 rounded-lg text-left">
                      Saved in CRM pipeline (SMTP email notification is not configured yet).
                    </div>
                  )}
                  <button
                    type="button"
                    onClick={() => setSubmittedSuccess(false)}
                    className="text-xs text-emerald-900 dark:text-emerald-300 underline font-semibold cursor-pointer"
                  >
                    Submit another inquiry
                  </button>
                </div>
              ) : (
                <form onSubmit={handleInquirySubmit} className="space-y-3.5 text-xs">
                  <div>
                    <label className="block font-semibold mb-1">Full Name *</label>
                    <input
                      type="text"
                      required
                      value={inquiryName}
                      onChange={(e) => setInquiryName(e.target.value)}
                      placeholder="Your full name"
                      className="w-full px-3 py-2 bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-lg focus:outline-none focus:border-amber-600"
                    />
                  </div>

                  <div>
                    <label className="block font-semibold mb-1">Email Address *</label>
                    <input
                      type="email"
                      required
                      value={inquiryEmail}
                      onChange={(e) => setInquiryEmail(e.target.value)}
                      placeholder="name@example.com"
                      className="w-full px-3 py-2 bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-lg focus:outline-none focus:border-amber-600"
                    />
                  </div>

                  <div>
                    <label className="block font-semibold mb-1">Telephone / Mobile</label>
                    <input
                      type="tel"
                      value={inquiryPhone}
                      onChange={(e) => setInquiryPhone(e.target.value)}
                      placeholder="+1 555 000 0000"
                      className="w-full px-3 py-2 bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-lg focus:outline-none focus:border-amber-600"
                    />
                  </div>

                  <div>
                    <label className="block font-semibold mb-1">Preferred Contact Channel</label>
                    <div className="grid grid-cols-3 gap-2">
                      {(['email', 'phone', 'whatsapp'] as const).map(c => (
                        <button
                          key={c}
                          type="button"
                          onClick={() => setPreferredContact(c)}
                          className={`py-2 px-2 rounded-lg border text-center capitalize transition-colors cursor-pointer ${
                            preferredContact === c
                              ? 'bg-stone-900 text-amber-300 border-stone-900 dark:bg-amber-600 dark:text-stone-950 font-semibold'
                              : 'bg-stone-50 dark:bg-stone-800 border-stone-200 dark:border-stone-700'
                          }`}
                        >
                          {c}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <label className="block font-semibold mb-1">Inquiry Purpose</label>
                    <select
                      value={inquiryType}
                      onChange={(e) => setInquiryType(e.target.value as any)}
                      className="w-full px-3 py-2 bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-lg focus:outline-none focus:border-amber-600 cursor-pointer"
                    >
                      <option value="property_inquiry">General Property Inquiry</option>
                      <option value="viewing_request">Private Viewing Request</option>
                    </select>
                  </div>

                  <div>
                    <label className="block font-semibold mb-1">Message</label>
                    <textarea
                      rows={3}
                      value={inquiryMessage}
                      onChange={(e) => setInquiryMessage(e.target.value)}
                      className="w-full px-3 py-2 bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-lg focus:outline-none focus:border-amber-600 resize-none"
                    />
                  </div>

                  <label className="flex items-start gap-2 cursor-pointer text-stone-600 dark:text-stone-400 text-[11px]">
                    <input
                      type="checkbox"
                      checked={consentGiven}
                      onChange={(e) => setConsentGiven(e.target.checked)}
                      className="mt-0.5 rounded text-amber-600"
                    />
                    <span>I consent to being contacted regarding this property listing.</span>
                  </label>

                  <button
                    type="submit"
                    disabled={submitting}
                    className="btn-luxury w-full bg-stone-900 hover:bg-stone-800 dark:bg-amber-600 dark:hover:bg-amber-500 text-amber-300 dark:text-stone-950 font-bold py-3.5 rounded-xl uppercase tracking-wider text-xs flex items-center justify-center gap-2 transition-all cursor-pointer shadow-md"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>{submitting ? 'Sending...' : 'Send Inquiry'}</span>
                  </button>
                </form>
              )}

              <div className="pt-3 border-t border-stone-100 dark:border-stone-800 space-y-2">
                <button
                  type="button"
                  onClick={handleDownloadBrochure}
                  disabled={generatingPdf}
                  className="w-full bg-stone-100 hover:bg-stone-200 dark:bg-stone-800 dark:hover:bg-stone-700 text-stone-900 dark:text-amber-300 border border-stone-200 dark:border-stone-700 font-semibold py-2.5 px-3 rounded-xl text-xs flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-60"
                >
                  <FileDown className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                  <span>{generatingPdf ? 'Generating PDF Brochure...' : t('common.downloadBrochure', 'Download Brochure')}</span>
                </button>

                {settings?.whatsappNumber && (
                  <a
                    href={getWhatsAppChatUrl(`Hello, I am inquiring regarding ${property.title} (Ref: ${property.refNumber}).`)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn-luxury w-full bg-emerald-600 hover:bg-emerald-700 text-white font-semibold py-3 rounded-xl text-xs flex items-center justify-center gap-2 transition-all shadow-sm"
                  >
                    <MessageSquare className="w-4 h-4" />
                    <span>WhatsApp Office</span>
                  </a>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Related Listings */}
        {related.length > 0 && (
          <div className="pt-14 border-t border-stone-200 dark:border-stone-800 space-y-6">
            <h3 className="font-serif text-2xl font-bold">Related Listings</h3>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
              {related.map(p => (
                <PropertyCard
                  key={p.id}
                  property={p}
                  onSelect={(prop) => navigate(`/properties/${prop.slug || prop.id}`)}
                />
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Quick Viewing Appointment Modal */}
      {bookingModalOpen &&
        createPortal(
          <div
            className="fixed inset-0 z-[120] flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
            onClick={() => setBookingModalOpen(false)}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="bg-white dark:bg-stone-900 rounded-2xl w-full max-w-md p-6 border border-stone-200 dark:border-stone-800 shadow-2xl space-y-4 text-stone-900 dark:text-stone-100"
            >
            <div className="flex items-center justify-between border-b border-stone-100 dark:border-stone-800 pb-3">
              <h3 className="font-serif text-lg font-bold">Schedule Viewing Appointment</h3>
              <button type="button" onClick={() => setBookingModalOpen(false)} className="text-stone-400 hover:text-stone-700 cursor-pointer">
                ✕
              </button>
            </div>

            {bookingSuccess ? (
              <div className="p-4 bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 rounded-xl text-xs text-emerald-800 dark:text-emerald-200 space-y-2">
                <p className="font-semibold">{bookingSuccess}</p>
                <button
                  type="button"
                  onClick={() => {
                    setBookingSuccess('');
                    setBookingModalOpen(false);
                  }}
                  className="underline font-semibold cursor-pointer"
                >
                  Close
                </button>
              </div>
            ) : (
              <form onSubmit={handleBookingSubmit} className="space-y-3 text-xs">
                {bookingError && (
                  <div className="p-2.5 bg-red-50 border border-red-200 text-red-700 rounded-lg">{bookingError}</div>
                )}
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold mb-1">Your Name *</label>
                    <input
                      type="text"
                      required
                      value={inquiryName}
                      onChange={e => setInquiryName(e.target.value)}
                      className="w-full px-3 py-2 bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold mb-1">Email *</label>
                    <input
                      type="email"
                      required
                      value={inquiryEmail}
                      onChange={e => setInquiryEmail(e.target.value)}
                      className="w-full px-3 py-2 bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-lg"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold mb-1">Preferred Date *</label>
                    <input
                      type="date"
                      required
                      value={bookingDate}
                      onChange={e => setBookingDate(e.target.value)}
                      className="w-full px-3 py-2 bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold mb-1">Preferred Time *</label>
                    <input
                      type="time"
                      required
                      value={bookingTime}
                      onChange={e => setBookingTime(e.target.value)}
                      className="w-full px-3 py-2 bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-lg"
                    />
                  </div>
                </div>
                <div>
                  <label className="block font-semibold mb-1">Viewing Format</label>
                  <select
                    value={bookingType}
                    onChange={e => setBookingType(e.target.value as any)}
                    className="w-full px-3 py-2 bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-lg"
                  >
                    <option value="in_person">In-Person Private Inspection</option>
                    <option value="video_tour">Live Guided Video Tour</option>
                    <option value="private_charter">VIP / Private Chauffeur</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold mb-1">Notes</label>
                  <textarea
                    rows={2}
                    value={bookingNotes}
                    onChange={e => setBookingNotes(e.target.value)}
                    className="w-full px-3 py-2 bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-lg resize-none"
                  />
                </div>
                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setBookingModalOpen(false)}
                    className="px-4 py-2 rounded-lg border border-stone-300 dark:border-stone-700 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={bookingSubmitting}
                    className="px-5 py-2 rounded-lg bg-stone-900 dark:bg-amber-600 text-amber-300 dark:text-stone-950 font-bold cursor-pointer"
                  >
                    {bookingSubmitting ? 'Requesting...' : 'Confirm Request'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>,
          document.body
        )}
    </div>
  );
};
