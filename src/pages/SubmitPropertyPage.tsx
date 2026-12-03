import React, { useState, useEffect } from 'react';
import {
  Upload,
  Trash2,
  CheckCircle,
  FileVideo,
  Shield,
  Info,
  FileText
} from 'lucide-react';
import { api } from '../lib/api.ts';
import { useAuth } from '../context/AuthContext.tsx';
import { useCompany } from '../context/CompanyContext.tsx';
import { PropertyMap } from '../components/PropertyMap.tsx';
import { TRANSACTION_TYPES } from '../lib/propertyConstants.ts';
import type {
  PropertyCategory,
  PropertyCondition,
  TransactionType,
  UnitSystem,
  PropertyDocument,
  DynamicPageCustomConfig
} from '../types/index.ts';

interface SubmitPropertyPageProps {
  navigate: (path: string) => void;
  openLoginModal: () => void;
  pageCustomConfig?: DynamicPageCustomConfig;
}

export const SubmitPropertyPage: React.FC<SubmitPropertyPageProps> = ({ navigate, openLoginModal, pageCustomConfig }) => {
  const { user, isStaff } = useAuth();
  const { settings, currencies, selectedCurrency, propertyCategories, measurementUnits, t, selectedLanguage } = useCompany();
  const tx = (customVal: string | undefined, key: string, fallback: string) =>
    selectedLanguage !== 'en' ? t(key, customVal || fallback) : (customVal || t(key, fallback));

  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<PropertyCategory>(propertyCategories[0]?.id || 'residential');
  const [transactionType, setTransactionType] = useState<TransactionType>('sale');
  const [currency, setCurrency] = useState(selectedCurrency || 'USD');
  const [price, setPrice] = useState('');

  useEffect(() => {
    if (selectedCurrency && !price) {
      setCurrency(selectedCurrency);
    }
  }, [selectedCurrency, price]);
  const [rentPeriod, setRentPeriod] = useState<'monthly' | 'weekly' | 'yearly'>('monthly');
  const [country, setCountry] = useState('Australia');
  const [region, setRegion] = useState('');
  const [city, setCity] = useState('');
  const [address, setAddress] = useState('');
  const [hideExactAddress, setHideExactAddress] = useState(true);
  const [confidentialPinMode, setConfidentialPinMode] = useState<'approximate_pin' | 'locality_only'>('approximate_pin');
  const [approximateLocation, setApproximateLocation] = useState('');
  const [coordinates, setCoordinates] = useState<{ lat: number; lng: number }>({ lat: 25.2048, lng: 55.2708 });
  const [propertySize, setPropertySize] = useState('');
  const [landSize, setLandSize] = useState('');
  const [sizeUnit, setSizeUnit] = useState<UnitSystem>('sqm');
  const [bedrooms, setBedrooms] = useState('4');
  const [bathrooms, setBathrooms] = useState('3');
  const [parkingSpaces, setParkingSpaces] = useState('2');
  const [condition, setCondition] = useState<PropertyCondition>('excellent');
  const [description, setDescription] = useState('');
  const [featuresList, setFeaturesList] = useState<string[]>([
    'Ocean View',
    'Swimming Pool',
    'Security System'
  ]);
  const [newFeatureText, setNewFeatureText] = useState('');

  const [uploadedImages, setUploadedImages] = useState<Array<{ id: string; url: string; caption: string; altText: string; isMain: boolean; order: number }>>([]);
  const [uploadedVideos, setUploadedVideos] = useState<Array<{ id: string; url: string; title: string; type: 'upload' }>>([]);
  const [documents, setDocuments] = useState<PropertyDocument[]>([]);
  const [uploadingFiles, setUploadingFiles] = useState(false);
  const [uploadError, setUploadError] = useState('');
  const [formError, setFormError] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [submittedProperty, setSubmittedProperty] = useState<any>(null);

  if (settings?.listWithUsEnabled === false) {
    return (
      <div className="min-h-screen bg-stone-50 dark:bg-stone-950 py-16 px-4">
        <div className="max-w-lg mx-auto bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 p-8 text-center space-y-5 shadow-xl">
          <div className="w-12 h-12 rounded-full bg-stone-100 dark:bg-stone-800 text-amber-700 dark:text-amber-400 flex items-center justify-center mx-auto">
            <Shield className="w-6 h-6" />
          </div>
          <div className="space-y-2">
            <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-amber-700 dark:text-amber-400">
              Private Portfolio Policy
            </p>
            <h2 className="font-serif text-2xl font-bold text-stone-900 dark:text-white">
              Public &ldquo;List With Us&rdquo; Submissions Disabled
            </h2>
            <p className="text-xs text-stone-600 dark:text-stone-400 leading-relaxed">
              This portfolio is curated directly by the site owner. Client and third-party property submissions are currently closed.
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            <button
              type="button"
              onClick={() => navigate('/properties')}
              className="btn-luxury bg-stone-900 dark:bg-amber-600 text-amber-300 dark:text-stone-950 font-semibold px-5 py-3 rounded-xl text-xs uppercase tracking-wider cursor-pointer"
            >
              Browse Portfolio
            </button>
            <button
              type="button"
              onClick={() => navigate('/contact')}
              className="border border-stone-300 dark:border-stone-700 hover:border-amber-500 text-stone-800 dark:text-stone-200 font-semibold px-5 py-3 rounded-xl text-xs uppercase tracking-wider cursor-pointer"
            >
              Contact Office
            </button>
            {isStaff && (
              <button
                type="button"
                onClick={() => navigate('/admin')}
                className="text-xs font-semibold text-amber-700 dark:text-amber-400 underline cursor-pointer"
              >
                Manage in Admin Console
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="min-h-screen bg-stone-50 dark:bg-stone-950 py-16 px-4">
        <div className="max-w-md mx-auto bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 p-8 text-center space-y-4 shadow-xl">
          <div className="w-12 h-12 rounded-full bg-amber-100 text-amber-800 flex items-center justify-center mx-auto">
            <Shield className="w-6 h-6" />
          </div>
          <h2 className="font-serif text-2xl font-bold">Client Sign-In Required</h2>
          <p className="text-xs text-stone-600 dark:text-stone-400 leading-relaxed">
            Please sign in or create an account to submit a property listing for review and track its approval status.
          </p>
          <button
            type="button"
            onClick={openLoginModal}
            className="btn-luxury w-full bg-stone-900 dark:bg-amber-600 text-amber-300 dark:text-stone-950 font-semibold py-3.5 rounded-xl text-xs uppercase tracking-wider cursor-pointer shadow-lg"
          >
            Sign In / Register
          </button>
        </div>
      </div>
    );
  }

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    setUploadingFiles(true);
    setUploadError('');

    try {
      const res = await api.uploadPropertyMedia(Array.from(files));
      const images: any[] = [];
      const videos: any[] = [];

      res.files.forEach((f, idx) => {
        if (f.isVideo) {
          videos.push({ id: f.id, url: f.url, title: f.originalName, type: 'upload' });
        } else {
          images.push({
            id: f.id,
            url: f.url,
            caption: '',
            altText: f.altText,
            isMain: uploadedImages.length === 0 && idx === 0,
            order: uploadedImages.length + idx + 1
          });
        }
      });

      if (images.length > 0) setUploadedImages(prev => [...prev, ...images]);
      if (videos.length > 0) setUploadedVideos(prev => [...prev, ...videos]);
    } catch (err: any) {
      setUploadError(err.message || 'File upload failed');
    } finally {
      setUploadingFiles(false);
      e.target.value = '';
    }
  };

  const handleDocumentUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingFiles(true);
    setUploadError('');
    try {
      const res = await api.uploadMediaLibrary([file], 'documents');
      const item = res.items[0];
      if (item) {
        setDocuments(prev => [
          ...prev,
          { id: item.id, title: item.originalName, url: item.url, type: 'floor_plan', uploadedAt: item.createdAt }
        ]);
      }
    } catch (err: any) {
      setUploadError(err.message || 'Document upload failed');
    } finally {
      setUploadingFiles(false);
      e.target.value = '';
    }
  };

  const handleAddFeature = () => {
    if (!newFeatureText.trim()) return;
    if (!featuresList.includes(newFeatureText.trim())) {
      setFeaturesList(prev => [...prev, newFeatureText.trim()]);
    }
    setNewFeatureText('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    if (uploadedImages.length === 0) {
      setFormError('Please upload at least one photograph for your property.');
      return;
    }

    setSubmitting(true);
    try {
      const listingType =
        transactionType === 'rent' || category === 'rental'
          ? 'rent'
          : category === 'land_plot'
          ? 'land'
          : category === 'commercial' || category === 'office_retail' || category === 'industrial'
          ? 'commercial'
          : 'sale';

      const res = await api.clientSubmitProperty({
        title,
        listingType,
        category,
        transactionType,
        currency,
        price: Number(price),
        rentPeriod: transactionType === 'rent' || transactionType === 'lease' ? rentPeriod : undefined,
        country,
        region,
        city,
        address,
        hideExactAddress,
        confidentialPinMode,
        approximateLocation: approximateLocation.trim() || undefined,
        coordinates,
        propertySize: Number(propertySize) || 0,
        landSize: landSize ? Number(landSize) : undefined,
        sizeUnit,
        bedrooms: Number(bedrooms) || 0,
        bathrooms: Number(bathrooms) || 0,
        parkingSpaces: Number(parkingSpaces) || 0,
        condition,
        features: featuresList,
        description,
        images: uploadedImages,
        videos: uploadedVideos,
        floorPlans: documents.filter(d => d.type === 'floor_plan'),
        documents
      });

      setSubmittedProperty(res.property);
    } catch (err: any) {
      setFormError(err.message || 'Submission failed.');
    } finally {
      setSubmitting(false);
    }
  };

  if (submittedProperty) {
    return (
      <div className="min-h-screen bg-stone-50 dark:bg-stone-950 py-16 px-4">
        <div className="max-w-lg mx-auto bg-white dark:bg-stone-900 rounded-3xl border border-stone-200 dark:border-stone-800 p-8 sm:p-12 text-center space-y-6 shadow-xl">
          <div className="w-16 h-16 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center mx-auto">
            <CheckCircle className="w-8 h-8" />
          </div>
          <div className="space-y-2">
            <span className="text-xs font-mono text-amber-700 font-bold bg-amber-50 px-2.5 py-1 rounded">
              Ref: {submittedProperty.refNumber}
            </span>
            <h2 className="font-serif text-2xl font-bold">Property Submitted for Review</h2>
            <p className="text-xs text-stone-600 dark:text-stone-400">
              Your property <strong>"{submittedProperty.title}"</strong> has been received.
            </p>
          </div>
          <div className="p-4 bg-amber-50 dark:bg-amber-950/30 rounded-xl border border-amber-200 dark:border-amber-800 text-left text-xs space-y-1">
            <p className="font-bold flex items-center gap-1.5">
              <Info className="w-4 h-4 text-amber-700" />
              <span>Review Workflow</span>
            </p>
            <p>Listings remain in Pending Review until approved by authorized brokerage staff.</p>
          </div>
          <div className="flex flex-col sm:flex-row gap-3 pt-2">
            <button
              type="button"
              onClick={() => navigate('/client')}
              className="flex-1 bg-stone-900 dark:bg-amber-600 text-amber-300 dark:text-stone-950 py-3 rounded-lg text-xs font-semibold uppercase tracking-wider cursor-pointer"
            >
              Go to Client Dashboard
            </button>
            <button
              type="button"
              onClick={() => {
                setSubmittedProperty(null);
                setTitle('');
                setPrice('');
                setDescription('');
                setUploadedImages([]);
                setDocuments([]);
              }}
              className="flex-1 border border-stone-300 dark:border-stone-700 py-3 rounded-lg text-xs font-semibold uppercase tracking-wider cursor-pointer"
            >
              Submit Another
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-stone-50 dark:bg-stone-950 text-stone-900 dark:text-stone-100 py-12">
      <div className="max-w-4xl mx-auto px-4 sm:px-6 space-y-8">
        <div className="border-b border-stone-200 dark:border-stone-800 pb-6 space-y-2">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-amber-700 dark:text-amber-400">
            {tx(pageCustomConfig?.bannerEyebrow, 'nav.listProperty', 'Property Owner Portal')}
          </p>
          <h1 className="font-serif text-3xl sm:text-4xl font-bold">
            {tx(pageCustomConfig?.bannerTitle, 'page.submitPropertyTitle', 'Submit Your Property')}
          </h1>
          <p className="text-xs text-stone-600 dark:text-stone-400">
            {tx(
              pageCustomConfig?.bannerSubtitle,
              'page.submitPropertySubtitle',
              'Select property category, transaction type, native currency, coordinates, and upload media.'
            )}
          </p>
        </div>

        <form onSubmit={handleSubmit} className="bg-white dark:bg-stone-900 rounded-3xl border border-stone-200 dark:border-stone-800 p-6 sm:p-10 shadow-sm space-y-8 text-xs">
          {formError && (
            <div className="p-3 bg-red-50 border border-red-200 text-red-700 rounded-lg">{formError}</div>
          )}

          {/* 1. Category, Transaction & Pricing */}
          <div className="space-y-4">
            <h3 className="font-serif text-lg font-bold border-b border-stone-100 dark:border-stone-800 pb-2">
              1. Classification & Pricing
            </h3>

            <div>
              <label className="block font-semibold mb-1">Listing Title *</label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Marina View Sky Penthouse"
                className="w-full px-3.5 py-2.5 bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-lg text-sm"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div>
                <label className="block font-semibold mb-1">Property Category *</label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value as PropertyCategory)}
                  className="w-full px-3 py-2.5 bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-lg cursor-pointer"
                >
                  {propertyCategories.map(cat => (
                    <option key={cat.id} value={cat.id}>{cat.label}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-semibold mb-1">Transaction Type *</label>
                <select
                  value={transactionType}
                  onChange={(e) => setTransactionType(e.target.value as TransactionType)}
                  className="w-full px-3 py-2.5 bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-lg cursor-pointer"
                >
                  {TRANSACTION_TYPES.map(tx => (
                    <option key={tx.id} value={tx.id}>{tx.label}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-semibold mb-1">Original Currency *</label>
                <select
                  value={currency}
                  onChange={(e) => setCurrency(e.target.value)}
                  className="w-full px-3 py-2.5 bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-lg cursor-pointer"
                >
                  {currencies.map(c => (
                    <option key={c.code} value={c.code}>{c.code} — {c.name}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-semibold mb-1">Asking Price ({currency}) *</label>
                <input
                  type="number"
                  required
                  value={price}
                  onChange={(e) => setPrice(e.target.value)}
                  placeholder="e.g. 2500000"
                  className="w-full px-3 py-2.5 bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-lg"
                />
              </div>
            </div>

            {(transactionType === 'rent' || transactionType === 'lease') && (
              <div className="max-w-xs">
                <label className="block font-semibold mb-1">Billing Period</label>
                <select
                  value={rentPeriod}
                  onChange={(e) => setRentPeriod(e.target.value as any)}
                  className="w-full px-3 py-2 bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-lg"
                >
                  <option value="monthly">Per Month</option>
                  <option value="weekly">Per Week</option>
                  <option value="yearly">Per Year</option>
                </select>
              </div>
            )}
          </div>

          {/* 2. Location & Interactive Map Pin */}
          <div className="space-y-4">
            <h3 className="font-serif text-lg font-bold border-b border-stone-100 dark:border-stone-800 pb-2">
              2. Location & Map Coordinates
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block font-semibold mb-1">Country *</label>
                <input
                  type="text"
                  required
                  value={country}
                  onChange={(e) => setCountry(e.target.value)}
                  className="w-full px-3 py-2 bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">State / Region</label>
                <input
                  type="text"
                  value={region}
                  onChange={(e) => setRegion(e.target.value)}
                  className="w-full px-3 py-2 bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">City / Locality *</label>
                <input
                  type="text"
                  required
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  className="w-full px-3 py-2 bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-lg"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="sm:col-span-2">
                <label className="block font-semibold mb-1">Street Address</label>
                <input
                  type="text"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  className="w-full px-3 py-2 bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-lg"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block font-semibold mb-1">Latitude</label>
                  <input
                    type="number"
                    step="0.000001"
                    value={coordinates.lat}
                    onChange={(e) => setCoordinates(prev => ({ ...prev, lat: Number(e.target.value) }))}
                    className="w-full px-2.5 py-2 bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-lg font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Longitude</label>
                  <input
                    type="number"
                    step="0.000001"
                    value={coordinates.lng}
                    onChange={(e) => setCoordinates(prev => ({ ...prev, lng: Number(e.target.value) }))}
                    className="w-full px-2.5 py-2 bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-lg font-mono"
                  />
                </div>
              </div>
            </div>

            <PropertyMap
              properties={[]}
              pickerMode={true}
              pickerCoordinates={coordinates}
              onSelectCoordinates={setCoordinates}
              height="320px"
            />

            <div className="p-3.5 bg-stone-50 dark:bg-stone-800 rounded-xl border border-stone-200 dark:border-stone-700 space-y-3">
              <label className="flex items-center justify-between cursor-pointer gap-3">
                <div>
                  <span className="font-semibold block">Hide Exact Street Address on Public Portal</span>
                  <span className="text-[11px] text-stone-500">
                    Public listings and the interactive map mask the street address, generalize coordinates within a 1.2 km enclave, and conceal owner identity until viewing approval.
                  </span>
                </div>
                <input
                  type="checkbox"
                  checked={hideExactAddress}
                  onChange={(e) => setHideExactAddress(e.target.checked)}
                  className="w-4 h-4 rounded text-amber-600 shrink-0"
                />
              </label>

              {hideExactAddress && (
                <div className="space-y-2.5">
                  <div>
                    <label className="block font-semibold mb-1 text-[11px] text-stone-600 dark:text-stone-300">
                      Public Enclave / Approximate Neighborhood Label
                    </label>
                    <input
                      type="text"
                      value={approximateLocation}
                      onChange={(e) => setApproximateLocation(e.target.value)}
                      placeholder="e.g. Cottesloe Coastal Enclave or Kensington & Chelsea W8"
                      className="w-full px-3 py-2 bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-700 rounded-lg text-xs"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold mb-1 text-[11px] text-stone-600 dark:text-stone-300">
                      Public Map Pin Mode
                    </label>
                    <select
                      value={confidentialPinMode}
                      onChange={(e) => setConfidentialPinMode(e.target.value === 'locality_only' ? 'locality_only' : 'approximate_pin')}
                      className="w-full px-3 py-2 bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-700 rounded-lg text-xs"
                    >
                      <option value="approximate_pin">Show neighborhood-level public pin (~1.2 km radius)</option>
                      <option value="locality_only">Withhold public map pin (locality text only)</option>
                    </select>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* 3. Specifications */}
          <div className="space-y-4">
            <h3 className="font-serif text-lg font-bold border-b border-stone-100 dark:border-stone-800 pb-2">
              3. Dimensions & Specifications
            </h3>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
              <div>
                <label className="block font-semibold mb-1">Internal Area</label>
                <input
                  type="number"
                  value={propertySize}
                  onChange={(e) => setPropertySize(e.target.value)}
                  className="w-full px-3 py-2 bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Land Size</label>
                <input
                  type="number"
                  value={landSize}
                  onChange={(e) => setLandSize(e.target.value)}
                  className="w-full px-3 py-2 bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Unit</label>
                <select
                  value={sizeUnit}
                  onChange={(e) => setSizeUnit(e.target.value as UnitSystem)}
                  className="w-full px-3 py-2 bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-lg"
                >
                  {measurementUnits.map(u => (
                    <option key={u.id} value={u.id}>{u.label || u.short}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-semibold mb-1">Condition</label>
                <select
                  value={condition}
                  onChange={(e) => setCondition(e.target.value as PropertyCondition)}
                  className="w-full px-3 py-2 bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-lg"
                >
                  <option value="new">Brand New</option>
                  <option value="excellent">Excellent</option>
                  <option value="renovated">Renovated</option>
                  <option value="good">Good</option>
                  <option value="under_construction">Under Construction</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-4">
              <div>
                <label className="block font-semibold mb-1">Bedrooms</label>
                <input type="number" value={bedrooms} onChange={(e) => setBedrooms(e.target.value)} className="w-full px-3 py-2 bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-lg" />
              </div>
              <div>
                <label className="block font-semibold mb-1">Bathrooms</label>
                <input type="number" value={bathrooms} onChange={(e) => setBathrooms(e.target.value)} className="w-full px-3 py-2 bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-lg" />
              </div>
              <div>
                <label className="block font-semibold mb-1">Parking</label>
                <input type="number" value={parkingSpaces} onChange={(e) => setParkingSpaces(e.target.value)} className="w-full px-3 py-2 bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-lg" />
              </div>
            </div>
          </div>

          {/* 4. Features & Description */}
          <div className="space-y-4">
            <h3 className="font-serif text-lg font-bold border-b border-stone-100 dark:border-stone-800 pb-2">
              4. Features & Description
            </h3>

            <div className="flex flex-wrap gap-2">
              {featuresList.map(f => (
                <span key={f} className="inline-flex items-center gap-1.5 bg-stone-100 dark:bg-stone-800 px-3 py-1 rounded-md text-xs">
                  <span>{f}</span>
                  <button type="button" onClick={() => setFeaturesList(prev => prev.filter(x => x !== f))} className="text-stone-400 hover:text-red-500 cursor-pointer">×</button>
                </span>
              ))}
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                value={newFeatureText}
                onChange={(e) => setNewFeatureText(e.target.value)}
                placeholder="Add feature or amenity..."
                className="flex-1 px-3 py-2 bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-lg"
              />
              <button type="button" onClick={handleAddFeature} className="bg-stone-800 text-white px-4 py-2 rounded-lg font-semibold cursor-pointer">
                Add
              </button>
            </div>

            <div>
              <label className="block font-semibold mb-1">Full Description *</label>
              <textarea
                rows={5}
                required
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="w-full px-3.5 py-2.5 bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-lg"
              />
            </div>
          </div>

          {/* 5. Media & Floor Plans */}
          <div className="space-y-4">
            <h3 className="font-serif text-lg font-bold border-b border-stone-100 dark:border-stone-800 pb-2">
              5. Photos, Videos & Floor Plans
            </h3>

            {uploadError && <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-red-700">{uploadError}</div>}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="border-2 border-dashed border-stone-300 dark:border-stone-700 rounded-2xl p-6 text-center bg-stone-50 dark:bg-stone-800/50">
                <input type="file" multiple accept="image/*,video/mp4,video/webm" id="media-file-input" onChange={handleFileUpload} disabled={uploadingFiles} className="hidden" />
                <label htmlFor="media-file-input" className="cursor-pointer flex flex-col items-center space-y-2">
                  <Upload className="w-6 h-6 text-amber-600" />
                  <p className="font-semibold">{uploadingFiles ? 'Uploading...' : 'Upload Photos & Videos'}</p>
                </label>
              </div>

              <div className="border-2 border-dashed border-stone-300 dark:border-stone-700 rounded-2xl p-6 text-center bg-stone-50 dark:bg-stone-800/50">
                <input type="file" accept=".pdf,image/*" id="doc-file-input" onChange={handleDocumentUpload} disabled={uploadingFiles} className="hidden" />
                <label htmlFor="doc-file-input" className="cursor-pointer flex flex-col items-center space-y-2">
                  <FileText className="w-6 h-6 text-amber-600" />
                  <p className="font-semibold">Upload Floor Plan / Document (PDF/Image)</p>
                </label>
              </div>
            </div>

            {uploadedImages.length > 0 && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                {uploadedImages.map((img, idx) => (
                  <div key={img.id || idx} className="relative rounded-xl overflow-hidden border border-stone-200 aspect-video group">
                    <img src={img.url} alt={`Upload ${idx + 1}`} className="w-full h-full object-cover" />
                    <div className="absolute inset-0 bg-black/60 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-2">
                      {!img.isMain && (
                        <button
                          type="button"
                          onClick={() => setUploadedImages(prev => prev.map((im, i) => ({ ...im, isMain: i === idx })))}
                          className="bg-stone-900 text-white text-[10px] px-2 py-1 rounded cursor-pointer"
                        >
                          Set Main
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setUploadedImages(prev => prev.filter((_, i) => i !== idx))}
                        className="bg-red-600 text-white p-1 rounded cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {uploadedVideos.length > 0 && (
              <div className="space-y-2">
                {uploadedVideos.map((v, i) => (
                  <div key={i} className="flex items-center gap-2 p-2.5 rounded-lg bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700">
                    <FileVideo className="w-4 h-4 text-amber-600" />
                    <span>{v.title}</span>
                  </div>
                ))}
              </div>
            )}

            {documents.length > 0 && (
              <div className="space-y-2">
                {documents.map(doc => (
                  <div key={doc.id} className="flex items-center justify-between p-2.5 rounded-lg bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700">
                    <span className="flex items-center gap-2"><FileText className="w-4 h-4 text-amber-600" /> {doc.title}</span>
                    <button type="button" onClick={() => setDocuments(prev => prev.filter(d => d.id !== doc.id))} className="text-red-500 cursor-pointer">
                      Remove
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <button
            type="submit"
            disabled={submitting || uploadingFiles}
            className="btn-luxury w-full bg-stone-900 dark:bg-amber-600 text-amber-300 dark:text-stone-950 font-bold py-4 rounded-xl uppercase tracking-wider text-xs flex items-center justify-center gap-2 cursor-pointer shadow-xl disabled:opacity-50"
          >
            <CheckCircle className="w-4 h-4" />
            <span>{submitting ? 'Submitting...' : 'Submit Property for Review'}</span>
          </button>
        </form>
      </div>
    </div>
  );
};
