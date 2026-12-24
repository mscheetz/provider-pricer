import { computed, Injectable, signal } from '@angular/core';
import {
  blendedPrice,
  DEFAULT_FAMILIES,
  DEFAULT_PILL_FAMILY_IDS,
  cheapestOffer,
  detectCreator,
  detectModelVariant,
  MODELS_DEV_PROVIDER_IDS,
  PROVIDERS,
} from '../data/catalog';
import type { CreatorInfo } from '../data/catalog';
import { normalizeModelsDevProvider } from '../data/normalize';
import type {
  FamilyDefinition,
  OfferVariant,
  PriceOffer,
  PriceSnapshot,
  ProviderInfo,
} from '../data/types';
import { estimateMonthlyCost } from './calculator';
import {
  buildCustomOffer,
  buildCustomProvider,
  newCustomProviderId,
  type CustomOfferDetails,
  type CustomProviderDetails,
  type CustomProviderRecord,
} from './custom-provider';
import { localIsoString, localTimeZone } from './format';

const STORAGE_DEFAULTS_FINGERPRINT = 'pp.defaultsFingerprint';
const DEFAULT_ACTIVE_FAMILY = DEFAULT_PILL_FAMILY_IDS[0];
const DEFAULTS_FINGERPRINT = DEFAULT_PILL_FAMILY_IDS.join(',');

export interface FamilyOption {
  id: string;
  name: string;
  shortName: string;
  description: string;
  /** Flagship base model within the family (Sol, Max, Small, ...). */
  defaultVariant: string;
  isDefault: boolean;
  offerCount: number;
  providerCount: number;
  /** Model creator, used to filter the model manager. */
  creator: CreatorInfo;
}

export interface CreatorOption extends CreatorInfo {
  /** Number of available families attributed to this creator. */
  count: number;
}

export interface ProviderOption extends ProviderInfo {
  offerCount: number;
  selected: boolean;
}

export interface BaseVariantOption {
  value: string;
  label: string;
  count: number;
  isDefault: boolean;
}

export interface MatrixCell {
  provider: ProviderInfo;
  offer: PriceOffer | null;
  isCheapest: boolean;
}

export interface MatrixRow {
  family: FamilyOption;
  cells: MatrixCell[];
  cheapest: PriceOffer | null;
}

export interface CalculatorRow {
  offer: PriceOffer;
  monthlyUsd: number;
  vsCheapest: number;
  vsMostExpensive: number;
}

export interface VariantOption {
  value: 'all' | OfferVariant;
  label: string;
  count: number;
}

const STORAGE_SELECTED = 'pp.selectedFamilies';
const STORAGE_ACTIVE = 'pp.selectedFamily';
const STORAGE_ALTERNATES = 'pp.includeAlternates';
const STORAGE_BASE_VARIANTS = 'pp.baseVariants';
const STORAGE_PROVIDERS = 'pp.selectedProviders';
const STORAGE_CUSTOM_PROVIDERS = 'pp.customProviders';

function readStorage<T>(key: string, fallback: T): T {
  if (typeof localStorage === 'undefined') return fallback;
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeStorage(key: string, value: unknown): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore quota / privacy-mode failures.
  }
}

function defaultSelection(): string[] {
  return DEFAULT_PILL_FAMILY_IDS.map((id) => String(id));
}

function defaultProviderSelection(): string[] {
  return PROVIDERS.map((provider) => provider.id);
}

function readCustomProviders(): CustomProviderRecord[] {
  const value = readStorage<unknown>(STORAGE_CUSTOM_PROVIDERS, []);
  if (!Array.isArray(value)) return [];
  return value.filter((record): record is CustomProviderRecord => {
    if (!record || typeof record !== 'object') return false;
    const candidate = record as Partial<CustomProviderRecord>;
    return (
      Boolean(candidate.provider?.id) &&
      Boolean(candidate.provider?.name) &&
      Array.isArray(candidate.offers)
    );
  });
}

@Injectable({ providedIn: 'root' })
export class PricingStore {
  readonly snapshot = signal<PriceSnapshot | null>(null);
  readonly loading = signal(true);
  readonly refreshing = signal(false);
  readonly error = signal<string | null>(null);
  readonly refreshError = signal<string | null>(null);

