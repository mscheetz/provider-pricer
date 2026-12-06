import {
  detectVariant,
  discoveredFamily,
  isAlternateOffer,
  type FamilyRule,
} from './catalog';
import type {
  ModelsDevModel,
  ModelsDevProvider,
  PriceOffer,
  ProviderInfo,
  RawScrapedModel,
} from './types';

const entityMap: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
  '#39': "'",
  '#x27': "'",
};

export function decodeEntities(value: string): string {
  return value
    .replace(/&#x([0-9a-f]+);/gi, (_, hex: string) =>
      String.fromCodePoint(Number.parseInt(hex, 16)),
    )
    .replace(/&#([0-9]+);/g, (_, dec: string) =>
      String.fromCodePoint(Number.parseInt(dec, 10)),
    )
    .replace(/&([a-z0-9#]+);/gi, (match, key: string) => entityMap[key] ?? match);
}

function stripTags(value: string): string {
  return decodeEntities(value.replace(/<[^>]+>/g, ' '))
    .replace(/\s+/g, ' ')
    .trim();
}

function numberFrom(value: string | undefined | null): number | null {
  if (!value) return null;
  const cleaned = value.replace(/[^0-9.]/g, '');
  if (!cleaned) return null;
  const parsed = Number.parseFloat(cleaned);
  return Number.isFinite(parsed) ? parsed : null;
}

function priceFrom(value: string | undefined | null): number | null {
  if (!value) return null;
  if (/free/i.test(value)) return 0;
  return numberFrom(value);
}

function contextFrom(value: string | undefined | null): number | null {
  if (!value) return null;
  const match = value.replace(/,/g, '').match(/([\d.]+)\s*([KMB])?/i);
  if (!match) return null;
  const base = Number.parseFloat(match[1]);
  if (!Number.isFinite(base)) return null;
  const unit = (match[2] ?? '').toUpperCase();
  if (unit === 'M') return Math.round(base * 1_000_000);
  if (unit === 'B') return Math.round(base * 1_000_000_000);
  if (unit === 'K') return Math.round(base * 1_000);
  return Math.round(base);
}

export function parseAbliterator(html: string): RawScrapedModel[] {
  const models: RawScrapedModel[] = [];
  const blocks = html.matchAll(/<div class="hmodel">([\s\S]*?)<\/div>/g);
  for (const [, block] of blocks) {
    const id = block.match(/<code>([^<]+)<\/code>/)?.[1]?.trim();
    const name = block.match(/<a href="\/models\/[^"]+">([^<]+)<\/a>/)?.[1];
    if (!id || !name) continue;
    const cost = block.match(/\$([\d.,]+)\s*in[^$]*\$([\d.,]+)\s*cached[^$]*\$([\d.,]+)\s*out/i);
    if (!cost) continue;
    const contextText = block.match(/([\d.]+[KMB]?)\s*context/i)?.[1] ?? null;
    models.push({
      id,
      name: decodeEntities(name).trim(),
      input: priceFrom(cost[1]),
      cacheRead: priceFrom(cost[2]),
      output: priceFrom(cost[3]),
      context: contextFrom(contextText),
    });
  }
  return models;
}

export function parseLutheos(html: string): RawScrapedModel[] {
  const models: RawScrapedModel[] = [];
  const rows = html.matchAll(
    /<tr[^>]*id="price-([^"]+)"[^>]*>([\s\S]*?)<\/tr>/g,
  );
  for (const [, id, body] of rows) {
    const cells = new Map<string, string>();
    for (const cell of body.matchAll(
      /<td[^>]*data-col="([^"]+)"[^>]*>([\s\S]*?)<\/td>/g,
    )) {
      cells.set(cell[1], stripTags(cell[2]));
    }
    const name = body.match(/<a[^>]*>([^<]+)<\/a>/)?.[1];
    if (!name) continue;
    models.push({
      id,
      name: decodeEntities(name).trim(),
      input: priceFrom(cells.get('input')),
      cacheRead: priceFrom(cells.get('cacheRead')),
      output: priceFrom(cells.get('output')),
      context: contextFrom(cells.get('context')),
    });
  }
  return models;
}

const ALLMODELS_FEE = 1.055;

export function parseAllModels(html: string): RawScrapedModel[] {
  const models: RawScrapedModel[] = [];
  const cards = html.matchAll(
    /<a class="model-catalog-card[^"]*"[^>]*href="([^"]+)"[\s\S]*?<h3>([^<]+)<\/h3>[\s\S]*?<code class="route-id">([^<]+)<\/code>[\s\S]*?<div class="model-meta">([\s\S]*?)<\/div>/g,
  );
  for (const [, , name, id, metaHtml] of cards) {
    const meta = stripTags(metaHtml);
    const input = priceFrom(meta.match(/\$([\d.,]+)\s*\/M\s*input/i)?.[1]);
    const output = priceFrom(meta.match(/\$([\d.,]+)\s*\/M\s*output/i)?.[1]);
    if (input === null || output === null) continue;
    models.push({
      id: decodeEntities(id),
      name: decodeEntities(name).trim(),
      input: input * ALLMODELS_FEE,
      output: output * ALLMODELS_FEE,
      cacheRead: null,
      context: contextFrom(meta.match(/([\d.]+[KMB]?)\s*tokens\s*context/i)?.[1]),
      note: 'Includes AllModels’ 5.5% platform fee',
    });
  }
  return models;
}

export function parseUnlid(html: string): RawScrapedModel[] {
  const models: RawScrapedModel[] = [];
  const rows = html.matchAll(/<tr id="([^"]+)"([^>]*)>/g);
  for (const [, id, attrs] of rows) {
    const attr = (key: string): string | null => {
      const match = attrs.match(new RegExp(`data-${key}="([^"]*)"`));
      return match ? decodeEntities(match[1]) : null;
    };
    const name = attr('name');
    const input = numberFrom(attr('in'));
    const output = numberFrom(attr('out'));
    if (!name || input === null || output === null) continue;
    models.push({
      id,
      name: name.trim(),
      input,
      output,
      cacheRead: numberFrom(attr('cached')),
      context: numberFrom(attr('ctx')),
      variantHint: attr('build'),
    });
  }
  return models;
}

