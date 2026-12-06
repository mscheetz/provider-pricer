import { normalizeUrl } from './custom-provider';

export interface ImportedOffer {
  modelName: string;
  input: number;
  output: number;
  cacheRead: number | null;
  cacheWrite: number | null;
  context: number | null;
  note: string | null;
}

export interface PricingImportResult {
  providerName: string | null;
  offers: ImportedOffer[];
  format: 'json' | 'html' | 'text';
  /** The URL that produced these offers, when fetched. */
  sourceUrl?: string;
}

const PRICE_PATTERN = /\$\s*([0-9][0-9,]*(?:\.[0-9]+)?)/g;

interface PriceUnit {
  /** Multiply the displayed number to get USD per 1M tokens. */
  multiplier: number;
  /** The page displays cents rather than dollars. */
  cents: boolean;
}

function roundPrice(price: number): number {
  return Math.round(price * 1_000_000) / 1_000_000;
}

function parseMoney(value: unknown): number | null {
  if (typeof value === 'number') {
    return Number.isFinite(value) && value >= 0 ? value : null;
  }
  if (typeof value !== 'string') return null;
  const match = /([0-9][0-9,]*(?:\.[0-9]+)?)/.exec(value);
  if (!match) return null;
  const parsed = Number(match[1].replace(/,/g, ''));
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : null;
}

/** Detect a price unit such as "per 1K tokens", "$/1M" or "per token". */
function detectUnitScale(text: string): PriceUnit | null {
  const normalized = text.toLowerCase().replace(/\s+/g, ' ');
  const cents = /¢|\bcents?\b/.test(normalized);
  if (
    /(?:per|\/)\s*(?:1m|1 m|million|1,000,000)\b/.test(normalized) ||
    /\bper million tokens?\b/.test(normalized) ||
    /\b1m tokens?\b/.test(normalized)
  ) {
    return { multiplier: 1, cents };
  }
  if (
    /(?:per|\/)\s*(?:1k|1 k|thousand|1,000)\b/.test(normalized) ||
    /\bper thousand tokens?\b/.test(normalized) ||
    /\b1k tokens?\b/.test(normalized)
  ) {
    return { multiplier: 1_000, cents };
  }
  if (/(?:per|\/)\s*token\b/.test(normalized)) {
    return { multiplier: 1_000_000, cents };
  }
  return cents ? { multiplier: 1, cents } : null;
}

function priceAfterLabel(
  text: string,
  label: RegExp,
  unit: PriceUnit | null,
): number | null {
  const expression = new RegExp(
    `(?:${label.source})[^$]{0,45}\\$\\s*([0-9][0-9,]*(?:\\.[0-9]+)?)`,
    'i',
  );
  const match = expression.exec(text);
  if (!match) return null;
  return priceWithUnit(
    match[1],
    detectUnitScale(text) ?? unit,
  );
}

/** Convert a likely per-token price to USD per 1M tokens. */
function perMillion(value: unknown): number | null {
  const raw = parseMoney(value);
  if (raw === null) return null;
  const cents = typeof value === 'string' && /¢|\bcents?\b/i.test(value);
  const amount = cents ? raw / 100 : raw;
  if (typeof value === 'string') {
    if (/per\s*(1m|million)|1m\s*tokens|\/\s*1m/i.test(value)) {
      return roundPrice(amount);
    }
    if (/per\s*(1k|thousand)|1k\s*tokens|\/\s*1k/i.test(value)) {
      return roundPrice(amount * 1_000);
    }
    if (/per\s*token|\/\s*token/i.test(value)) {
      return roundPrice(amount * 1_000_000);
    }
  }
  // Most JSON APIs publish tiny per-token values. Larger values are already
  // per-million list prices.
  if (amount > 0 && amount < 0.001) return roundPrice(amount * 1_000_000);
  return roundPrice(amount);
}

/** Convert a displayed HTML/text price using an explicit or inline unit. */
function priceWithUnit(
  value: unknown,
  unit: PriceUnit | null,
): number | null {
  const raw = parseMoney(value);
  if (raw === null) return null;
  const detected =
    unit ??
    (typeof value === 'string' ? detectUnitScale(value) : null);
  if (!detected) return roundPrice(raw);
  return roundPrice(
    (detected.cents ? raw / 100 : raw) * detected.multiplier,
  );
}

