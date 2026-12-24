import type { RawScrapedModel } from './types';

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
    const cost = block.match(
      /\$([\d.,]+)\s*in[^$]*\$([\d.,]+)\s*cached[^$]*\$([\d.,]+)\s*out/i,
    );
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
  // Current Lutheos pages also expose this clean Markdown table at
  // /en/pricing.md; parse it when the HTML is the Markdown source.
  if (/^\s*#\s+Pricing/m.test(html) && html.includes('|')) {
    const models: RawScrapedModel[] = [];
    for (const line of html.split(/\r?\n/)) {
      if (!line.startsWith('|')) continue;
      const cells = line
        .split('|')
        .slice(1, -1)
        .map((cell) => cell.trim());
      if (cells.length < 7) continue;
      const modelCell = cells[0];
      const link = modelCell.match(/\[([^\]]+)\]\((https?:\/\/[^)]+\/models\/([^)/]+))\)/);
      if (!link) continue;
      const name = link[1].trim();
      if (/^(with the .*plan|model)$/i.test(name)) continue;
      // Plan-discount rows have an empty context cell.
      if (!cells[1]) continue;
      const id = link[3];
      models.push({
        id,
        name,
        input: priceFrom(cells[4]),
        cacheRead: priceFrom(cells[5]),
        output: priceFrom(cells[6]),
        context: contextFrom(cells[1]),
      });
    }
    if (models.length) return models;
  }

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
  const rows = html
    .slice(tbodyIndex)
    .matchAll(/<tr role="row"[^>]*>([\s\S]*?)<\/tr>/g);
  for (const [, row] of rows) {
    const cleanedRow = row.replace(
      /<span[^>]*class="ed-cell-label"[^>]*>[\s\S]*?<\/span>/g,
      '',
    );
    const cells = new Map<string, string>();
    for (const cell of cleanedRow.matchAll(
      /<td[^>]*data-label="([^"]+)"[^>]*>([\s\S]*?)<\/td>/g,
    )) {
      cells.set(cell[1], stripTags(cell[2]));
    }
    const modelCell =
      cleanedRow.match(
        /<td[^>]*data-label="Model"[^>]*>([\s\S]*?)<\/td>/,
      )?.[1] ?? '';
    const id = modelCell.match(/class="ed-meta"[^>]*>([^<]+)</)?.[1];
    const titleMatch = modelCell.match(
      /class="ed-catalog-title"[^>]*>([\s\S]*?)<\/span>\s*<span[^>]*class="ed-meta"/,
    )?.[1];
    const legacyName = modelCell.match(/<a[^>]*>([^<]+)<\/a>/)?.[1];
    const name = titleMatch ? stripTags(titleMatch) : legacyName;
    if (!name || !id) continue;
    const input = priceFrom(cells.get('Input $/M'));
    const output = priceFrom(cells.get('Output $/M'));
    if (input === null || output === null) continue;
    const buildCell = cells.get('Build') ?? '';
    const buildKind =
      /Uncensored/i.test(buildCell)
        ? 'Uncensored'
        : /Abliterated|Heretic/i.test(buildCell)
          ? 'Abliterated'
          : null;
    models.push({
      id: decodeEntities(id).trim(),
      name: decodeEntities(name).trim(),
      input,
      output,
      cacheRead: null,
      context: contextFrom(cells.get('Context')),
      variantHint: buildKind,
    });
  }
  return models;
}

/**
 * OpenUncensored publishes an OpenAI-style model list at
 * https://api.openuncensored.com/v1/models. Its `pricing` values are USD per
 * token (strings), so they are converted to USD per 1M tokens here.
 */
export function parseOpenUncensoredModels(payload: string): RawScrapedModel[] {
  let parsed: unknown;
  try {
    parsed = JSON.parse(payload);
  } catch {
    return [];
  }
  const data =
    parsed && typeof parsed === 'object' && Array.isArray(
      (parsed as { data?: unknown }).data,
    )
      ? ((parsed as { data: unknown[] }).data)
      : [];
  const models: RawScrapedModel[] = [];
  for (const item of data) {
    if (!item || typeof item !== 'object') continue;
    const model = item as Record<string, unknown>;
    const id = typeof model['id'] === 'string' ? model['id'].trim() : '';
    if (!id) continue;
    if (model['available'] === false) continue;
    const modality =
      typeof model['modality'] === 'string' ? model['modality'] : 'text';
    if (modality !== 'text') continue;

    const pricing =
      model['pricing'] && typeof model['pricing'] === 'object'
        ? (model['pricing'] as Record<string, unknown>)
        : {};
    const perToken = (value: unknown): number | null => {
      if (value === null || value === undefined || value === '') return null;
      const number = typeof value === 'number' ? value : Number(value);
      if (!Number.isFinite(number) || number < 0) return null;
      return Math.round(number * 1_000_000 * 1_000_000) / 1_000_000;
    };
    const input = perToken(pricing['prompt'] ?? pricing['input']);
    const output = perToken(pricing['completion'] ?? pricing['output']);
    if (input === null || output === null) continue;
    const cacheReadValue =
      pricing['cache_read'] ??
      pricing['cacheRead'] ??
      pricing['input_cache_read'] ??
      pricing['inputCacheRead'] ??
      pricing['cached_input'] ??
      pricing['cachedInput'] ??
      pricing['prompt_cache_read'];
    const cacheWriteValue =
      pricing['cache_write'] ??
      pricing['cacheWrite'] ??
      pricing['input_cache_write'] ??
      pricing['inputCacheWrite'] ??
      pricing['cache_creation'];
    const cacheReadRaw = perToken(cacheReadValue);
    const cacheWriteRaw = perToken(cacheWriteValue);

    const contextValue =
      model['context_length'] ?? model['context'] ?? model['context_window'];
    const context =
      typeof contextValue === 'number' && Number.isFinite(contextValue)
        ? Math.round(contextValue)
        : contextFrom(
            typeof contextValue === 'string' ? contextValue : null,
          );

    const name =
      typeof model['name'] === 'string' && model['name'].trim()
        ? model['name'].trim()
        : id;

    models.push({
      id,
      name,
      input,
      output,
      // Explicit zero usually means caching is not offered, so treat it as
      // unpublished rather than free cached input.
      cacheRead:
        cacheReadRaw !== null && cacheReadRaw > 0 ? cacheReadRaw : null,
      cacheWrite:
        cacheWriteRaw !== null && cacheWriteRaw > 0 ? cacheWriteRaw : null,
      context,
      variantHint:
        typeof model['tags'] === 'string'
          ? model['tags']
          : Array.isArray(model['tags'])
            ? model['tags'].join(' ')
            : null,
    });
  }
  return models;
}
