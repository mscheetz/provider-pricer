/**
 * Refresh the bundled pricing snapshot.
 *
 *   npm run data:refresh
 *
 * Pulls the 8 machine-readable providers from models.dev and snapshots the 6
 * other providers (HTML pages plus the OpenUncensored JSON API). Writes
 * public/data/prices.json.
 */
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import {
  DEFAULT_FAMILIES,
  MODELS_DEV_PROVIDER_IDS,
  PROVIDERS,
} from '../src/app/data/catalog';
import {
  normalizeModelsDevProvider,
  normalizeScrapedProvider,
} from '../src/app/data/normalize';
import {
  parseAbliterator,
  parseAllModels,
  parseLutheos,
  parseOpenUncensoredModels,
  parseUncensoredLlm,
  parseUnlid,
} from '../src/app/data/scraped-parsers';
import type {
  FamilyDefinition,
  ModelsDevProvider,
  PriceOffer,
  PriceSnapshot,
} from '../src/app/data/types';
import { localIsoString, localTimeZone } from '../src/app/core/format';

const outputPath = resolve(process.cwd(), 'public/data/prices.json');

const USER_AGENT =
  'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131 Safari/537.36';

async function fetchText(url: string): Promise<string> {
  const response = await fetch(url, {
    headers: {
      'user-agent': USER_AGENT,
      accept: 'text/html,application/json;q=0.9,*/*;q=0.8',
    },
    redirect: 'follow',
  });
  if (!response.ok) {
    throw new Error(`${url} responded ${response.status}`);
  }
  return response.text();
}

async function fetchModelsDev(providerId: string): Promise<ModelsDevProvider> {
  const text = await fetchText(
    `https://models.dev/experimental/v2.0/providers/${providerId}.json`,
  );
  return JSON.parse(text) as ModelsDevProvider;
}

const scrapedPages: Record<
  string,
  { url: string; parse: (html: string) => ReturnType<typeof parseAbliterator> }
> = {
  abliterator: {
    url: 'https://abliterator.ai/pricing',
    parse: parseAbliterator,
  },
  lutheos: {
    url: 'https://lutheos.com/en/pricing.md',
    parse: parseLutheos,
  },
  allmodels: {
    url: 'https://allmodels.io/llm/models',
    parse: parseAllModels,
  },
  unlid: {
    url: 'https://unlid.ai/models',
    parse: parseUnlid,
  },
  uncensoredllm: {
    url: 'https://uncensoredllm.ai/pricing',
    parse: parseUncensoredLlm,
  },
  openuncensored: {
    url: 'https://api.openuncensored.com/v1/models',
    parse: parseOpenUncensoredModels,
  },
};

async function main(): Promise<void> {
  const generatedDate = new Date();
  const verifiedAt = generatedDate.toISOString();
  const generatedAtLocal = localIsoString(generatedDate);
  const generatedTimeZone = localTimeZone();
  const allOffers: PriceOffer[] = [];
  const failures: string[] = [];

  for (const providerId of MODELS_DEV_PROVIDER_IDS) {
    const provider = PROVIDERS.find((item) => item.id === providerId);
    if (!provider) continue;
    try {
      const raw = await fetchModelsDev(providerId);
      const offers = normalizeModelsDevProvider(provider, raw, verifiedAt);
      allOffers.push(...offers);
      console.log(`✓ models.dev/${providerId}: ${offers.length} offers`);
    } catch (error) {
      failures.push(`${providerId}: ${(error as Error).message}`);
    }
  }

  for (const [providerId, page] of Object.entries(scrapedPages)) {
    const provider = PROVIDERS.find((item) => item.id === providerId);
    if (!provider) continue;
    try {
      const html = await fetchText(page.url);
      const parsed = page.parse(html);
      const offers = normalizeScrapedProvider(provider, parsed, verifiedAt);
      allOffers.push(...offers);
      console.log(`✓ ${providerId}: ${offers.length} offers`);
    } catch (error) {
      failures.push(`${providerId}: ${(error as Error).message}`);
    }
  }

  const providers = PROVIDERS.map((provider) => ({
    ...provider,
    verifiedAt,
  }));

  const familyMap = new Map<string, FamilyDefinition>();
  for (const family of DEFAULT_FAMILIES) familyMap.set(family.id, family);
  for (const offer of allOffers) {
    if (!familyMap.has(offer.familyId)) {
      familyMap.set(offer.familyId, {
        id: offer.familyId,
        name: offer.familyName,
        shortName: offer.familyName,
        description: offer.providerName + ' model',
        defaultVariant: 'standard',
        isDefault: false,
      });
    }
  }

  const snapshot: PriceSnapshot = {
    generatedAt: verifiedAt,
    generatedAtLocal,
    generatedTimeZone,
    providers,
    families: [...familyMap.values()],
    offers: allOffers,
  };

  await mkdir(dirname(outputPath), { recursive: true });
  await writeFile(outputPath, JSON.stringify(snapshot, null, 2) + '\n');

  console.log(
    `\nWrote ${allOffers.length} offers for ${providers.length} providers to ${outputPath}`,
  );
  if (failures.length) {
    console.error('\nSome sources failed:');
    for (const failure of failures) console.error(`  - ${failure}`);
    process.exitCode = 1;
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