export function parseUncensoredLlm(html: string): RawScrapedModel[] {
  const models: RawScrapedModel[] = [];
  const tbodyIndex = html.indexOf('<tbody');
  if (tbodyIndex === -1) return models;
  const rows = html.slice(tbodyIndex).matchAll(/<tr role="row">([\s\S]*?)<\/tr>/g);
  for (const [, row] of rows) {
    const cells = new Map<string, string>();
    for (const cell of row.matchAll(
      /<td[^>]*data-label="([^"]+)"[^>]*>([\s\S]*?)<\/td>/g,
    )) {
      cells.set(cell[1], stripTags(cell[2]));
    }
    const modelCell = row.match(/<td[^>]*data-label="Model"[^>]*>([\s\S]*?)<\/td>/)?.[1] ?? '';
    const name = modelCell.match(/<a[^>]*>([^<]+)<\/a>/)?.[1];
    const id = modelCell.match(/class="ed-meta"[^>]*>([^<]+)</)?.[1];
    if (!name || !id) continue;
    const input = priceFrom(cells.get('Input $/M'));
    const output = priceFrom(cells.get('Output $/M'));
    if (input === null || output === null) continue;
    models.push({
      id: decodeEntities(id).trim(),
      name: decodeEntities(name).trim(),
      input,
      output,
      cacheRead: null,
      context: contextFrom(cells.get('Context')),
      variantHint: cells.get('Build') ?? null,
    });
  }
  return models;
}

export function normalizeModelsDevProvider(
  provider: ProviderInfo,
  raw: ModelsDevProvider,
  verifiedAt: string,
  rules?: FamilyRule[],
): PriceOffer[] {
  const offers: PriceOffer[] = [];
  for (const model of Object.values(raw.models ?? {})) {
    if (model.type && model.type !== 'chat') continue;
    const offer = buildOffer(
      provider,
      {
        id: model.id,
        name: model.name,
        input: model.cost?.text?.input?.price ?? null,
        output: model.cost?.text?.output?.price ?? null,
        cacheRead: model.cost?.text?.input?.cache?.read ?? null,
        cacheWrite: model.cost?.text?.input?.cache?.write ?? null,
        context: model.limit?.context ?? null,
        canonicalId: model.canonical_id ?? null,
      },
      verifiedAt,
      rules,
    );
    if (offer) offers.push(offer);
  }
  return offers;
}

export function normalizeScrapedProvider(
  provider: ProviderInfo,
  models: RawScrapedModel[],
  verifiedAt: string,
  rules?: FamilyRule[],
): PriceOffer[] {
  const offers: PriceOffer[] = [];
  for (const model of models) {
    const offer = buildOffer(
      provider,
      {
        ...model,
        canonicalId: null,
      },
      verifiedAt,
      rules,
    );
    if (offer) offers.push(offer);
  }
  return offers;
}

interface OfferSeed {
  id: string;
  name: string;
  input: number | null;
  output: number | null;
  cacheRead: number | null;
  cacheWrite?: number | null;
  context: number | null;
  canonicalId?: string | null;
  note?: string | null;
}

function buildOffer(
  provider: ProviderInfo,
  seed: OfferSeed,
  verifiedAt: string,
  rules?: FamilyRule[],
): PriceOffer | null {
  if (seed.input === null && seed.output === null) return null;
  const family = discoveredFamily(
    provider.id,
    seed.id,
    seed.name,
    seed.canonicalId ?? null,
  );
  const variant = detectVariant(seed.id, seed.name);
  return {
    id: `${provider.id}:${seed.id}`,
    providerId: provider.id,
    providerName: provider.name,
    modelId: seed.id,
    modelName: seed.name,
    canonicalId: seed.canonicalId ?? null,
    familyId: family.familyId,
    familyName: family.familyName,
    variant: variant.variant,
    variantLabel: variant.variantLabel,
    input: seed.input,
    output: seed.output,
    cacheRead: seed.cacheRead,
    cacheWrite: seed.cacheWrite ?? null,
    context: seed.context,
    sourceUrl: provider.pricingUrl,
    verifiedAt,
    source: provider.source,
    isAlternate: isAlternateOffer({ id: seed.id, name: seed.name }),
    note: seed.note ?? null,
  };
}
