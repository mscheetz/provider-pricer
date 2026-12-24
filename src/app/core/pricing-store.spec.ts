import { TestBed } from '@angular/core/testing';
import { PricingStore } from './pricing-store';
import { DEFAULT_FAMILIES, DEFAULT_PILL_FAMILY_IDS } from '../data/catalog';
import type { PriceOffer, PriceSnapshot } from '../data/types';

function offer(
  providerId: string,
  providerName: string,
  id: string,
  input: number,
  output: number,
): PriceOffer {
  return {
    id: `${providerId}:${id}`,
    providerId,
    providerName,
    modelId: id,
    modelName: 'GPT-6.3 Astra',
    canonicalId: 'openai/gpt-6.3-astra',
    familyId: 'gpt-6.3',
    familyName: 'GPT-6.3',
    variant: 'standard',
    variantLabel: 'Standard',
    input,
    output,
    cacheRead: null,
    cacheWrite: null,
    context: 1_000_000,
    sourceUrl: `https://example.com/${providerId}`,
    verifiedAt: '2026-12-06T00:00:00.000Z',
    source: 'models.dev',
    isAlternate: false,
    note: null,
  };
}

const snapshot: PriceSnapshot = {
  generatedAt: '2026-12-06T00:00:00.000Z',
  providers: [
    {
      id: 'alpha',
      name: 'Alpha AI',
      url: 'https://alpha.example',
      pricingUrl: 'https://alpha.example/pricing',
      source: 'models.dev',
      verifiedAt: '2026-12-06T00:00:00.000Z',
      live: true,
    },
    {
      id: 'beta',
      name: 'Beta Labs',
      url: 'https://beta.example',
      pricingUrl: 'https://beta.example/pricing',
      source: 'scraped',
      verifiedAt: '2026-12-06T00:00:00.000Z',
      live: false,
    },
  ],
  families: DEFAULT_FAMILIES,
  offers: [
    offer('alpha', 'Alpha AI', 'deepseek-v4.1-flash-1017', 1, 2),
    offer('beta', 'Beta Labs', 'deepseek-v4.1-flash-1017', 2, 4),
  ],
};

async function createStore(): Promise<PricingStore> {
  TestBed.resetTestingModule();
  TestBed.configureTestingModule({});
  const store = TestBed.inject(PricingStore);
  await store.load();
  return store;
}

