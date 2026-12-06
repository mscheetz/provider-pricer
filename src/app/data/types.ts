export type ProviderSource = 'models.dev' | 'scraped' | 'custom';

export type OfferVariant =
  | 'standard'
  | 'abliterated'
  | 'uncensored'
  | 'fast'
  | 'other';

export interface ProviderInfo {
  id: string;
  name: string;
  url: string;
  pricingUrl: string;
  /** Optional machine-readable models/pricing endpoint. */
  apiUrl?: string;
  source: ProviderSource;
  verifiedAt: string;
  live: boolean;
}

export interface PriceOffer {
  /** Stable unique id: providerId + ':' + modelId. */
  id: string;
  providerId: string;
  providerName: string;
  modelId: string;
  modelName: string;
  canonicalId: string | null;
  familyId: string;
  familyName: string;
  variant: OfferVariant;
  variantLabel: string;
  /** USD per 1M input tokens. */
  input: number | null;
  /** USD per 1M output tokens. */
  output: number | null;
  /** USD per 1M cached input tokens (cache read). */
  cacheRead: number | null;
  /** USD per 1M cache-write tokens, when published. */
  cacheWrite: number | null;
  context: number | null;
  sourceUrl: string;
  verifiedAt: string;
  source: ProviderSource;
  isAlternate: boolean;
  note: string | null;
}

export interface FamilyDefinition {
  id: string;
  name: string;
  shortName: string;
  description: string;
  /** Key of the flagship base model within this family (e.g. Sol, Max, Small). */
  defaultVariant: string;
  isDefault: boolean;
}

export interface PriceSnapshot {
  generatedAt: string;
  /** Local-time ISO timestamp with UTC offset captured at generation. */
  generatedAtLocal?: string;
  /** IANA timezone of the machine that generated the snapshot. */
  generatedTimeZone?: string;
  providers: ProviderInfo[];
  families: FamilyDefinition[];
  offers: PriceOffer[];
}

/** Loose shape of one models.dev v2 provider shard. */
export interface ModelsDevModel {
  id: string;
  type?: string;
  name: string;
  canonical_id?: string | null;
  limit?: { context?: number | null; output?: number | null } | null;
  cost?: {
    text?: {
      input?: { price?: number; cache?: { read?: number; write?: number } } | null;
      output?: { price?: number } | null;
    } | null;
  } | null;
}

export interface ModelsDevProvider {
  id: string;
  name: string;
  models: Record<string, ModelsDevModel>;
}

export interface RawScrapedModel {
  id: string;
  name: string;
  input: number | null;
  output: number | null;
  cacheRead: number | null;
  cacheWrite?: number | null;
  context: number | null;
  variantHint?: string | null;
  note?: string | null;
}