function cleanName(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const name = value.replace(/\s+/g, ' ').trim();
  if (name.length < 2 || name.length > 90) return null;
  if (!/[a-z]/i.test(name)) return null;
  if (
    /^(pricing|price|plans?|credits?|api|docs?|login|sign up|contact)$/i.test(
      name,
    ) ||
    /\b(plan|pricing|credits?)\b/i.test(name)
  ) {
    return null;
  }
  return name;
}

function parseContext(value: unknown): number | null {
  if (typeof value === 'number') {
    return Number.isFinite(value) && value >= 0 ? Math.round(value) : null;
  }
  if (typeof value !== 'string') return null;
  const match = /([0-9][0-9,]*(?:\.[0-9]+)?)\s*([km])?/i.exec(value);
  if (!match) return null;
  const raw = Number(match[1].replace(/,/g, ''));
  if (!Number.isFinite(raw) || raw < 0) return null;
  const unit = match[2]?.toLowerCase();
  if (unit === 'm') return Math.round(raw * 1_000_000);
  if (unit === 'k') return Math.round(raw * 1_000);
  return Math.round(raw);
}

function recordName(record: Record<string, unknown>): string | null {
  for (const key of [
    'name',
    'model_name',
    'modelName',
    'display_name',
    'displayName',
    'title',
    'model',
    'id',
    'slug',
  ]) {
    const name = cleanName(record[key]);
    if (name) return name;
  }
  return null;
}

function recordPrice(
  record: Record<string, unknown>,
  keys: string[],
): number | null {
  for (const key of keys) {
    const value = record[key];
    if (value === undefined || value === null) continue;
    const parsed = perMillion(value);
    if (parsed !== null) return parsed;
  }
  return null;
}

function looksLikeModel(record: Record<string, unknown>): boolean {
  if (!recordName(record)) return false;
  const pricing =
    record['pricing'] && typeof record['pricing'] === 'object'
      ? (record['pricing'] as Record<string, unknown>)
      : null;
  const input = recordPrice(pricing ?? record, [
    'input',
    'input_price',
    'inputPrice',
    'input_cost',
    'inputCost',
    'input_per_1m',
    'prompt',
    'prompt_price',
    'promptPrice',
    'prompt_per_token',
  ]);
  const output = recordPrice(pricing ?? record, [
    'output',
    'output_price',
    'outputPrice',
    'output_cost',
    'outputCost',
    'output_per_1m',
    'completion',
    'completion_price',
    'completionPrice',
    'completion_per_token',
  ]);
  return input !== null && output !== null;
}

function offerFromRecord(record: Record<string, unknown>): ImportedOffer | null {
  const modelName = recordName(record);
  if (!modelName) return null;
  const pricing =
    record['pricing'] && typeof record['pricing'] === 'object'
      ? (record['pricing'] as Record<string, unknown>)
      : null;
  const source = pricing ?? record;
  const input = recordPrice(source, [
    'input',
    'input_price',
    'inputPrice',
    'input_cost',
    'inputCost',
    'input_per_1m',
    'prompt',
    'prompt_price',
    'promptPrice',
    'prompt_per_token',
  ]);
  const output = recordPrice(source, [
    'output',
    'output_price',
    'outputPrice',
    'output_cost',
    'outputCost',
    'output_per_1m',
    'completion',
    'completion_price',
    'completionPrice',
    'completion_per_token',
  ]);
  if (input === null || output === null) return null;

  const cacheRead = recordPrice(source, [
    'cache_read',
    'cacheRead',
    'cached_input',
    'cachedInput',
    'input_cache_read',
    'inputCacheRead',
    'cache',
    'cached',
  ]);
  const cacheWrite = recordPrice(source, [
    'cache_write',
    'cacheWrite',
    'cache_creation',
    'cacheCreation',
    'input_cache_write',
    'inputCacheWrite',
  ]);
  const contextKeys = [
    'context_length',
    'contextLength',
    'context_window',
    'contextWindow',
    'context',
  ];
  let context: number | null = null;
  for (const key of contextKeys) {
    if (record[key] === undefined || record[key] === null) continue;
    context = parseContext(record[key]);
    if (context !== null) break;
  }

  return {
    modelName,
    input,
    output,
    cacheRead,
    cacheWrite,
    context,
    note: null,
  };
}