describe('provider selection', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => structuredClone(snapshot),
      }),
    );
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('starts with every provider in the snapshot selected', async () => {
    const store = await createStore();
    expect(store.selectedProviders().map((provider) => provider.id)).toEqual([
      'alpha',
      'beta',
    ]);
    expect(store.visibleOffers()).toHaveLength(2);
  });

  it('removes a provider from offers, ranking, matrix and calculator', async () => {
    const store = await createStore();
    store.removeProvider('alpha');

    expect(store.selectedProviders().map((provider) => provider.id)).toEqual([
      'beta',
    ]);
    expect(store.visibleOffers().map((item) => item.providerId)).toEqual([
      'beta',
    ]);
    expect(store.leaderboard().map((item) => item.providerId)).toEqual([
      'beta',
    ]);
    expect(store.matrixRows()[0].cells).toHaveLength(1);
    expect(store.calculatorRows().map((row) => row.offer.providerId)).toEqual([
      'beta',
    ]);
    expect(JSON.parse(localStorage.getItem('pp.selectedProviders') ?? '[]')).toEqual([
      'beta',
    ]);
  });

  it('re-adds a provider in canonical order', async () => {
    const store = await createStore();
    store.removeProvider('alpha');
    store.addProvider('alpha');

    expect(store.selectedProviders().map((provider) => provider.id)).toEqual([
      'alpha',
      'beta',
    ]);
  });

  it('persists removals across reloads and allows an empty selection', async () => {
    const store = await createStore();
    store.removeProvider('alpha');
    store.removeProvider('beta');
    expect(store.selectedProviders()).toEqual([]);
    expect(store.visibleOffers()).toEqual([]);

    await store.load();
    expect(store.selectedProviders()).toEqual([]);
    expect(
      JSON.parse(localStorage.getItem('pp.selectedProviders') ?? 'null'),
    ).toEqual([]);
  });

  it('restores all providers when the stored ids no longer exist', async () => {
    localStorage.setItem('pp.selectedProviders', JSON.stringify(['gone']));
    const store = await createStore();
    expect(store.selectedProviders().map((provider) => provider.id)).toEqual([
      'alpha',
      'beta',
    ]);
  });

  it('resetProviders reselects the full provider list', async () => {
    const store = await createStore();
    store.removeProvider('beta');
    store.resetProviders();
    expect(store.selectedProviders()).toHaveLength(2);
  });

  it('attributes the selected family to its creator', async () => {
    const store = await createStore();
    const family = store.availableFamilies().find(
      (item) => item.id === 'gpt-6.3',
    );
    expect(family?.creator.name).toBe('OpenAI');
    expect(
      store.creatorOptions().some((creator) => creator.id === 'openai'),
    ).toBe(true);
  });

  it('migrates an older untouched default selection to the leaderboard defaults', async () => {
    const oldDefaults = ['claude-sonnet-5.5', 'gpt-6.1'];
    localStorage.setItem(
      'pp.defaultsFingerprint',
      oldDefaults.join(','),
    );
    localStorage.setItem(
      'pp.selectedFamilies',
      JSON.stringify(oldDefaults),
    );
    localStorage.setItem('pp.selectedFamily', '"deepseek-v4.1-flash-1017"');

    const store = await createStore();
    const expectedDefaults = [...DEFAULT_PILL_FAMILY_IDS];
    expect(store.selectedFamilyIds()).toEqual(expectedDefaults);
    expect(store.selectedFamilyIds()).toContain('claude-fable-5.2');
    expect(store.selectedFamilyIds()).toContain('gpt-6.2');
    expect(store.selectedFamilyIds()).not.toContain('gpt-6.1');
    expect(store.selectedFamilyId()).toBe('gpt-6.3');
  });

  it('merges new default pills into a customized selection', async () => {
    const oldDefaults = ['claude-sonnet-5.5', 'gpt-6.1'];
    localStorage.setItem('pp.defaultsFingerprint', oldDefaults.join(','));
    localStorage.setItem(
      'pp.selectedFamilies',
      JSON.stringify([...oldDefaults, 'qwen-3.8']),
    );

    const store = await createStore();
    expect(store.selectedFamilyIds()).toContain('qwen-3.8');
    expect(store.selectedFamilyIds()).toContain('gpt-6.1');
    expect(store.selectedFamilyIds()).toContain('gpt-6.3');
    expect(store.selectedFamilyIds()).toContain('claude-fable-5.1');
  });

  it('resets added pills back to the intelligence.ai defaults', async () => {
    const store = await createStore();
    expect(store.isDefaultSelection()).toBe(true);

    store.addFamily('qwen-3.8');
    expect(store.isDefaultSelection()).toBe(false);

    store.resetFamilies();
    expect(store.isDefaultSelection()).toBe(true);
    expect(store.selectedFamilyIds()).toEqual([...DEFAULT_PILL_FAMILY_IDS]);
    expect(store.selectedFamilyIds()).not.toContain('qwen-3.8');
    expect(store.selectedFamilyId()).toBe('gpt-6.3');
  });

  it('orders default pills by leaderboard rank, then added models alphabetically', async () => {
    const store = await createStore();
    expect(store.selectedFamilies().map((family) => family.id)).toEqual([
      ...DEFAULT_PILL_FAMILY_IDS,
    ]);

    store.addFamily('qwen-3.8');
    store.addFamily('gpt-6.1');
    expect(store.selectedFamilies().map((family) => family.id)).toEqual([
      ...DEFAULT_PILL_FAMILY_IDS,
      'gpt-6.1',
      'qwen-3.8',
    ]);
  });
});

