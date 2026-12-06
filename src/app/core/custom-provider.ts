import {
  detectVariant,
  matchFamily,
  prettifyModelName,
} from '../data/catalog';
import type { PriceOffer, ProviderInfo } from '../data/types';

export interface CustomProviderDetails {
  name: string;
  /** Optional website. */
  url: string;
  /** HTML pricing page. Either this or `apiUrl` is required. */
  pricingUrl: string;
  /** Optional JSON models/pricing endpoint. */
  apiUrl?: string;
}

export interface CustomOfferDetails {
  modelName: string;
  input: number;
  output: number;
  cacheRead: number | null;
  cacheWrite: number | null;
  context: number | null;
  note: string | null;
}

export interface CustomProviderRecord {
  provider: ProviderInfo;
  offers: PriceOffer[];
}

export function slugify(value: string): string {
  return value
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
}

export function normalizeUrl(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) return '';
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `https://${trimmed.replace(/^\/+/, '')}`;
}

export function newCustomProviderId(name: string): string {
  const base = slugify(name) || 'provider';
  return `custom-${base}-${Date.now().toString(36)}`;
}

/** Resolve or create the family a manually entered model belongs to. */
export function customOfferFamily(
  modelId: string,
  modelName: string,
): { familyId: string; familyName: string } {
  const matched = matchFamily(modelId, modelName);
  if (matched) return matched;
  return {
    familyId: `custom:${slugify(modelName) || 'model'}`,
    familyName: prettifyModelName(modelName),
  };
}

export function buildCustomOffer(
  provider: ProviderInfo,
  details: CustomOfferDetails,
  verifiedAt: string,
): PriceOffer {
  const modelName = details.modelName.trim();
  const modelId = `custom/${slugify(modelName) || 'model'}`;
  const family = customOfferFamily(modelId, modelName);
  const variant = detectVariant(modelId, modelName);
  const suffix = Math.random().toString(36).slice(2, 8);
  return {
    id: `${provider.id}:${modelId}:${suffix}`,
    providerId: provider.id,
    providerName: provider.name,
    modelId,
    modelName,
    canonicalId: null,
    familyId: family.familyId,
    familyName: family.familyName,
    variant: variant.variant,
    variantLabel: variant.variantLabel,
    input: details.input,
    output: details.output,
    cacheRead: details.cacheRead,
    cacheWrite: details.cacheWrite,
    context: details.context,
    sourceUrl: provider.pricingUrl,
    verifiedAt,
    source: 'custom',
    // Manually entered prices are headline offers; the user controls the label
    // via the model name rather than the alternate-tier auto-detection.
    isAlternate: false,
    note: details.note,
  };
}

export function buildCustomProvider(
  id: string,
  details: CustomProviderDetails,
  verifiedAt: string,
): ProviderInfo {
  const apiUrl = normalizeUrl(details.apiUrl ?? '');
  const pricingUrl =
    normalizeUrl(details.pricingUrl) || apiUrl || normalizeUrl(details.url);
  const url = normalizeUrl(details.url) || pricingUrl;
  return {
    id,
    name: details.name.trim(),
    url,
    pricingUrl,
    apiUrl: apiUrl || undefined,
    source: 'custom',
    verifiedAt,
    live: false,
  };
}