function collectModelRecords(
  value: unknown,
  depth = 0,
  out: Record<string, unknown>[] = [],
): Record<string, unknown>[] {
  if (out.length >= 500 || depth > 6 || value === null) return out;
  if (Array.isArray(value)) {
    for (const item of value) collectModelRecords(item, depth + 1, out);
    return out;
  }
  if (typeof value !== 'object') return out;
  const record = value as Record<string, unknown>;
  if (looksLikeModel(record)) {
    out.push(record);
    return out;
  }
  const preferred = ['data', 'models', 'items', 'results', 'providers', 'model'];
  const visited = new Set<string>();
  for (const key of preferred) {
    if (key in record) {
      visited.add(key);
      collectModelRecords(record[key], depth + 1, out);
    }
  }
  if (out.length === 0) {
    for (const [key, child] of Object.entries(record)) {
      if (visited.has(key) || !child || typeof child !== 'object') continue;
      collectModelRecords(child, depth + 1, out);
    }
  }
  return out;
}

function dedupe(offers: ImportedOffer[]): ImportedOffer[] {
  const seen = new Set<string>();
  const result: ImportedOffer[] = [];
  for (const offer of offers) {
    const key = `${offer.modelName.toLowerCase()}|${offer.input}|${offer.output}`;
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(offer);
  }
  return result.slice(0, 500);
}

function parseJson(
  value: unknown,
  providerName: string | null,
): PricingImportResult {
  const records = collectModelRecords(value);
  const offers = records
    .map((record) => offerFromRecord(record))
    .filter((offer): offer is ImportedOffer => Boolean(offer));
  return {
    providerName:
      providerName ??
      (typeof (value as Record<string, unknown>)?.['provider_name'] === 'string'
        ? cleanName((value as Record<string, unknown>)['provider_name'])
        : null),
    offers: dedupe(offers),
    format: 'json',
  };
}

function headerIndexes(cells: string[]): {
  model: number;
  input: number;
  cacheRead: number;
  cacheWrite: number;
  output: number;
  context: number;
} {
  const find = (patterns: RegExp[]): number =>
    cells.findIndex((cell) =>
      patterns.some((pattern) => pattern.test(cell.toLowerCase())),
    );
  return {
    model: find([/\bmodel\b/, /\bname\b/]),
    input: find([/\binput\b/, /\bprompt\b/]),
    cacheRead: find([/\bcache(d)?\s*(read|input)?\b/, /\bcached\b/]),
    cacheWrite: find([/\bcache(d)?\s*write\b/, /\bcache\s*creation\b/]),
    output: find([/\boutput\b/, /\bcompletion\b/]),
    context: find([/\bcontext\b/, /\bwindow\b/]),
  };
}