describe('custom providers', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => structuredClone(snapshot),
      }),
    );
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  const addGamma = (store: PricingStore) =>
    store.addCustomProvider(
      {
        name: 'Gamma Inference',
        url: 'gamma.example',
        pricingUrl: 'gamma.example/pricing',
      },
      {
        modelName: 'GPT-6.1 Sol',
        input: 2.25,
        output: 11.5,
        cacheRead: 0.22,
        cacheWrite: 2.8,
        context: 1_000_000,
        note: 'Custom mirror',
      },
    );

  it('adds a custom provider, offer and family in one step', async () => {
    const store = await createStore();
    const result = addGamma(store);

    expect(result?.familyId).toBe('gpt-6.1');
    const provider = store
      .providers()
      .find((item) => item.name === 'Gamma Inference');
    expect(provider?.source).toBe('custom');
    expect(provider?.pricingUrl).toBe('https://gamma.example/pricing');
    expect(store.selectedProviderIds()).toContain(provider?.id);
    expect(store.selectedFamilyId()).toBe('gpt-6.1');

    const offer = store
      .offers()
      .find((item) => item.providerId === provider?.id);
    expect(offer).toMatchObject({
      familyId: 'gpt-6.1',
      input: 2.25,
      output: 11.5,
      cacheRead: 0.22,
      cacheWrite: 2.8,
      source: 'custom',
      note: 'Custom mirror',
    });
    expect(
      store.leaderboard().some((item) => item.providerName === 'Gamma Inference'),
    ).toBe(true);
    expect(
      JSON.parse(localStorage.getItem('pp.customProviders') ?? '[]'),
    ).toHaveLength(1);
  });

  it('appends another offer and creates a custom family for unknown models', async () => {
    const store = await createStore();
    const result = addGamma(store);
    const providerId = result?.providerId as string;

    const second = store.addCustomOffer(providerId, {
      modelName: 'Gamma Reasoner 1',
      input: 0.4,
      output: 1.6,
      cacheRead: null,
      cacheWrite: null,
      context: 200_000,
      note: null,
    });

    expect(second?.familyId).toBe('custom:gamma-reasoner-1');
    expect(store.selectedFamilyId()).toBe('custom:gamma-reasoner-1');
    expect(
      store.availableFamilies().find(
        (family) => family.id === 'custom:gamma-reasoner-1',
      )?.name,
    ).toBe('Gamma Reasoner 1');
    const record = store
      .customProviders()
      .find((item) => item.provider.id === providerId);
    expect(record?.offers).toHaveLength(2);
  });

  it('restores custom providers after a reload', async () => {
    const store = await createStore();
    const providerId = addGamma(store)?.providerId as string;

    const reloaded = await createStore();
    expect(
      reloaded.providers().some((provider) => provider.id === providerId),
    ).toBe(true);
    expect(
      reloaded.offers().filter((offer) => offer.providerId === providerId),
    ).toHaveLength(1);
    expect(reloaded.selectedProviderIds()).toContain(providerId);
  });

  it('accepts a pricing API URL without an HTML page URL', async () => {
    const store = await createStore();
    const result = store.addCustomProvider(
      {
        name: 'API Only',
        url: '',
        pricingUrl: '',
        apiUrl: 'api.example.com/models',
      },
      {
        modelName: 'Claude Opus 5.5',
        input: 4,
        output: 20,
        cacheRead: null,
        cacheWrite: null,
        context: null,
        note: null,
      },
    );
    const provider = store
      .providers()
      .find((item) => item.id === result?.providerId);
    expect(provider?.pricingUrl).toBe('https://api.example.com/models');
    expect(provider?.apiUrl).toBe('https://api.example.com/models');
  });

  it('adds imported offers across several families at once', async () => {
    const store = await createStore();
    const result = store.addCustomProviderWithOffers(
      {
        name: 'Batch Provider',
        url: '',
        pricingUrl: 'batch.example/pricing',
      },
      [
        {
          modelName: 'GPT-6.1 Sol',
          input: 2,
          output: 10,
          cacheRead: null,
          cacheWrite: null,
          context: null,
          note: null,
        },
        {
          modelName: 'Gemini 4 Carbon',
          input: 4,
          output: 20,
          cacheRead: null,
          cacheWrite: null,
          context: null,
          note: null,
        },
      ],
    );
    expect(result?.familyIds).toEqual(['gpt-6.1', 'gemini-4-carbon']);
    expect(store.selectedFamilyIds()).toEqual(
      expect.arrayContaining(['gpt-6.1', 'gemini-4-carbon']),
    );
    expect(store.selectedProviderIds()).toContain(result?.providerId);
    expect(
      store
        .customProviders()
        .find((item) => item.provider.id === result?.providerId)?.offers,
    ).toHaveLength(2);
  });

  it('sorts provider options alphabetically, including custom providers', async () => {
    const store = await createStore();
    store.addCustomProvider(
      {
        name: 'Aardvark AI',
        url: 'aardvark.example',
        pricingUrl: 'aardvark.example/pricing',
      },
      {
        modelName: 'GPT-6.3 Astra',
        input: 1,
        output: 2,
        cacheRead: null,
        cacheWrite: null,
        context: null,
        note: null,
      },
    );
    expect(store.providerOptions().map((provider) => provider.name)).toEqual([
      'Aardvark AI',
      'Alpha AI',
      'Beta Labs',
    ]);
  });

  it('deletes a custom provider and all of its offers', async () => {
    const store = await createStore();
    const providerId = addGamma(store)?.providerId as string;

    store.deleteCustomProvider(providerId);

    expect(store.customProviders()).toEqual([]);
    expect(store.providers().some((provider) => provider.id === providerId)).toBe(
      false,
    );
    expect(store.offers().some((offer) => offer.providerId === providerId)).toBe(
      false,
    );
    expect(store.selectedProviderIds()).not.toContain(providerId);
    expect(
      JSON.parse(localStorage.getItem('pp.customProviders') ?? '[]'),
    ).toEqual([]);
  });
});
