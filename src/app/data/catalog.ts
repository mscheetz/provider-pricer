import type {
  FamilyDefinition,
  OfferVariant,
  PriceOffer,
  ProviderInfo,
} from './types';

export const PROVIDERS: ProviderInfo[] = [
  {
    id: 'venice',
    name: 'Venice AI',
    url: 'https://venice.ai/',
    pricingUrl: 'https://venice.ai/pricing',
    source: 'models.dev',
    verifiedAt: '',
    live: true,
  },
  {
    id: 'abliterator',
    name: 'Abliterator',
    url: 'https://abliterator.ai/',
    pricingUrl: 'https://abliterator.ai/pricing',
    source: 'scraped',
    verifiedAt: '',
    live: false,
  },
  {
    id: 'abliteration-ai',
    name: 'Abliteration',
    url: 'https://abliteration.ai/',
    pricingUrl: 'https://abliteration.ai/',
    source: 'models.dev',
    verifiedAt: '',
    live: true,
  },
  {
    id: 'lutheos',
    name: 'Lutheos',
    url: 'https://lutheos.com/',
    pricingUrl: 'https://lutheos.com/pricing',
    source: 'scraped',
    verifiedAt: '',
    live: false,
  },
  {
    id: 'refuseless',
    name: 'Refuseless',
    url: 'https://refuseless.com/',
    pricingUrl: 'https://refuseless.com/',
    source: 'models.dev',
    verifiedAt: '',
    live: true,
  },
  {
    id: 'uncensoredllm',
    name: 'UncensoredLLM.ai',
    url: 'https://uncensoredllm.ai/',
    pricingUrl: 'https://uncensoredllm.ai/pricing',
    source: 'scraped',
    verifiedAt: '',
    live: false,
  },
  {
    id: 'allmodels',
    name: 'AllModels',
    url: 'https://allmodels.io/',
    pricingUrl: 'https://allmodels.io/pricing',
    source: 'scraped',
    verifiedAt: '',
    live: false,
  },
  {
    id: 'unlid',
    name: 'Unlid',
    url: 'https://unlid.ai/',
    pricingUrl: 'https://unlid.ai/models',
    source: 'scraped',
    verifiedAt: '',
    live: false,
  },
  {
    id: 'openrouter',
    name: 'OpenRouter',
    url: 'https://openrouter.ai/',
    pricingUrl: 'https://openrouter.ai/models',
    source: 'models.dev',
    verifiedAt: '',
    live: true,
  },
  {
    id: 'deepinfra',
    name: 'DeepInfra',
    url: 'https://deepinfra.com/',
    pricingUrl: 'https://deepinfra.com/pricing',
    source: 'models.dev',
    verifiedAt: '',
    live: true,
  },
  {
    id: 'togetherai',
    name: 'Together AI',
    url: 'https://www.together.ai/',
    pricingUrl: 'https://www.together.ai/pricing',
    source: 'models.dev',
    verifiedAt: '',
    live: true,
  },
  {
    id: 'fireworks-ai',
    name: 'Fireworks AI',
    url: 'https://fireworks.ai/',
    pricingUrl: 'https://fireworks.ai/pricing',
    source: 'models.dev',
    verifiedAt: '',
    live: true,
  },
  {
    id: 'groq',
    name: 'Groq',
    url: 'https://groq.com/',
    pricingUrl: 'https://groq.com/pricing',
    source: 'models.dev',
    verifiedAt: '',
    live: true,
  },
];

/** models.dev provider slugs used by the live refresh path. */
export const MODELS_DEV_PROVIDER_IDS = [
  'venice',
  'abliteration-ai',
  'refuseless',
  'openrouter',
  'deepinfra',
  'togetherai',
  'fireworks-ai',
  'groq',
] as const;

export interface FamilyRule {
  family: FamilyDefinition;
  /** Matched against a punctuation-free lowercase model name/id. */
  pattern: RegExp;
  /** Optional guard against the raw (punctuated) model name/id. */
  rawPattern?: RegExp;
}

function family(
  id: string,
  name: string,
  shortName: string,
  description: string,
  defaultVariant: string,
  pattern: RegExp,
  rawPattern?: RegExp,
): FamilyRule {
  return {
    family: {
      id,
      name,
      shortName,
      description,
      defaultVariant,
      isDefault: true,
    },
    pattern,
    rawPattern,
  };
}

/**
 * Order matters: more specific families (1017, Flash) must be tested before
 * their broader parents. Patterns run against normalizeMatchText().
 */