function offerFromCells(
  cells: string[],
  indexes: ReturnType<typeof headerIndexes> | null,
  unit: PriceUnit | null = null,
): ImportedOffer | null {
  const cleaned = cells.map((cell) => cell.replace(/\s+/g, ' ').trim());
  let name: string | null = null;
  let input: number | null = null;
  let output: number | null = null;
  let cacheRead: number | null = null;
  let cacheWrite: number | null = null;
  let context: number | null = null;

  if (indexes && indexes.model >= 0) {
    name = cleanName(cleaned[indexes.model]);
    if (indexes.input >= 0) input = priceWithUnit(cleaned[indexes.input], unit);
    if (indexes.output >= 0) output = priceWithUnit(cleaned[indexes.output], unit);
    if (indexes.cacheRead >= 0) {
      cacheRead = priceWithUnit(cleaned[indexes.cacheRead], unit);
    }
    if (indexes.cacheWrite >= 0) {
      cacheWrite = priceWithUnit(cleaned[indexes.cacheWrite], unit);
    }
    if (indexes.context >= 0) {
      context = parseContext(cleaned[indexes.context]);
    }
  }

  // Explicit labels are more reliable than column order, especially when a
  // card or row packs several labelled prices into one cell.
  const rowText = cleaned.join(' ');
  const labelledInput = priceAfterLabel(
    rowText,
    /(?<!cached\s)\binput\b/,
    unit,
  );
  const labelledOutput = priceAfterLabel(rowText, /\boutput\b/, unit);
  const labelledCacheRead = priceAfterLabel(
    rowText,
    /\bcached\s*input\b|\bcache\s*read\b/,
    unit,
  );
  const labelledCacheWrite = priceAfterLabel(
    rowText,
    /\bcache\s*write\b|\bcache\s*creation\b/,
    unit,
  );
  if (labelledInput !== null) input = labelledInput;
  if (labelledOutput !== null) output = labelledOutput;
  if (labelledCacheRead !== null) cacheRead = labelledCacheRead;
  if (labelledCacheWrite !== null) cacheWrite = labelledCacheWrite;
  if (context === null) {
    const contextMatch =
      /\b(?:context|window)\b[^0-9]{0,25}([0-9][0-9,]*(?:\.[0-9]+)?)\s*([km])?/i.exec(
        rowText,
      );
    if (contextMatch) {
      context = parseContext(`${contextMatch[1]}${contextMatch[2] ?? ''}`);
    }
  }

  if (!name) {
    const candidate = cleaned.find((cell) => {
      PRICE_PATTERN.lastIndex = 0;
      return !PRICE_PATTERN.test(cell) && Boolean(cleanName(cell));
    });
    PRICE_PATTERN.lastIndex = 0;
    name = cleanName(candidate ?? '');
  }

  if (input === null || output === null) {
    const labeled = cleaned.map((cell) => cell.toLowerCase());
    const priceAt = (index: number): number | null =>
      priceWithUnit(cleaned[index], unit);
    for (let index = 0; index < cleaned.length; index += 1) {
      const label = labeled[index];
      const value = priceAt(index);
      if (value === null) continue;
      if (input === null && /\b(in|input|prompt)\b/.test(label)) input = value;
      if (output === null && /\b(out|output|completion)\b/.test(label)) {
        output = value;
      }
      if (cacheRead === null && /\bcache\b/.test(label) && !/write|creation/.test(label)) {
        cacheRead = value;
      }
      if (cacheWrite === null && /cache.*(write|creation)/.test(label)) {
        cacheWrite = value;
      }
    }
  }

  if (input === null || output === null) {
    const prices: number[] = [];
    for (const cell of cleaned) {
      PRICE_PATTERN.lastIndex = 0;
      let match: RegExpExecArray | null;
      while ((match = PRICE_PATTERN.exec(cell)) !== null) {
        const raw = Number(match[1].replace(/,/g, ''));
        if (!Number.isFinite(raw)) continue;
        prices.push(
          unit
            ? roundPrice((unit.cents ? raw / 100 : raw) * unit.multiplier)
            : raw,
        );
      }
    }
    if (input === null && prices.length) input = prices[0];
    if (output === null && prices.length > 1) output = prices[1];
    if (cacheRead === null && prices.length > 2) cacheRead = prices[2];
  }

  if (!name || input === null || output === null) return null;
  return { modelName: name, input, output, cacheRead, cacheWrite, context, note: null };
}

function parseHtmlDocument(
  doc: Document,
  pageUnit: PriceUnit | null,
): ImportedOffer[] {
  const offers: ImportedOffer[] = [];

  // Tables are the most reliable generic source.
  for (const table of Array.from(doc.querySelectorAll('table'))) {
    const rows = Array.from(table.querySelectorAll('tr'));
    if (!rows.length) continue;
    const header = rows[0];
    const headerCells = Array.from(header.querySelectorAll('th, td')).map(
      (cell) => cell.textContent ?? '',
    );
    const indexes = headerIndexes(headerCells);
    const tableUnit =
      detectUnitScale(
        `${headerCells.join(' ')} ${table.querySelector('caption')?.textContent ?? ''}`,
      ) ?? pageUnit;
    const firstRowIsHeader =
      header.querySelectorAll('th').length > 0 || indexes.model >= 0;
    const dataRows = firstRowIsHeader ? rows.slice(1) : rows;
    for (const row of dataRows) {
      const cells = Array.from(row.querySelectorAll('th, td')).map(
        (cell) => cell.textContent ?? '',
      );
      if (cells.length < 2) continue;
      if (cells.some((cell) => /\b(enterprise|custom|contact sales)\b/i.test(cell))) {
        continue;
      }
      const offer = offerFromCells(
        cells,
        indexes.model >= 0 || indexes.input >= 0 || indexes.output >= 0
          ? indexes
          : null,
        tableUnit,
      );
      if (offer) offers.push(offer);
    }
  }

  if (offers.length) return offers;

  // Fallback: repeated cards/list items that contain a heading and two prices.
  const candidates = Array.from(
    doc.querySelectorAll(
      'article, li, [class*="model-card"], [class*="modelCard"], [class*="pricing-card"], [class*="price-card"]',
    ),
  );
  for (const card of candidates) {
    const text = (card.textContent ?? '').replace(/\s+/g, ' ').trim();
    PRICE_PATTERN.lastIndex = 0;
    const priceCount = (text.match(PRICE_PATTERN) ?? []).length;
    if (priceCount < 2) continue;
    if (!/\b(input|output|prompt|completion)\b/i.test(text)) continue;
    const heading =
      card.querySelector('h2, h3, h4, h5, strong, a, [class*="name"], [class*="title"]')
        ?.textContent ?? '';
    const name = cleanName(heading);
    if (!name) continue;
    const inputMatch = /\b(?:input|prompt)\b[^$]{0,30}(\$[0-9][0-9,]*(?:\.[0-9]+)?)/i.exec(text);
    const outputMatch = /\b(?:output|completion)\b[^$]{0,30}(\$[0-9][0-9,]*(?:\.[0-9]+)?)/i.exec(text);
    if (!inputMatch || !outputMatch) continue;
    const unit = detectUnitScale(text) ?? pageUnit;
    const offer: ImportedOffer = {
      modelName: name,
      input: priceWithUnit(inputMatch[1], unit) ?? 0,
      output: priceWithUnit(outputMatch[1], unit) ?? 0,
      cacheRead: null,
      cacheWrite: null,
      context: null,
      note: null,
    };
    offers.push(offer);
  }
  return offers;
}