  readonly selectedFamilyIds = signal<string[]>(
    readStorage(STORAGE_SELECTED, defaultSelection()),
  );
  readonly selectedFamilyId = signal<string>(
    readStorage(STORAGE_ACTIVE, DEFAULT_ACTIVE_FAMILY),
  );
  readonly selectedProviderIds = signal<string[]>(
    readStorage(STORAGE_PROVIDERS, defaultProviderSelection()),
  );
  /** Manually entered providers and offers, persisted locally. */
  readonly customProviders = signal<CustomProviderRecord[]>(
    readCustomProviders(),
  );
  readonly includeAlternates = signal<boolean>(
    readStorage(STORAGE_ALTERNATES, false),
  );
  readonly variantFilter = signal<'all' | OfferVariant>('all');
  /** Base-model picker state, keyed by family id. */
  readonly baseVariants = signal<Record<string, string>>(
    readStorage(STORAGE_BASE_VARIANTS, {}),
  );

  readonly requestsPerMonth = signal(10_000);
  readonly inputTokensPerRequest = signal(2_000);
  readonly outputTokensPerRequest = signal(500);
  readonly cacheHitPercent = signal(0);

  readonly offers = computed(() => [
    ...(this.snapshot()?.offers ?? []),
    ...this.customProviders().flatMap((record) => record.offers),
  ]);
  readonly providers = computed(() => [
    ...(this.snapshot()?.providers ?? PROVIDERS),
    ...this.customProviders().map((record) => record.provider),
  ]);
  readonly visibleOffers = computed(() => {
    const selected = new Set(this.selectedProviderIds());
    return this.offers().filter((offer) => selected.has(offer.providerId));
  });
  readonly providerOptions = computed<ProviderOption[]>(() => {
    const counts = new Map<string, number>();
    for (const offer of this.offers()) {
      counts.set(offer.providerId, (counts.get(offer.providerId) ?? 0) + 1);
    }
    const selected = new Set(this.selectedProviderIds());
    return this.providers()
      .map((provider) => ({
        ...provider,
        offerCount: counts.get(provider.id) ?? 0,
        selected: selected.has(provider.id),
      }))
      .sort((a, b) => a.name.localeCompare(b.name));
  });
  readonly selectedProviders = computed<ProviderInfo[]>(() => {
    const selected = new Set(this.selectedProviderIds());
    return this.providers().filter((provider) => selected.has(provider.id));
  });
  readonly generatedAt = computed(() => this.snapshot()?.generatedAt ?? null);
  readonly generatedAtLocal = computed(
    () => this.snapshot()?.generatedAtLocal ?? this.snapshot()?.generatedAt ?? null,
  );

  /** All curated family definitions, including non-default families. */
  readonly curatedFamilies = computed<FamilyDefinition[]>(() => {
    const families = this.snapshot()?.families ?? DEFAULT_FAMILIES;
    const map = new Map(families.map((family) => [family.id, family]));
    return DEFAULT_FAMILIES.map((fallback) => {
      const definition = map.get(fallback.id);
      // Keep the compiled-in flagship pick and default-pill flag; the snapshot
      // is regenerated from the same catalog.
      return definition
        ? {
            ...definition,
            defaultVariant: fallback.defaultVariant,
            isDefault: fallback.isDefault,
          }
        : fallback;
    });
  });

  readonly defaultFamilies = computed<FamilyDefinition[]>(() =>
    this.curatedFamilies().filter((family) => family.isDefault),
  );

  readonly availableFamilies = computed<FamilyOption[]>(() => {
    const stats = new Map<
      string,
      {
        offers: number;
        providers: Set<string>;
        name: string;
        canonicalId: string | null;
        modelNames: Set<string>;
      }
    >();
    for (const offer of this.offers()) {
      const entry = stats.get(offer.familyId) ?? {
        offers: 0,
        providers: new Set<string>(),
        name: offer.familyName,
        canonicalId: null,
        modelNames: new Set<string>(),
      };
      entry.offers += 1;
      entry.providers.add(offer.providerId);
      entry.name = offer.familyName;
      entry.canonicalId ??= offer.canonicalId;
      // Keep a few examples for creator inference on scraped-only families.
      if (entry.modelNames.size < 8) entry.modelNames.add(offer.modelName);
      stats.set(offer.familyId, entry);
    }

    const defaults = new Map(
      this.curatedFamilies().map((family) => [family.id, family]),
    );
    const defaultOrder = new Map(
      DEFAULT_FAMILIES.map((family, index) => [family.id, index]),
    );

    const options: FamilyOption[] = [...stats.entries()].map(([id, entry]) => {
      const definition = defaults.get(id);
      const name = definition?.name ?? entry.name;
      return {
        id,
        name,
        shortName: definition?.shortName ?? name,
        description: definition?.description ?? '',
        defaultVariant: definition?.defaultVariant ?? 'standard',
        isDefault: definition?.isDefault ?? false,
        offerCount: entry.offers,
        providerCount: entry.providers.size,
        creator: detectCreator(
          id,
          name,
          entry.canonicalId,
          [...entry.modelNames],
        ),
      };
    });

    // Make sure all curated families remain visible even when a feed is empty.
    for (const family of this.curatedFamilies()) {
      if (!options.some((option) => option.id === family.id)) {
        options.push({
          id: family.id,
          name: family.name,
          shortName: family.shortName,
          description: family.description,
          defaultVariant: family.defaultVariant,
          isDefault: family.isDefault,
          offerCount: 0,
          providerCount: 0,
          creator: detectCreator(family.id, family.name, null),
        });
      }
    }

    return options.sort((a, b) => {
      const aDefault = defaultOrder.get(a.id);
      const bDefault = defaultOrder.get(b.id);
      if (aDefault !== undefined && bDefault !== undefined) {
        return aDefault - bDefault;
      }
      if (aDefault !== undefined) return -1;
      if (bDefault !== undefined) return 1;
      return a.name.localeCompare(b.name);
    });
  });