export const DEFAULT_FAMILY_RULES: FamilyRule[] = [
  family(
    'claude-sonnet-5.5',
    'Claude Sonnet 5.5',
    'Sonnet 5.5',
    'Anthropic’s balanced frontier model.',
    'standard',
    /claudesonnet55/,
  ),
  family(
    'claude-fable-5.2',
    'Claude Fable 5.2',
    'Fable 5.2',
    'Anthropic’s Fable 5.2 creative-reasoning model.',
    'standard',
    /claudefable52/,
  ),
  family(
    'claude-opus-5.5',
    'Claude Opus 5.5',
    'Opus 5.5',
    'Anthropic’s Opus 5.5 flagship.',
    'standard',
    /claudeopus55/,
  ),
  family(
    'gpt-6.1',
    'GPT-6.1',
    'GPT-6.1',
    'OpenAI’s GPT-6.1 family — Sol and Terra variants.',
    // Sol is the flagship; Terra is available in the base-model picker.
    'sol',
    /gpt61/,
  ),
  family(
    'gpt-6.2',
    'GPT-6.2',
    'GPT-6.2',
    'OpenAI’s GPT-6.2 family — Astra and Sol variants.',
    // Sol is the flagship; Astra is available in the base-model picker.
    'sol',
    /gpt62/,
  ),
  family(
    'kimi-k3.1-pro',
    'Kimi K3.1 Pro',
    'K3.1 Pro',
    'Moonshot’s flagship agentic reasoning model.',
    'standard',
    /kimik31pro/,
  ),
  family(
    'gemini-4-carbon',
    'Gemini 4 Carbon',
    'Gemini 4 Carbon',
    'Google’s Gemini 4 Carbon tier.',
    'standard',
    /gemini4carbon/,
  ),
  family(
    'gemini-4-hydrogen',
    'Gemini 4 Hydrogen',
    'Gemini 4 Hydrogen',
    'Google’s Gemini 4 Hydrogen tier.',
    'standard',
    /gemini4hydrogen/,
  ),
  family(
    'gemini-4-neon',
    'Gemini 4 Neon',
    'Gemini 4 Neon',
    'Google’s Gemini 4 mid-tier variant.',
    'standard',
    /gemini4neon/,
  ),
  family(
    'kimi-k3',
    'Kimi K3',
    'Kimi K3',
    'Moonshot’s previous-generation flagship.',
    'standard',
    /kimik3(?!1)/,
  ),
  family(
    'qwen-3.8',
    'Qwen 3.8',
    'Qwen 3.8',
    'Alibaba’s Qwen 3.8 family — Max, Flash, 27B and more.',
    // Max is the flagship; Flash / 27B / Prime / 0902 are in the picker.
    'max',
    /qwen38/,
    // Require a real version separator and reject "Qwen3-8B" / "Qwen3 8B",
    // which are Qwen 3 models with an 8B parameter size, not Qwen 3.8.
    /qwen[\s_-]?3[._-]8(?![\s._-]?b)/i,
  ),
  family(
    'qwen-4-35b-a3b',
    'Qwen 4 35B A3B',
    'Qwen4 35B',
    'Alibaba’s Qwen 4 compact mixture-of-experts model.',
    'standard',
    /qwen435b/,
  ),
  family(
    'inkling-2',
    'Inkling 2',
    'Inkling 2',
    'Thinking Machines’ Inkling 2 family — Mini and Small.',
    // Small is the flagship; Mini is available in the base-model picker.
    'small',
    /inkling2/,
  ),
  family(
    'deepseek-v4.1-flash-1017',
    'DeepSeek V4.1 Flash 1017',
    'V4.1 Flash 1017',
    'The October 17 DeepSeek V4.1 Flash update.',
    'standard',
    /deepseekv41flash1017/,
  ),
  family(
    'deepseek-v4.1-flash',
    'DeepSeek V4.1 Flash',
    'V4.1 Flash',
    'DeepSeek’s low-cost frontier flash model.',
    'standard',
    /deepseekv41flash(?!1017)/,
  ),
  family(
    'glm-5.3-flash',
    'GLM 5.3 Flash',
    'GLM 5.3 Flash',
    'Z.ai’s fast, low-cost GLM 5.3 tier.',
    'standard',
    /glm53flash(?!x)/,
  ),
  family(
    'glm-5.3',
    'GLM 5.3',
    'GLM 5.3',
    'Z.ai’s flagship open-weight model.',
    'standard',
    /glm53(?!flash)/,
  ),
  family(
    'hy4-flash',
    'Hy4 Flash',
    'Hy4 Flash',
    'Tencent’s Hy4 fast tier.',
    'standard',
    /hy4flash/,
  ),
  family(
    'minimax-m3.1-flash',
    'MiniMax M3.1 Flash',
    'M3.1 Flash',
    'MiniMax’s multimodal coding model.',
    'standard',
    /minimaxm31flash/,
  ),
  family(
    'grok-4.7',
    'Grok 4.7',
    'Grok 4.7',
    'xAI’s Grok 4.7 flagship.',
    'standard',
    /grok47/,
  ),
];