function parseTextLines(
  text: string,
  pageUnit: PriceUnit | null,
): ImportedOffer[] {
  const offers: ImportedOffer[] = [];
  const lines = text
    .split(/\r?\n/)
    .map((line) => line.replace(/\s+/g, ' ').trim())
    .filter(Boolean);

  const offerFromLine = (line: string): ImportedOffer | null => {
    PRICE_PATTERN.lastIndex = 0;
    const matches = [...line.matchAll(PRICE_PATTERN)];
    if (matches.length < 2) return null;
    const beforePrice = line.slice(0, matches[0].index).trim();
    const name = cleanName(beforePrice.replace(/[-–—|:]+$/, ''));
    if (!name) return null;
    const inputMatch = /\b(?:input|prompt)\b/i.test(line);
    const outputMatch = /\b(?:output|completion)\b/i.test(line);
    const unit = detectUnitScale(line) ?? pageUnit;
    const first = priceWithUnit(matches[0][0], unit);
    const second = priceWithUnit(matches[1][0], unit);
    if (first === null || second === null) return null;
    return {
      modelName: name,
      input: inputMatch || !outputMatch ? first : second,
      output: outputMatch ? second : first,
      cacheRead: null,
      cacheWrite: null,
      context: null,
      note: null,
    };
  };

  for (const line of lines) {
    const offer = offerFromLine(line);
    if (offer) offers.push(offer);
  }

  // Name on one line, prices on the next lines (copy/pasted rendered pages).
  if (!offers.length) {
    for (let index = 0; index < lines.length - 1; index += 1) {
      const name = cleanName(lines[index]);
      if (!name || /\$/.test(lines[index])) continue;
      const block = lines.slice(index + 1, index + 4).join(' ');
      const inputMatch = /\b(?:input|prompt)\b[^$]{0,20}(\$[0-9][0-9,]*(?:\.[0-9]+)?)/i.exec(block);
      const outputMatch = /\b(?:output|completion)\b[^$]{0,20}(\$[0-9][0-9,]*(?:\.[0-9]+)?)/i.exec(block);
      if (!inputMatch || !outputMatch) continue;
      const unit = detectUnitScale(block) ?? pageUnit;
      const input = priceWithUnit(inputMatch[1], unit);
      const output = priceWithUnit(outputMatch[1], unit);
      if (input === null || output === null) continue;
      offers.push({
        modelName: name,
        input,
        output,
        cacheRead: null,
        cacheWrite: null,
        context: null,
        note: null,
      });
    }
  }
  return offers;
}

function providerNameFromDocument(doc: Document): string | null {
  const site = doc
    .querySelector('meta[property="og:site_name"]')
    ?.getAttribute('content');
  if (site) return cleanName(site);
  const title = doc.title
    .replace(/\s*[-|:]\s*(pricing|models).*$/i, '')
    .replace(/\s+(pricing|models)$/i, '')
    .trim();
  return cleanName(title);
}