  readonly creatorOptions = computed<CreatorOption[]>(() => {
    const creators = new Map<string, CreatorOption>();
    for (const family of this.availableFamilies()) {
      const entry = creators.get(family.creator.id) ?? {
        ...family.creator,
        count: 0,
      };
      entry.count += 1;
      creators.set(family.creator.id, entry);
    }
    return [...creators.values()].sort((a, b) => {
      if (a.id === 'other') return 1;
      if (b.id === 'other') return -1;
      return b.count - a.count || a.name.localeCompare(b.name);
    });
  });

  readonly isDefaultSelection = computed(() => {
    const defaults = defaultSelection();
    const selected = this.selectedFamilyIds();
    return (
      defaults.length === selected.length &&
      defaults.every((id) => selected.includes(id))
    );
  });

  readonly selectedFamilies = computed<FamilyOption[]>(() => {
    const lookup = new Map(
      this.availableFamilies().map((family) => [family.id, family]),
    );
    const families = this.selectedFamilyIds()
      .map((id) => lookup.get(id))
      .filter((family): family is FamilyOption => Boolean(family));
    // Default pills follow the intelligence.ai top-15 rank order; any
    // user-added models follow alphabetically by model name.
    const defaultOrder = new Map<string, number>(
      DEFAULT_PILL_FAMILY_IDS.map((id, index): [string, number] => [
        id,
        index,
      ]),
    );
    return families.sort((a, b) => {
      const aRank = defaultOrder.get(a.id);
      const bRank = defaultOrder.get(b.id);
      if (aRank !== undefined && bRank !== undefined) return aRank - bRank;
      if (aRank !== undefined) return -1;
      if (bRank !== undefined) return 1;
      return (
        a.name.localeCompare(b.name) ||
        a.creator.name.localeCompare(b.creator.name)
      );
    });
  });

  readonly selectedFamily = computed<FamilyOption | null>(() => {
    const selected = this.selectedFamilies();
    return (
      selected.find((family) => family.id === this.selectedFamilyId()) ??
      selected[0] ??
      null
    );
  });

  /** Base-model picker options; empty when the family has only one variant. */
  private baseVariantOptionsFor(family: FamilyOption): BaseVariantOption[] {
    const includeAlternates = this.includeAlternates();
    const counts = new Map<string, { label: string; count: number }>();
    for (const offer of this.visibleOffers()) {
      if (offer.familyId !== family.id) continue;
      if (offer.isAlternate && !includeAlternates) continue;
      const variant = detectModelVariant(
        family.id,
        offer.modelId,
        offer.modelName,
      );
      const entry = counts.get(variant.key) ?? {
        label: variant.label,
        count: 0,
      };
      entry.count += 1;
      counts.set(variant.key, entry);
    }

    if (counts.size <= 1) return [];

    const total = [...counts.values()].reduce(
      (sum, entry) => sum + entry.count,
      0,
    );
    const options: BaseVariantOption[] = [
      {
        value: 'all',
        label: 'All base models',
        count: total,
        isDefault: false,
      },
    ];
    for (const [value, entry] of counts) {
      options.push({
        value,
        label: entry.label,
        count: entry.count,
        isDefault: value === family.defaultVariant,
      });
    }
    return options;
  }

  private activeBaseVariantFor(family: FamilyOption): string {
    const options = this.baseVariantOptionsFor(family);
    if (!options.length) return 'all';
    const stored = this.baseVariants()[family.id];
    if (stored && options.some((option) => option.value === stored)) {
      return stored;
    }
    if (options.some((option) => option.value === family.defaultVariant)) {
      return family.defaultVariant;
    }
    return 'all';
  }