const DEFAULT_FAMILY_PROVIDERS: Array<[RegExp, string]> = [
  [/^claude-/, 'Anthropic'],
  [/^gpt-/, 'OpenAI'],
  [/^kimi-/, 'Moonshot AI'],
  [/^gemini-/, 'Google'],
  [/^qwen-/, 'Alibaba'],
  [/^inkling-/, 'Thinking Machines'],
  [/^deepseek-/, 'DeepSeek'],
  [/^glm-/, 'Z.ai'],
  [/^hy4-/, 'Tencent'],
  [/^minimax-/, 'MiniMax'],
  [/^grok-/, 'xAI'],
];

function defaultFamilyProvider(familyId: string): string {
  return (
    DEFAULT_FAMILY_PROVIDERS.find(([pattern]) => pattern.test(familyId))?.[1] ??
    familyId
  );
}

/**
 * Default model list, grouped by provider and then model name. Rules stay in
 * their matching order (specific before broad); this only sorts the display
 * order used by the model bar, model manager and generated snapshot.
 */
export const DEFAULT_FAMILIES: FamilyDefinition[] = DEFAULT_FAMILY_RULES.map(
  (rule) => rule.family,
).sort((a, b) => {
  const provider = defaultFamilyProvider(a.id).localeCompare(
    defaultFamilyProvider(b.id),
  );
  return provider || a.name.localeCompare(b.name);
});

export function normalizeMatchText(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]/g, '');
}

export function matchFamily(
  modelId: string,
  modelName: string,
  rules: FamilyRule[] = DEFAULT_FAMILY_RULES,
): { familyId: string; familyName: string } | null {
  const haystacks = [
    normalizeMatchText(modelName),
    normalizeMatchText(modelId),
  ];
  const raw = `${modelName} ${modelId}`;
  for (const rule of rules) {
    if (rule.rawPattern && !rule.rawPattern.test(raw)) continue;
    if (haystacks.some((text) => rule.pattern.test(text))) {
      return { familyId: rule.family.id, familyName: rule.family.name };
    }
  }
  return null;
}

export function detectVariant(
  modelId: string,
  modelName: string,
): { variant: OfferVariant; variantLabel: string } {
  const name = modelName.toLowerCase();
  const id = modelId.toLowerCase();
  const both = `${name} ${id}`;

  if (/heretic|abliterat|obliterat/.test(both)) {
    return { variant: 'abliterated', variantLabel: 'Abliterated' };
  }
  if (/uncensor|derestrict/.test(both)) {
    return { variant: 'uncensored', variantLabel: 'Uncensored' };
  }
  if (/highspeed|(^|[^a-z])fast([^a-z]|$)/.test(name)) {
    return { variant: 'fast', variantLabel: 'Fast tier' };
  }
  return { variant: 'standard', variantLabel: 'Standard' };
}

export function isAlternateOffer(model: {
  id: string;
  name: string;
}): boolean {
  const name = model.name.toLowerCase();
  const id = model.id.toLowerCase();
  return (
    /ultrafast|spot|flex|tee|batch|router|\bus\b|\(us\)/.test(name) ||
    /\/routers\/|:tee|[-_]us$/.test(id)
  );
}

export interface ModelVariant {
  key: string;
  label: string;
}

/**
 * Base-model variant inside a family (Sol vs. Terra, Max vs. Flash vs. 27B,
 * Small vs. Mini). This is independent of the censorship/tier label returned
 * by detectVariant().
 */
const MODEL_VARIANT_RULES: Record<
  string,
  Array<{ key: string; label: string; pattern: RegExp }>
> = {
  'gpt-6.1': [
    { key: 'terra', label: 'Terra', pattern: /terra/ },
    { key: 'sol', label: 'Sol', pattern: /sol/ },
  ],
  'gpt-6.2': [
    { key: 'astra', label: 'Astra', pattern: /astra/ },
    { key: 'sol', label: 'Sol', pattern: /sol/ },
  ],
  'qwen-3.8': [
    { key: 'max-prime', label: 'Max Prime', pattern: /max[\s._-]*prime/ },
    { key: 'max-0902', label: 'Max 0902', pattern: /max[\s._-]*0902/ },
    { key: 'omni-flash', label: 'Omni Flash', pattern: /omni[\s._-]*flash/ },
    { key: 'flash', label: 'Flash', pattern: /flash/ },
    { key: '27b', label: '27B', pattern: /27b/ },
    { key: '2.4t', label: '2.4T A95B', pattern: /2[\s._-]*4t/ },
    { key: 'max', label: 'Max', pattern: /max/ },
  ],
  'inkling-2': [
    { key: 'mini', label: 'Mini', pattern: /mini/ },
    { key: 'small', label: 'Small', pattern: /small/ },
  ],
};