export function parsePricingText(
  text: string,
  url = '',
  contentType = '',
): PricingImportResult {
  const trimmed = text.trim();
  if (!trimmed) {
    return { providerName: null, offers: [], format: 'text' };
  }

  const looksJson =
    /json/i.test(contentType) ||
    trimmed.startsWith('{') ||
    trimmed.startsWith('[');
  if (looksJson) {
    try {
      const parsed = JSON.parse(trimmed) as unknown;
      const result = parseJson(parsed, null);
      if (result.offers.length) return result;
    } catch {
      // Fall through to HTML / text parsing.
    }
  }

  const pageUnit = detectUnitScale(trimmed);

  if (typeof DOMParser !== 'undefined' && /<[a-z][\s\S]*>/i.test(trimmed)) {
    const doc = new DOMParser().parseFromString(trimmed, 'text/html');
    const unit =
      detectUnitScale(doc.body?.textContent ?? '') ?? pageUnit;
    const embedded: ImportedOffer[] = [];
    for (const script of Array.from(doc.querySelectorAll('script'))) {
      const content = script.textContent?.trim();
      if (!content || !/[{[]/.test(content) || !/pricing|prompt|completion|input/i.test(content)) {
        continue;
      }
      try {
        const parsed = JSON.parse(content) as unknown;
        const result = parseJson(parsed, null);
        embedded.push(...result.offers);
      } catch {
        // Ignore non-JSON scripts.
      }
    }
    const offers = dedupe([...parseHtmlDocument(doc, unit), ...embedded]);
    return {
      providerName: providerNameFromDocument(doc),
      offers,
      format: 'html',
    };
  }

  return {
    providerName: url
      ? cleanName(new URL(url).hostname.replace(/^www\./, '').split('.')[0] ?? '')
      : null,
    offers: dedupe(parseTextLines(trimmed, pageUnit)),
    format: 'text',
  };
}

export async function fetchPricingImport(
  pricingUrls: string | string[],
): Promise<PricingImportResult> {
  const candidates = [
    ...new Set(
      (Array.isArray(pricingUrls) ? pricingUrls : [pricingUrls])
        .map((value) => normalizeUrl(value))
        .filter(Boolean),
    ),
  ];
  if (!candidates.length) {
    throw new Error('Enter a pricing page or pricing API URL first.');
  }

  const proxyUnavailable =
    'Direct browser fetch was blocked (CORS), and the local pricing proxy is unavailable. Run npm start to enable the proxy, or paste the pricing page HTML/JSON below.';

  const attempts: Array<{ sourceUrl: string; requestUrl: string; proxied: boolean }> = [
    ...candidates.map((url) => ({
      sourceUrl: url,
      requestUrl: url,
      proxied: false,
    })),
    ...candidates.map((url) => ({
      sourceUrl: url,
      requestUrl: `/pricing-proxy/fetch?url=${encodeURIComponent(url)}`,
      proxied: true,
    })),
  ];

  let lastError: Error | null = null;
  let directNetworkError = false;
  let proxyReached = false;

  for (const attempt of attempts) {
    try {
      const response = await fetch(attempt.requestUrl, {
        cache: 'no-store',
        headers: {
          Accept:
            'application/json,text/html;q=0.9,application/xhtml+xml;q=0.8,*/*;q=0.7',
        },
      });
      if (attempt.proxied) {
        proxyReached = response.headers.get('x-pricing-proxy') === 'local';
        // A static server has no /pricing-proxy route: keep the direct result's
        // error instead of reporting a misleading proxy HTTP status.
        if (!proxyReached) continue;
      }
      if (!response.ok) {
        if (attempt.proxied) {
          const body = await response.text();
          let detail = '';
          try {
            detail = (JSON.parse(body) as { error?: string }).error ?? '';
          } catch {
            detail = '';
          }
          lastError = new Error(
            detail ||
              `The local pricing proxy could not fetch this source (HTTP ${response.status}).`,
          );
        } else {
          lastError = new Error(
            `The pricing source returned HTTP ${response.status}.`,
          );
        }
        continue;
      }
      const text = await response.text();
      const result = parsePricingText(
        text,
        attempt.sourceUrl,
        response.headers.get('content-type') ?? '',
      );
      if (result.offers.length) {
        return { ...result, sourceUrl: attempt.sourceUrl };
      }
      lastError = new Error(
        'No model prices were found in the page source. The site may render prices with JavaScript or require a JSON API.',
      );
    } catch (error) {
      if (
        !attempt.proxied &&
        /failed to fetch|networkerror|load failed/i.test(
          (error as Error).message,
        )
      ) {
        directNetworkError = true;
      }
      lastError = error as Error;
    }
  }

  if (directNetworkError && !proxyReached) throw new Error(proxyUnavailable);
  throw lastError ?? new Error('Could not fetch pricing data.');
}