  readonly selectedBaseVariantOptions = computed<BaseVariantOption[]>(() => {
    const family = this.selectedFamily();
    return family ? this.baseVariantOptionsFor(family) : [];
  });

  readonly selectedBaseVariant = computed<string>(() => {
    const family = this.selectedFamily();
    return family ? this.activeBaseVariantFor(family) : 'all';
  });

  readonly selectedFamilyOffers = computed<PriceOffer[]>(() => {
    const family = this.selectedFamily();
    if (!family) return [];
    const activeVariant = this.activeBaseVariantFor(family);
    const providerIds = new Set(this.selectedProviderIds());
    return this.offers().filter((offer) => {
      if (offer.familyId !== family.id) return false;
      if (!providerIds.has(offer.providerId)) return false;
      if (activeVariant === 'all') return true;
      return (
        detectModelVariant(family.id, offer.modelId, offer.modelName).key ===
        activeVariant
      );
    });
  });

  readonly variantOptions = computed<VariantOption[]>(() => {
    const counts = new Map<OfferVariant, { label: string; count: number }>();
    for (const offer of this.selectedFamilyOffers()) {
      if (offer.isAlternate && !this.includeAlternates()) continue;
      const entry = counts.get(offer.variant) ?? {
        label: offer.variantLabel,
        count: 0,
      };
      entry.count += 1;
      counts.set(offer.variant, entry);
    }
    const options: VariantOption[] = [
      {
        value: 'all',
        label: 'All variants',
        count: [...counts.values()].reduce((sum, entry) => sum + entry.count, 0),
      },
    ];
    for (const [value, entry] of counts) {
      options.push({ value, label: entry.label, count: entry.count });
    }
    return options;
  });

  readonly visibleFamilyOffers = computed<PriceOffer[]>(() => {
    const variant = this.variantFilter();
    return this.selectedFamilyOffers().filter((offer) => {
      if (!this.includeAlternates() && offer.isAlternate) return false;
      if (variant !== 'all' && offer.variant !== variant) return false;
      return true;
    });
  });

  readonly leaderboard = computed<PriceOffer[]>(() => {
    return [...this.visibleFamilyOffers()].sort((a, b) => {
      const aBlend = blendedPrice(a);
      const bBlend = blendedPrice(b);
      if (aBlend === null && bBlend === null) return 0;
      if (aBlend === null) return 1;
      if (bBlend === null) return -1;
      if (aBlend !== bBlend) return aBlend - bBlend;
      return a.providerName.localeCompare(b.providerName);
    });
  });

  readonly cheapestInput = computed(() =>
    cheapestOffer(this.leaderboard(), 'input'),
  );
  readonly cheapestOutput = computed(() =>
    cheapestOffer(this.leaderboard(), 'output'),
  );
  readonly cheapestBlended = computed(() =>
    cheapestOffer(this.leaderboard(), 'blended'),
  );

  readonly matrixRows = computed<MatrixRow[]>(() => {
    const providers = this.selectedProviders();
    const offers = this.visibleOffers();
    const included = (offer: PriceOffer): boolean => {
      if (!this.includeAlternates() && offer.isAlternate) return false;
      if (
        this.variantFilter() !== 'all' &&
        offer.variant !== this.variantFilter()
      ) {
        return false;
      }
      return true;
    };

    return this.selectedFamilies().map((family) => {
      const activeVariant = this.activeBaseVariantFor(family);
      const familyOffers = offers.filter(
        (offer) =>
          offer.familyId === family.id &&
          included(offer) &&
          (activeVariant === 'all' ||
            detectModelVariant(family.id, offer.modelId, offer.modelName).key ===
              activeVariant),
      );
      const cells: MatrixCell[] = providers.map((provider) => {
        const candidates = familyOffers
          .filter((offer) => offer.providerId === provider.id)
          .sort((a, b) => {
            const aBlend = blendedPrice(a) ?? Number.POSITIVE_INFINITY;
            const bBlend = blendedPrice(b) ?? Number.POSITIVE_INFINITY;
            return aBlend - bBlend;
          });
        return {
          provider,
          offer: candidates[0] ?? null,
          isCheapest: false,
        };
      });

      let cheapest: PriceOffer | null = null;
      let cheapestValue = Number.POSITIVE_INFINITY;
      for (const cell of cells) {
        if (!cell.offer) continue;
        const blend = blendedPrice(cell.offer);
        if (blend === null || blend <= 0) continue;
        if (blend < cheapestValue) {
          cheapest = cell.offer;
          cheapestValue = blend;
        }
      }
      for (const cell of cells) {
        cell.isCheapest =
          cheapest !== null && cell.offer?.id === cheapest.id;
      }
      return { family, cells, cheapest };
    });
  });

