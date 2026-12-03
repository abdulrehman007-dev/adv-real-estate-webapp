import crypto from 'crypto';
import { db } from '../db.ts';
import { getLocationPrivacySeed } from '../auth.ts';
import type { Property, User, ViewingAppointment } from '../../src/types/index.ts';

export const CONFIDENTIAL_ENCLAVE_RADIUS_METERS = 1200;

export const STAFF_LOCATION_PRIVILEGED_ROLES = new Set([
  'Super Admin',
  'Admin',
  'Sales Agent',
  'Manager',
  'Web Developer',
  'Marketer'
]);

export function hasValidCoordinates(
  coords?: { lat?: number; lng?: number } | null
): coords is { lat: number; lng: number } {
  if (!coords) return false;
  const lat = Number(coords.lat);
  const lng = Number(coords.lng);
  return (
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    Math.abs(lat) <= 90 &&
    Math.abs(lng) <= 180 &&
    !(lat === 0 && lng === 0)
  );
}

function haversineMeters(
  a: { lat: number; lng: number },
  b: { lat: number; lng: number }
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371000;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const s1 = Math.sin(dLat / 2);
  const s2 = Math.sin(dLng / 2);
  const h = s1 * s1 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * s2 * s2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

function buildDeduplicatedLocality(parts: Array<string | undefined>): string {
  const result: string[] = [];
  for (const raw of parts) {
    const clean = (raw || '').trim();
    if (!clean) continue;
    const lower = clean.toLowerCase();
    const alreadyCovered = result.some(existing => existing.toLowerCase().includes(lower));
    if (!alreadyCovered) {
      result.push(clean);
    }
  }
  return result.join(', ');
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function scrubConfidentialAddressText(
  text: string | undefined,
  property: Property,
  replacementLocality?: string
): string | undefined {
  if (typeof text !== 'string') return text;
  if (!property.hideExactAddress) return text;
  const trimmed = text.trim();
  if (!trimmed) return text;

  const approx =
    replacementLocality ||
    (property.approximateLocation || '').trim() ||
    buildDeduplicatedLocality([property.city, property.region]) ||
    property.country ||
    'Private Enclave';

  const cityLower = (property.city || '').trim().toLowerCase();
  const regionLower = (property.region || '').trim().toLowerCase();
  const countryLower = (property.country || '').trim().toLowerCase();
  const approxLower = approx.toLowerCase();

  const rawAddress = (property.address || '').trim();
  const streetSegment = rawAddress.split(',')[0]?.trim() || '';
  const candidates = [rawAddress, streetSegment].filter(candidate => {
    if (candidate.length < 5) return false;
    const low = candidate.toLowerCase();
    return low !== cityLower && low !== regionLower && low !== countryLower && low !== approxLower;
  });

  let output = text;
  for (const candidate of candidates) {
    output = output.replace(new RegExp(escapeRegExp(candidate), 'gi'), approx);
  }
  return output;
}

/**
 * Determines whether the caller is authorized to see exact street address, exact
 * coordinates, and internal owner metadata for a confidential listing.
 * Staff roles, the listing owner, and clients with a confirmed viewing appointment
 * for that specific listing are authorized.
 */
export function canViewExactPropertyLocation(
  viewer: User | undefined,
  property: Property,
  viewingAppointments?: ViewingAppointment[]
): boolean {
  if (!viewer) return false;
  if (STAFF_LOCATION_PRIVILEGED_ROLES.has(viewer.role)) return true;
  if (property.ownerClientId && property.ownerClientId === viewer.id) return true;

  const appointments = viewingAppointments ?? db.get().appointments ?? [];
  const viewerEmail = (viewer.email || '').trim().toLowerCase();
  return appointments.some(appt => {
    if (appt.propertyId !== property.id) return false;
    if (appt.status !== 'confirmed' && appt.status !== 'rescheduled' && appt.status !== 'completed') {
      return false;
    }
    if (appt.clientUserId && appt.clientUserId === viewer.id) return true;
    return Boolean(viewerEmail && appt.clientEmail && appt.clientEmail.trim().toLowerCase() === viewerEmail);
  });
}

/**
 * Deterministically offsets exact coordinates by 380m–760m using an HMAC keyed
 * with the server's privacy seed and property ID. The true building remains strictly
 * inside a 1,200m enclave circle centered on the obfuscated coordinates, while
 * preventing center-averaging or coordinate leakage across requests.
 */
export function obfuscateCoordinates(
  coords: { lat: number; lng: number },
  propertyId: string,
  minMeters = 380,
  maxMeters = 760
): { lat: number; lng: number } {
  if (!hasValidCoordinates(coords)) {
    return coords;
  }

  const digest = crypto
    .createHmac('sha256', getLocationPrivacySeed())
    .update(`prop-coords:${propertyId}`)
    .digest();

  const angleFraction = digest.readUInt32BE(0) / 0xffffffff;
  const distFraction = digest.readUInt32BE(4) / 0xffffffff;

  const theta = angleFraction * Math.PI * 2;
  const distanceMeters = minMeters + distFraction * (maxMeters - minMeters);

  const latRad = (coords.lat * Math.PI) / 180;
  const dLat = (distanceMeters * Math.cos(theta)) / 111320;
  const dLng = (distanceMeters * Math.sin(theta)) / (111320 * Math.max(0.2, Math.cos(latRad)));

  const maskedLat = Math.max(-85, Math.min(85, coords.lat + dLat));
  let maskedLng = coords.lng + dLng;
  if (maskedLng > 180) maskedLng -= 360;
  if (maskedLng < -180) maskedLng += 360;

  return {
    lat: Number(maskedLat.toFixed(4)),
    lng: Number(maskedLng.toFixed(4))
  };
}

export interface ResolvedLocationView {
  isPrivileged: boolean;
  exactLocationDisclosed: boolean;
  address: string;
  approximateLocation: string;
  publicLocality: string;
  coordinates?: { lat: number; lng: number };
  publicPinAvailable: boolean;
  locationPrecision: 'exact' | 'approximate_pin' | 'locality_only';
  locationPrivacyRadiusMeters?: number;
}

/**
 * Single authoritative server-side rule for the location a visitor receives.
 * - Ordinary listings and authorized staff/owners receive exact address + coordinates (when valid).
 * - Confidential listings for public visitors return the locality and either:
 *   (a) a neighborhood-level public pin (~1.2 km enclave), or
 *   (b) locality only with NO coordinates/pin if a reliable approximate pin is unavailable or withheld.
 */
export function resolvePublicPropertyLocation(
  property: Property,
  viewer?: User,
  viewingAppointments?: ViewingAppointment[]
): ResolvedLocationView {
  const exactValid = hasValidCoordinates(property.coordinates);
  const approxLabel =
    (property.approximateLocation || '').trim() ||
    buildDeduplicatedLocality([property.city, property.region]) ||
    property.country ||
    'Confidential Locality';
  const maskedFullLocality =
    buildDeduplicatedLocality([approxLabel, property.region, property.country]) || approxLabel;

  if (!property.hideExactAddress) {
    return {
      isPrivileged: true,
      exactLocationDisclosed: true,
      address: property.address,
      approximateLocation: approxLabel,
      publicLocality: buildDeduplicatedLocality([
        property.address,
        property.city,
        property.region,
        property.country
      ]),
      coordinates: exactValid ? property.coordinates! : undefined,
      publicPinAvailable: exactValid,
      locationPrecision: exactValid ? 'exact' : 'locality_only'
    };
  }

  const isPrivileged = canViewExactPropertyLocation(viewer, property, viewingAppointments);
  const enclaveRadius = property.locationPrivacyRadiusMeters || CONFIDENTIAL_ENCLAVE_RADIUS_METERS;

  if (isPrivileged) {
    return {
      isPrivileged: true,
      exactLocationDisclosed: true,
      address: property.address,
      approximateLocation: approxLabel,
      publicLocality: buildDeduplicatedLocality([
        property.address,
        property.city,
        property.region,
        property.country
      ]),
      coordinates: exactValid ? property.coordinates! : undefined,
      publicPinAvailable: exactValid,
      locationPrecision: exactValid ? 'exact' : 'locality_only',
      locationPrivacyRadiusMeters: enclaveRadius
    };
  }

  // Public / unauthorized visitor on a confidential listing
  const hasKnownLocality = Boolean(
    (property.approximateLocation || '').trim() ||
      (property.city || '').trim() ||
      (property.region || '').trim()
  );

  let publicPin: { lat: number; lng: number } | undefined;
  if (property.confidentialPinMode !== 'locality_only' && hasKnownLocality) {
    if (hasValidCoordinates(property.approximateCoordinates)) {
      const candidate = {
        lat: Number(property.approximateCoordinates.lat.toFixed(4)),
        lng: Number(property.approximateCoordinates.lng.toFixed(4))
      };
      if (!exactValid || haversineMeters(candidate, property.coordinates!) >= 200) {
        publicPin = candidate;
      }
    }
    if (!publicPin && exactValid) {
      publicPin = obfuscateCoordinates(property.coordinates!, property.id, 380, 760);
    }
  }

  return {
    isPrivileged: false,
    exactLocationDisclosed: false,
    address: approxLabel,
    approximateLocation: approxLabel,
    publicLocality: maskedFullLocality,
    coordinates: publicPin,
    publicPinAvailable: Boolean(publicPin),
    locationPrecision: publicPin ? 'approximate_pin' : 'locality_only',
    locationPrivacyRadiusMeters: enclaveRadius
  };
}

/**
 * Returns the coordinates safe for geospatial radius search and display for a given viewer.
 */
export function getViewerScopedCoordinates(
  property: Property,
  viewer?: User,
  viewingAppointments?: ViewingAppointment[]
): { lat: number; lng: number } | undefined {
  return resolvePublicPropertyLocation(property, viewer, viewingAppointments).coordinates;
}

/**
 * Masks confidential location details, descriptions, SEO/shared metadata, and internal owner PII
 * before returning property records on public or unprivileged endpoints.
 */
export function sanitizePropertyForViewer(
  property: Property,
  viewer?: User,
  viewingAppointments?: ViewingAppointment[]
): Property {
  const resolved = resolvePublicPropertyLocation(property, viewer, viewingAppointments);
  const copy: Property = { ...property };

  if (!resolved.isPrivileged) {
    delete copy.ownerClientId;
    delete copy.ownerName;
    delete copy.ownerEmail;
    delete copy.rejectionReason;
    delete copy.approximateCoordinates;
  }

  copy.address = resolved.address;
  copy.approximateLocation = resolved.approximateLocation;
  copy.publicLocality = resolved.publicLocality;
  copy.publicPinAvailable = resolved.publicPinAvailable;
  copy.locationPrecision = resolved.locationPrecision;
  copy.exactLocationDisclosed = resolved.exactLocationDisclosed;
  if (resolved.locationPrivacyRadiusMeters) {
    copy.locationPrivacyRadiusMeters = resolved.locationPrivacyRadiusMeters;
  }

  if (resolved.coordinates) {
    copy.coordinates = resolved.coordinates;
  } else {
    delete copy.coordinates;
  }

  if (!resolved.isPrivileged && copy.hideExactAddress) {
    copy.description = scrubConfidentialAddressText(copy.description, property, resolved.approximateLocation) || copy.description;
    if (copy.specifications) {
      const scrubbedSpecs: Record<string, string> = {};
      for (const [k, v] of Object.entries(copy.specifications)) {
        scrubbedSpecs[k] = scrubConfidentialAddressText(String(v), property, resolved.approximateLocation) || String(v);
      }
      copy.specifications = scrubbedSpecs;
    }
    copy.seoTitle = scrubConfidentialAddressText(copy.seoTitle, property, resolved.approximateLocation);
    copy.seoDescription = scrubConfidentialAddressText(copy.seoDescription, property, resolved.approximateLocation);
    copy.seoKeywords = scrubConfidentialAddressText(copy.seoKeywords, property, resolved.approximateLocation);
    copy.ogTitle = scrubConfidentialAddressText(copy.ogTitle, property, resolved.approximateLocation);
    copy.ogDescription = scrubConfidentialAddressText(copy.ogDescription, property, resolved.approximateLocation);
  }

  return copy;
}