export function detectModelVariant(
  familyId: string,
  modelId: string,
  modelName: string,
): ModelVariant {
  const rules = MODEL_VARIANT_RULES[familyId];
  if (rules) {
    const text = `${modelName} ${modelId}`.toLowerCase();
    for (const rule of rules) {
      if (rule.pattern.test(text)) {
        return { key: rule.key, label: rule.label };
      }
    }
  }
  return { key: 'standard', label: 'Standard' };
}

/** Discovered (non-default) family identity for the model manager. */
export function discoveredFamily(
  providerId: string,
  modelId: string,
  modelName: string,
  canonicalId: string | null,
): { familyId: string; familyName: string } {
  const matched = matchFamily(modelId, modelName);
  if (matched) return matched;
  if (canonicalId) {
    const name = canonicalId.split('/').pop() ?? canonicalId;
    return {
      familyId: `canonical:${canonicalId}`,
      familyName: prettifyModelName(name),
    };
  }
  return {
    familyId: `provider:${providerId}:${normalizeMatchText(modelId)}`,
    familyName: prettifyModelName(modelName),
  };
}

export function prettifyModelName(value: string): string {
  return value
    .replace(/[-_]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

export interface CreatorInfo {
  id: string;
  name: string;
}

const CREATOR_NAMES: Record<string, string> = {
  anthropic: 'Anthropic',
  openai: 'OpenAI',
  deepseek: 'DeepSeek',
  moonshotai: 'Moonshot AI',
  google: 'Google',
  alibaba: 'Alibaba',
  thinkingmachines: 'Thinking Machines',
  zhipuai: 'Z.ai',
  tencent: 'Tencent',
  minimax: 'MiniMax',
  meta: 'Meta',
  mistral: 'Mistral',
  nvidia: 'NVIDIA',
  xai: 'xAI',
  amazon: 'Amazon',
  'bytedance-seed': 'ByteDance',
  xiaomi: 'Xiaomi',
  inclusionai: 'InclusionAI',
  'aion-labs': 'Aion Labs',
  cohere: 'Cohere',
  sakana: 'Sakana AI',
  liquid: 'Liquid AI',
  sao10k: 'Sao10K',
  stepfun: 'StepFun',
  thedrummer: 'TheDrummer',
  'elorian-labs': 'Elorian Labs',
  fireworks: 'Fireworks',
  ibm: 'IBM',
  'inference-net': 'Inference.net',
  morph: 'Morph',
  'particle-ai': 'Particle AI',
  reflection: 'Reflection',
  rekaai: 'Reka',
  relace: 'Relace',
  cognitivecomputations: 'Cognitive Computations',
  gryphe: 'Gryphe',
  nousresearch: 'Nous Research',
  perceptron: 'Perceptron',
  tngtech: 'TNG Technology',
  upstage: 'Upstage',
  writer: 'Writer',
  radixark: 'RadixArk',
  microsoft: 'Microsoft',
  ricursiveai: 'Ricursive AI',
  paperinstruments: 'Paper Instruments',
  sdaia: 'SDAIA',
  baidu: 'Baidu',
  ai21: 'AI21',
};

/** Known creators for the 14 curated model families. */
const FAMILY_CREATORS: Record<string, string> = {
  'claude-sonnet-5.5': 'anthropic',
  'claude-fable-5.2': 'anthropic',
  'claude-opus-5.5': 'anthropic',
  'gpt-6.1': 'openai',
  'gpt-6.2': 'openai',
  'kimi-k3.1-pro': 'moonshotai',
  'gemini-4-neon': 'google',
  'gemini-4-carbon': 'google',
  'gemini-4-hydrogen': 'google',
  'kimi-k3': 'moonshotai',
  'qwen-3.8': 'alibaba',
  'qwen-4-35b-a3b': 'alibaba',
  'inkling-2': 'thinkingmachines',
  'deepseek-v4.1-flash-1017': 'deepseek',
  'deepseek-v4.1-flash': 'deepseek',
  'glm-5.3-flash': 'zhipuai',
  'glm-5.3': 'zhipuai',
  'hy4-flash': 'tencent',
  'minimax-m3.1-flash': 'minimax',
  'grok-4.7': 'xai',
};

const CREATOR_NAME_PATTERNS: Array<{ id: string; pattern: RegExp }> = [
  { id: 'anthropic', pattern: /\bclaude\b/ },
  { id: 'openai', pattern: /\b(gpt|chatgpt|codex|o[134])\b/ },
  { id: 'deepseek', pattern: /\bdeepseek\b/ },
  { id: 'moonshotai', pattern: /\b(kimi|moonshot)\b/ },
  { id: 'google', pattern: /\b(gemini|gemma|palm)\b/ },
  { id: 'alibaba', pattern: /\b(qwen|qwq)/ },
  { id: 'thinkingmachines', pattern: /\binkling\b/ },
  { id: 'zhipuai', pattern: /\b(glm|chatglm)\b/ },
  { id: 'tencent', pattern: /\b(hunyuan|hy)/ },
  { id: 'minimax', pattern: /\bminimax\b/ },
  { id: 'meta', pattern: /\b(llama|codellama|muse)\b/ },
  { id: 'mistral', pattern: /\b(mistral|mixtral|codestral|devstral|magistral)\b/ },
  { id: 'nvidia', pattern: /\bnemotron\b/ },
  { id: 'xai', pattern: /\bgrok\b/ },
  { id: 'cohere', pattern: /\b(command|aya)\b/ },
  { id: 'microsoft', pattern: /\bphi[- ]?\d/ },
  { id: 'amazon', pattern: /\b(nova|titan|ergo)\b/ },
  { id: 'bytedance-seed', pattern: /\b(seed|bytedance|ui[- ]?tars)\b/ },
  { id: 'baidu', pattern: /\bernie\b/ },
  { id: 'ai21', pattern: /\bjamba\b/ },
  { id: 'sakana', pattern: /\b(fugu|sakana|namazu)\b/ },
  { id: 'liquid', pattern: /\b(liquid|lfm)\b/ },
  { id: 'stepfun', pattern: /\bstep[- ]?\d/ },
  { id: 'ibm', pattern: /\bgranite\b/ },
  { id: 'upstage', pattern: /\bsolar\b/ },
  { id: 'writer', pattern: /\bpalmyra\b/ },
  { id: 'rekaai', pattern: /\breka\b/ },
  { id: 'nousresearch', pattern: /\bhermes\b/ },
  { id: 'aion-labs', pattern: /\baion\b/ },
  { id: 'xiaomi', pattern: /\b(mimo|xiaomi)\b/ },
  { id: 'inclusionai', pattern: /\b(ling|lingsante|inclusion)\b/ },
];

function creatorInfo(id: string): CreatorInfo {
  return { id, name: CREATOR_NAMES[id] ?? prettifyModelName(id) };
}

/**
 * Resolve the model creator for a family. Canonical ids carry the creator as
 * their prefix; curated families have an explicit mapping; scraped-only
 * families fall back to recognizable model-name tokens.
 */
export function detectCreator(
  familyId: string,
  familyName: string,
  canonicalId: string | null | undefined,
  modelNames: string[] = [],
): CreatorInfo {
  const curated = FAMILY_CREATORS[familyId];
  if (curated) return creatorInfo(curated);

  const prefix = canonicalId?.split('/')[0]?.trim().toLowerCase();
  if (prefix) return creatorInfo(prefix);

  const text = ` ${familyName} ${modelNames.join(' ')} `.toLowerCase();
  for (const rule of CREATOR_NAME_PATTERNS) {
    if (rule.pattern.test(text)) return creatorInfo(rule.id);
  }
  return { id: 'other', name: 'Other / unattributed' };
}

/** 3:1 input:output blend used for default ranking. */
export function blendedPrice(offer: {
  input: number | null;
  output: number | null;
}): number | null {
  if (offer.input === null || offer.output === null) return null;
  return (offer.input * 3 + offer.output) / 4;
}

export function providerById(
  providers: ProviderInfo[],
  providerId: string,
): ProviderInfo | undefined {
  return providers.find((provider) => provider.id === providerId);
}

export function cheapestOffer(
  offers: PriceOffer[],
  kind: 'input' | 'output' | 'blended',
): PriceOffer | null {
  let best: PriceOffer | null = null;
  let bestValue = Number.POSITIVE_INFINITY;
  for (const offer of offers) {
    const value =
      kind === 'blended'
        ? blendedPrice(offer)
        : kind === 'input'
          ? offer.input
          : offer.output;
    if (value === null || value <= 0) continue;
    if (value < bestValue) {
      best = offer;
      bestValue = value;
    }
  }
  return best;
}