  readonly calculatorRows = computed<CalculatorRow[]>(() => {
    const usage = {
      requests: this.requestsPerMonth(),
      inputTokens: this.inputTokensPerRequest(),
      outputTokens: this.outputTokensPerRequest(),
      cacheHitPercent: this.cacheHitPercent(),
    };

    const cheapestByProvider = new Map<string, PriceOffer>();
    for (const offer of this.leaderboard()) {
      if (offer.input === null || offer.output === null) continue;
      if (!cheapestByProvider.has(offer.providerId)) {
        cheapestByProvider.set(offer.providerId, offer);
      }
    }

    const rows: CalculatorRow[] = [];
    for (const offer of cheapestByProvider.values()) {
      const monthlyUsd = estimateMonthlyCost(offer, usage);
      if (monthlyUsd === null) continue;
      rows.push({ offer, monthlyUsd, vsCheapest: 0, vsMostExpensive: 0 });
    }

    if (!rows.length) return rows;
    rows.sort((a, b) => a.monthlyUsd - b.monthlyUsd);
    const cheapest = rows[0].monthlyUsd;
    const mostExpensive = rows[rows.length - 1].monthlyUsd;
    for (const row of rows) {
      row.vsCheapest =
        cheapest > 0 ? ((row.monthlyUsd - cheapest) / cheapest) * 100 : 0;
      row.vsMostExpensive =
        mostExpensive > 0
          ? ((mostExpensive - row.monthlyUsd) / mostExpensive) * 100
          : 0;
    }
    return rows;
  });

  readonly providerDirectory = computed(() => {
    const offers = this.offers();
    return this.providers().map((provider) => {
      const providerOffers = offers.filter(
        (offer) => offer.providerId === provider.id,
      );
      const targetOffers = providerOffers.filter((offer) => {
        const family = this.availableFamilies().find(
          (item) => item.id === offer.familyId,
        );
        return family?.isDefault;
      });
      const eligible = targetOffers.filter((offer) => !offer.isAlternate);
      const byBlend = (a: PriceOffer, b: PriceOffer): number =>
        (blendedPrice(a) ?? Number.POSITIVE_INFINITY) -
        (blendedPrice(b) ?? Number.POSITIVE_INFINITY);
      // Custom providers may define a brand-new family, which is not one of the
      // tracked defaults. Feature their own cheapest offer instead.
      const ownEligible =
        provider.source === 'custom'
          ? providerOffers.filter((offer) => !offer.isAlternate)
          : [];
      const anyEligible =
        [...providerOffers.filter((offer) => !offer.isAlternate)].sort(byBlend)[0] ??
        null;
      const featured =
        eligible.find(
          (offer) =>
            offer.familyId === 'deepseek-v4.1-flash-1017' &&
            offer.variant === 'standard',
        ) ??
        eligible
          .filter((offer) => offer.variant === 'standard')
          .sort(byBlend)[0] ??
        // Abliterated / uncensored specialists have no standard offers, but
        // their builds should still be featured.
        [...eligible].sort(byBlend)[0] ??
        [...ownEligible].sort(byBlend)[0] ??
        anyEligible ??
        null;
      return {
        provider,
        offerCount: providerOffers.length,
        targetCount: targetOffers.length,
        featured,
        selected: this.selectedProviderIds().includes(provider.id),
      };
    });
  });

  readonly totalOffers = computed(() => this.offers().length);
  readonly visibleOfferCount = computed(() => this.visibleOffers().length);
  readonly totalProviders = computed(() => this.providers().length);

  constructor() {
    this.migrateDefaultSelection();
    void this.load();
  }

