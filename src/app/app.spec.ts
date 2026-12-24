import { TestBed } from '@angular/core/testing';
import { App } from './app';
import type { PriceSnapshot } from './data/types';
import { DEFAULT_FAMILIES } from './data/catalog';

const snapshot: PriceSnapshot = {
  generatedAt: '2026-12-06T00:00:00.000Z',
  providers: [
    {
      id: 'test-provider',
      name: 'Test Provider',
      url: 'https://example.com',
      pricingUrl: 'https://example.com/pricing',
      source: 'scraped',
      verifiedAt: '2026-12-06T00:00:00.000Z',
      live: false,
    },
  ],
  families: DEFAULT_FAMILIES,
  offers: [
    {
      id: 'test-provider:test-model',
      providerId: 'test-provider',
      providerName: 'Test Provider',
      modelId: 'test-model',
      modelName: 'GPT-6.3 Astra',
      canonicalId: 'openai/gpt-6.3-astra',
      familyId: 'gpt-6.3',
      familyName: 'GPT-6.3',
      variant: 'standard',
      variantLabel: 'Standard',
      input: 2,
      output: 10,
      cacheRead: 0.2,
      cacheWrite: null,
      context: 1_000_000,
      sourceUrl: 'https://example.com/pricing',
      verifiedAt: '2026-12-06T00:00:00.000Z',
      source: 'scraped',
      isAlternate: false,
      note: null,
    },
  ],
};

describe('App', () => {
  beforeEach(async () => {
    localStorage.clear();
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => snapshot,
      }),
    );

    await TestBed.configureTestingModule({
      imports: [App],
    }).compileComponents();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('renders the dashboard with the selected model leaderboard', async () => {
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    await fixture.whenStable();
    await new Promise((resolve) => setTimeout(resolve, 0));
    fixture.detectChanges();

    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.querySelector('h1')?.textContent).toContain(
      'Every token has a price',
    );
    expect(compiled.textContent).toContain('Test Provider');
    expect(compiled.textContent).toContain('GPT-6.3 Astra');
    expect(compiled.textContent).toContain('$2.00');
    const noteLink = compiled.querySelector('.modelbar-note a');
    expect(noteLink?.getAttribute('href')).toBe(
      'https://intelligence.ai/leaderboard/code/fullstack',
    );
    expect(noteLink?.textContent).toContain('Website (Fullstack, Agentic)');
  });
});
