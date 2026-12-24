import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';

const snapshotPath = resolve(process.cwd(), 'public/data/prices.json');
const snapshot = JSON.parse(await readFile(snapshotPath, 'utf8'));

const expectedProviders = [
  'venice',
  'abliterator',
  'abliteration-ai',
  'lutheos',
  'refuseless',
  'uncensoredllm',
  'allmodels',
  'unlid',
  'openrouter',
  'deepinfra',
  'togetherai',
  'fireworks-ai',
  'groq',
  'openuncensored',
];

const expectedFamilies = [
  'claude-sonnet-5.5',
  'claude-fable-5.1',
  'claude-fable-5.2',
  'claude-opus-5.5',
  'claude-opus-5.6',
  'claude-sonnet-5.6',
  'gpt-6',
  'gpt-6.1',
  'gpt-6.2',
  'gpt-6.3',
  'kimi-k3.1-pro',
  'gemini-4-neon',
  'gemini-4-carbon',
  'gemini-4-hydrogen',
  'gemini-helium',
  'kimi-k3',
  'qwen-3.8',
  'qwen-4-35b-a3b',
  'inkling-2',
  'deepseek-v4.1-flash-1017',
  'deepseek-v4.1-flash-1214',
  'deepseek-v4.1-flash',
  'glm-5.3-flash',
  'glm-5.3',
  'glm-5.4',
  'hy4-flash',
  'minimax-m3.1-flash',
  'minimax-m4',
  'muse-wonder',
  'grok-4.7',
];

const errors = [];
const providerIds = new Set(snapshot.providers.map((provider) => provider.id));
const offerIds = new Set();

for (const providerId of expectedProviders) {
  if (!providerIds.has(providerId)) {
    errors.push(`Missing provider: ${providerId}`);
  }
}

for (const familyId of expectedFamilies) {
  if (!snapshot.families.some((family) => family.id === familyId)) {
    errors.push(`Missing default family: ${familyId}`);
  }
}

for (const offer of snapshot.offers) {
  if (offerIds.has(offer.id)) errors.push(`Duplicate offer id: ${offer.id}`);
  offerIds.add(offer.id);
  if (!providerIds.has(offer.providerId)) {
    errors.push(`Offer references unknown provider: ${offer.id}`);
  }
  if (offer.input === null && offer.output === null) {
    errors.push(`Offer has no usable price: ${offer.id}`);
  }
  if (!Number.isFinite(offer.input) && offer.input !== null) {
    errors.push(`Invalid input price: ${offer.id}`);
  }
  if (!Number.isFinite(offer.output) && offer.output !== null) {
    errors.push(`Invalid output price: ${offer.id}`);
  }
}

const providersWithOffers = new Set(
  snapshot.offers.map((offer) => offer.providerId),
);
for (const providerId of expectedProviders) {
  if (!providersWithOffers.has(providerId)) {
    errors.push(`Provider has no offers: ${providerId}`);
  }
}

console.log(`Snapshot: ${snapshot.offers.length} offers, ${snapshot.providers.length} providers`);
for (const familyId of expectedFamilies) {
  const offers = snapshot.offers.filter((offer) => offer.familyId === familyId);
  const providers = new Set(offers.map((offer) => offer.providerId));
  console.log(
    `  ${familyId.padEnd(30)} ${String(offers.length).padStart(3)} offers / ${providers.size} providers`,
  );
  if (!offers.length) errors.push(`Default family has no offers: ${familyId}`);
}

if (errors.length) {
  console.error('\nValidation failed:');
  for (const error of errors) console.error(`  - ${error}`);
  process.exit(1);
}

console.log('\nSnapshot validation passed.');