  /**
   * When the compiled default list changes, add the new default families to an
   * existing local selection once, and sort by provider / model name. Users who
   * removed a default later are not affected until the next list change.
   */
  private migrateDefaultSelection(): void {
    if (typeof localStorage === 'undefined') return;
    let storedFingerprint: string | null = null;
    try {
      storedFingerprint = localStorage.getItem(STORAGE_DEFAULTS_FINGERPRINT);
    } catch {
      // Ignore storage access failures.
    }
    if (storedFingerprint === DEFAULTS_FINGERPRINT) return;

    const defaults = defaultSelection();
    const current = this.selectedFamilyIds();
    const previousDefaults = storedFingerprint
      ? storedFingerprint.split(',').filter(Boolean)
      : [];
    const untouchedPrevDefaults =
      previousDefaults.length > 0 &&
      current.length === previousDefaults.length &&
      current.every((id) => previousDefaults.includes(id));

    if (untouchedPrevDefaults) {
      // The user had never customized the pills: replace the old default set
      // with the new leaderboard-based defaults.
      this.selectedFamilyIds.set(defaults);
      writeStorage(STORAGE_SELECTED, defaults);
      if (!defaults.includes(this.selectedFamilyId())) {
        this.selectedFamilyId.set(DEFAULT_ACTIVE_FAMILY);
        writeStorage(STORAGE_ACTIVE, DEFAULT_ACTIVE_FAMILY);
      }
    } else {
      const defaultIds = new Set(defaults);
      const hasDefaults = current.some((id) => defaultIds.has(id));
      if (hasDefaults) {
        const merged = [...current];
        for (const id of defaults) {
          if (!merged.includes(id)) merged.push(id);
        }
        const order = new Map(defaults.map((id, index) => [id, index]));
        const original = new Map(current.map((id, index) => [id, index]));
        merged.sort((a, b) => {
          const aOrder = order.get(a);
          const bOrder = order.get(b);
          if (aOrder !== undefined && bOrder !== undefined) {
            return aOrder - bOrder;
          }
          if (aOrder !== undefined) return -1;
          if (bOrder !== undefined) return 1;
          return (original.get(a) ?? 0) - (original.get(b) ?? 0);
        });
        this.selectedFamilyIds.set(merged);
        writeStorage(STORAGE_SELECTED, merged);
      }
    }

    try {
      localStorage.setItem(STORAGE_DEFAULTS_FINGERPRINT, DEFAULTS_FINGERPRINT);
    } catch {
      // Ignore storage access failures.
    }
  }

  async load(): Promise<void> {
    this.loading.set(true);
    this.error.set(null);
    try {
      const response = await fetch('data/prices.json', { cache: 'no-cache' });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const snapshot = (await response.json()) as PriceSnapshot;
      this.snapshot.set(snapshot);
      this.reconcileSelection();
    } catch (error) {
      this.error.set(
        `Could not load the bundled pricing snapshot (${(error as Error).message}).`,
      );
    } finally {
      this.loading.set(false);
    }
  }

  selectFamily(familyId: string): void {
    this.selectedFamilyId.set(familyId);
    this.variantFilter.set('all');
    writeStorage(STORAGE_ACTIVE, familyId);
  }

  addFamily(familyId: string): void {
    const current = this.selectedFamilyIds();
    if (!current.includes(familyId)) {
      const next = [...current, familyId];
      this.selectedFamilyIds.set(next);
      writeStorage(STORAGE_SELECTED, next);
    }
    this.selectFamily(familyId);
  }

  removeFamily(familyId: string): void {
    const next = this.selectedFamilyIds().filter((id) => id !== familyId);
    this.selectedFamilyIds.set(next);
    writeStorage(STORAGE_SELECTED, next);
    if (this.selectedFamilyId() === familyId) {
      const nextActive = next[0] ?? '';
      this.selectedFamilyId.set(nextActive);
      this.variantFilter.set('all');
      writeStorage(STORAGE_ACTIVE, nextActive);
    }
  }

  toggleFamily(familyId: string): void {
    if (this.selectedFamilyIds().includes(familyId)) {
      this.removeFamily(familyId);
    } else {
      this.addFamily(familyId);
    }
  }

  resetFamilies(): void {
    const defaults = defaultSelection();
    this.selectedFamilyIds.set(defaults);
    this.selectedFamilyId.set(DEFAULT_ACTIVE_FAMILY);
    this.variantFilter.set('all');
    this.baseVariants.set({});
    writeStorage(STORAGE_SELECTED, defaults);
    writeStorage(STORAGE_ACTIVE, DEFAULT_ACTIVE_FAMILY);
    writeStorage(STORAGE_BASE_VARIANTS, {});
    try {
      localStorage.setItem(STORAGE_DEFAULTS_FINGERPRINT, DEFAULTS_FINGERPRINT);
    } catch {
      // Ignore storage access failures.
    }
  }

  setIncludeAlternates(value: boolean): void {
    this.includeAlternates.set(value);
    writeStorage(STORAGE_ALTERNATES, value);
  }

  setVariantFilter(value: 'all' | OfferVariant): void {
    this.variantFilter.set(value);
  }

  setBaseVariant(value: string): void {
    const family = this.selectedFamily();
    if (!family) return;
    const next = { ...this.baseVariants(), [family.id]: value };
    this.baseVariants.set(next);
    writeStorage(STORAGE_BASE_VARIANTS, next);
    this.variantFilter.set('all');
  }

  addProvider(providerId: string): void {
    if (!this.providers().some((provider) => provider.id === providerId)) return;
    const current = this.selectedProviderIds();
    if (current.includes(providerId)) return;
    this.setProviderSelection([...current, providerId]);
  }

  removeProvider(providerId: string): void {
    this.setProviderSelection(
      this.selectedProviderIds().filter((id) => id !== providerId),
    );
  }

  toggleProvider(providerId: string): void {
    if (this.selectedProviderIds().includes(providerId)) {
      this.removeProvider(providerId);
    } else {
      this.addProvider(providerId);
    }
  }

  resetProviders(): void {
    this.selectAllProviders();
  }

  selectAllProviders(): void {
    this.setProviderSelection(this.providers().map((provider) => provider.id));
  }

  private setProviderSelection(ids: string[]): void {
    const wanted = new Set(ids);
    // Preserve the canonical provider order regardless of click order.
    const ordered = this.providers()
      .map((provider) => provider.id)
      .filter((id) => wanted.has(id));
    this.selectedProviderIds.set(ordered);
    writeStorage(STORAGE_PROVIDERS, ordered);
    this.variantFilter.set('all');
  }

  /** Create a user-entered provider with its first price offer. */
  addCustomProvider(
    details: CustomProviderDetails,
    offerDetails: CustomOfferDetails,
  ): { providerId: string; familyId: string } | null {
    const name = details.name.trim();
    if (
      !name ||
      (!details.pricingUrl.trim() && !details.apiUrl?.trim())
    ) {
      return null;
    }
    const verifiedAt = new Date().toISOString();
    const providerId = newCustomProviderId(name);
    const provider = buildCustomProvider(providerId, details, verifiedAt);
    const offer = buildCustomOffer(provider, offerDetails, verifiedAt);
    this.customProviders.update((records) => [
      ...records,
      { provider, offers: [offer] },
    ]);
    this.persistCustomProviders();
    this.focusCustomOffer(offer);
    return { providerId, familyId: offer.familyId };
  }

  /** Append another price offer to an existing custom provider. */
  addCustomOffer(
    providerId: string,
    offerDetails: CustomOfferDetails,
  ): { offerId: string; familyId: string } | null {
    const result = this.addCustomOffers(providerId, [offerDetails]);
    if (!result) return null;
    return { offerId: result.offerIds[0], familyId: result.familyIds[0] };
  }

  /** Append multiple price offers from an import to an existing provider. */
  addCustomOffers(
    providerId: string,
    offerDetails: CustomOfferDetails[],
  ): { offerIds: string[]; familyIds: string[] } | null {
    const record = this.customProviders().find(
      (item) => item.provider.id === providerId,
    );
    if (!record || !offerDetails.length) return null;
    const verifiedAt = new Date().toISOString();
    const offers = offerDetails.map((details) =>
      buildCustomOffer(record.provider, details, verifiedAt),
    );
    this.customProviders.update((records) =>
      records.map((item) =>
        item.provider.id === providerId
          ? { ...item, offers: [...item.offers, ...offers] }
          : item,
      ),
    );
    this.persistCustomProviders();
    this.focusCustomOffers(offers);
    return {
      offerIds: offers.map((offer) => offer.id),
      familyIds: offers.map((offer) => offer.familyId),
    };
  }

  /** Create a user-entered provider with several imported offers at once. */
  addCustomProviderWithOffers(
    details: CustomProviderDetails,
    offerDetails: CustomOfferDetails[],
  ): { providerId: string; familyIds: string[] } | null {
    const name = details.name.trim();
    if (
      !name ||
      (!details.pricingUrl.trim() && !details.apiUrl?.trim()) ||
      !offerDetails.length
    ) {
      return null;
    }
    const verifiedAt = new Date().toISOString();
    const providerId = newCustomProviderId(name);
    const provider = buildCustomProvider(providerId, details, verifiedAt);
    const offers = offerDetails.map((item) =>
      buildCustomOffer(provider, item, verifiedAt),
    );
    this.customProviders.update((records) => [
      ...records,
      { provider, offers },
    ]);
    this.persistCustomProviders();
    this.focusCustomOffers(offers);
    return {
      providerId,
      familyIds: offers.map((offer) => offer.familyId),
    };
  }

  /** Make newly entered custom offers visible in the comparison views. */
  private focusCustomOffers(offers: PriceOffer[]): void {
    if (!offers.length) return;
    this.addProvider(offers[0].providerId);
    const selected = new Set(this.selectedFamilyIds());
    for (const familyId of new Set(offers.map((offer) => offer.familyId))) {
      if (!selected.has(familyId)) {
        this.addFamily(familyId);
        selected.add(familyId);
      }
    }
    this.focusCustomOffer(offers[0]);
  }

  /** Make a newly entered custom offer visible in the comparison views. */
  private focusCustomOffer(offer: PriceOffer): void {
    this.addProvider(offer.providerId);
    this.addFamily(offer.familyId);
    const variant = detectModelVariant(
      offer.familyId,
      offer.modelId,
      offer.modelName,
    ).key;
    if (
      this.selectedBaseVariantOptions().some(
        (option) => option.value === variant,
      )
    ) {
      this.setBaseVariant(variant);
    }
  }

  /** Permanently delete a custom provider and all of its offers. */
  deleteCustomProvider(providerId: string): void {
    if (!this.customProviders().some((item) => item.provider.id === providerId)) {
      return;
    }
    this.customProviders.update((records) =>
      records.filter((item) => item.provider.id !== providerId),
    );
    this.persistCustomProviders();
    this.setProviderSelection(
      this.selectedProviderIds().filter((id) => id !== providerId),
    );
    this.reconcileSelection();
  }

  private persistCustomProviders(): void {
    writeStorage(STORAGE_CUSTOM_PROVIDERS, this.customProviders());
  }

  async refreshLive(): Promise<void> {
    const snapshot = this.snapshot();
    if (!snapshot || this.refreshing()) return;
    this.refreshing.set(true);
    this.refreshError.set(null);
    const now = new Date();
    const verifiedAt = now.toISOString();
    const generatedAtLocal = localIsoString(now);
    const generatedTimeZone = localTimeZone();
    const liveIds = new Set<string>(MODELS_DEV_PROVIDER_IDS);

    try {
      const refreshed = await Promise.all(
        MODELS_DEV_PROVIDER_IDS.map(async (providerId) => {
          const provider = snapshot.providers.find(
            (item) => item.id === providerId,
          );
          if (!provider) return [];
          const response = await fetch(
            `https://models.dev/experimental/v2.0/providers/${providerId}.json`,
            { cache: 'no-store' },
          );
          if (!response.ok) {
            throw new Error(`${providerId}: HTTP ${response.status}`);
          }
          const raw = await response.json();
          return normalizeModelsDevProvider(
            { ...provider, verifiedAt },
            raw,
            verifiedAt,
          );
        }),
      );

      const kept = snapshot.offers.filter(
        (offer) => !liveIds.has(offer.providerId),
      );
      this.snapshot.set({
        ...snapshot,
        generatedAt: verifiedAt,
        generatedAtLocal,
        generatedTimeZone,
        offers: [...kept, ...refreshed.flat()],
        providers: snapshot.providers.map((provider) =>
          liveIds.has(provider.id) ? { ...provider, verifiedAt } : provider,
        ),
      });
      this.reconcileSelection();
    } catch (error) {
      this.refreshError.set(
        `Live refresh failed (${(error as Error).message}). Showing the bundled snapshot.`,
      );
    } finally {
      this.refreshing.set(false);
    }
  }

  private reconcileSelection(): void {
    // Provider selection: keep an intentional empty selection, but drop ids
    // that no longer exist in the snapshot.
    const availableProviders = this.providers().map((provider) => provider.id);
    const providerIds = new Set(availableProviders);
    const storedProviders = this.selectedProviderIds();
    if (storedProviders.length) {
      const validProviders = storedProviders.filter((id) => providerIds.has(id));
      if (!validProviders.length) {
        this.setProviderSelection(availableProviders);
      } else if (validProviders.length !== storedProviders.length) {
        this.setProviderSelection(validProviders);
      }
    }

    const available = new Map(
      this.availableFamilies().map((family) => [family.id, family]),
    );
    const stored = this.selectedFamilyIds();
    let selected = stored.filter((id) => available.has(id));
    if (!selected.length && stored.length) {
      selected = defaultSelection().filter((id) => available.has(id));
    }
    if (
      selected.length !== stored.length ||
      selected.some((id, index) => id !== stored[index])
    ) {
      this.selectedFamilyIds.set(selected);
      writeStorage(STORAGE_SELECTED, selected);
    }

    const active = this.selectedFamilyId();
    if (!selected.includes(active)) {
      const nextActive = selected.includes(DEFAULT_ACTIVE_FAMILY)
        ? DEFAULT_ACTIVE_FAMILY
        : (selected[0] ?? '');
      this.selectedFamilyId.set(nextActive);
      writeStorage(STORAGE_ACTIVE, nextActive);
    }
  }
}
