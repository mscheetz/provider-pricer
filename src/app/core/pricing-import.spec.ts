import { parsePricingText, fetchPricingImport } from './pricing-import';

describe('pricing import parser', () => {
  it('reads per-token JSON prices and cache prices', () => {
    const result = parsePricingText(
      JSON.stringify({
        data: [
          {
            id: 'openai/gpt-6.2-sol',
            name: 'GPT-6.2 Sol',
            context_length: 1_000_000,
            pricing: {
              prompt: '0.000002',
              completion: '0.00001',
              input_cache_read: '0.0000002',
            },
          },
        ],
      }),
      'https://openrouter.ai/api/v1/models',
      'application/json',
    );
    expect(result.offers).toEqual([
      {
        modelName: 'GPT-6.2 Sol',
        input: 2,
        output: 10,
        cacheRead: 0.2,
        cacheWrite: null,
        context: 1_000_000,
        note: null,
      },
    ]);
  });

  it('reads generic JSON per-million prices', () => {
    const result = parsePricingText(
      JSON.stringify({
        models: [
          {
            name: 'Acme Reasoner 1',
            input: 0.4,
            output: 1.6,
            context: 200_000,
          },
        ],
      }),
    );
    expect(result.offers[0]).toMatchObject({
      modelName: 'Acme Reasoner 1',
      input: 0.4,
      output: 1.6,
      context: 200_000,
    });
  });

  it('extracts model rows from an HTML pricing table', () => {
    const html = `<!doctype html><html><head>
      <title>Acme Inference Pricing</title>
      <meta property="og:site_name" content="Acme Inference">
    </head><body>
      <table>
        <thead><tr><th>Model</th><th>Input</th><th>Cached</th><th>Output</th><th>Context</th></tr></thead>
        <tbody>
          <tr><td>GPT-6.2 Sol</td><td>$2.00</td><td>$0.20</td><td>$10.00</td><td>1M</td></tr>
          <tr><td>Acme Reasoner 1</td><td>$0.40</td><td>—</td><td>$1.60</td><td>200K</td></tr>
        </tbody>
      </table>
    </body></html>`;
    const result = parsePricingText(html, 'https://acme.example/pricing', 'text/html');
    expect(result.providerName).toBe('Acme Inference');
    expect(result.offers).toHaveLength(2);
    expect(result.offers[0]).toMatchObject({
      modelName: 'GPT-6.2 Sol',
      input: 2,
      output: 10,
      cacheRead: 0.2,
      context: 1_000_000,
    });
    expect(result.offers[1]).toMatchObject({
      modelName: 'Acme Reasoner 1',
      input: 0.4,
      output: 1.6,
      context: 200_000,
    });
  });

  it('converts per-1K table prices to per-1M prices', () => {
    const html = `<table>
      <tr><th>Model</th><th>Input (per 1K tokens)</th><th>Output (per 1K tokens)</th></tr>
      <tr><td>Particle-1</td><td>$0.0010</td><td>$0.0030</td></tr>
    </table>`;
    const result = parsePricingText(html);
    expect(result.offers[0]).toMatchObject({
      modelName: 'Particle-1',
      input: 1,
      output: 3,
    });
  });

  it('does not inflate tiny per-million table prices', () => {
    const html = `<table>
      <tr><th>Model</th><th>Input ($ / 1M)</th><th>Output ($ / 1M)</th></tr>
      <tr><td>Particle-1</td><td>$0.0005</td><td>$0.0015</td></tr>
    </table>`;
    const result = parsePricingText(html);
    expect(result.offers[0]).toMatchObject({
      modelName: 'Particle-1',
      input: 0.0005,
      output: 0.0015,
    });
  });

  it('uses per-token units from pasted text', () => {
    const result = parsePricingText(
      'Particle-1 $0.000002 per token input $0.000006 per token output',
    );
    expect(result.offers[0]).toMatchObject({
      modelName: 'Particle-1',
      input: 2,
      output: 6,
    });
  });

  it('uses labelled prices instead of the first price in a combined cell', () => {
    const html = `<table>
      <tr><th>Model</th><th>Pricing</th></tr>
      <tr>
        <td>DeepSeek V4.1 Flash</td>
        <td>Input: $0.25/1m Cached Input: $0.03/1m Output: $1.00/1M Context: 1M Tokens</td>
      </tr>
    </table>`;
    const result = parsePricingText(html);
    expect(result.offers[0]).toMatchObject({
      modelName: 'DeepSeek V4.1 Flash',
      input: 0.25,
      cacheRead: 0.03,
      output: 1,
      context: 1_000_000,
    });
  });

  it('parses pasted text lines with input and output prices', () => {
    const text = `Acme Reasoner 1  $0.40 input  $1.60 output
Acme Reasoner 2  $0.80 input  $3.20 output`;
    const result = parsePricingText(text, 'https://acme.example/pricing');
    expect(result.offers).toHaveLength(2);
    expect(result.offers[0]).toMatchObject({
      modelName: 'Acme Reasoner 1',
      input: 0.4,
      output: 1.6,
    });
  });

  it('deduplicates repeated models and skips plan-like rows', () => {
    const html = `<table>
      <tr><th>Model</th><th>Input</th><th>Output</th></tr>
      <tr><td>GPT-6.2 Sol</td><td>$2</td><td>$10</td></tr>
      <tr><td>GPT-6.2 Sol</td><td>$2</td><td>$10</td></tr>
      <tr><td>Enterprise plan</td><td>$99</td><td>$199</td></tr>
    </table>`;
    const result = parsePricingText(html);
    expect(result.offers).toHaveLength(1);
  });
});

describe('pricing import fetch fallback', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('falls back to the local proxy after a CORS failure', async () => {
    const fetchMock = vi.fn((input: RequestInfo | URL) => {
      const url = String(input);
      if (url.startsWith('/pricing-proxy')) {
        return Promise.resolve({
          ok: true,
          status: 200,
          headers: {
            get: (name: string) =>
              name === 'x-pricing-proxy'
                ? 'local'
                : name === 'content-type'
                  ? 'application/json'
                  : null,
          },
          text: async () =>
            JSON.stringify({
              models: [{ name: 'Grok 4.7', input: 2, output: 6 }],
            }),
        });
      }
      return Promise.reject(new TypeError('Failed to fetch'));
    });
    vi.stubGlobal('fetch', fetchMock);

    const result = await fetchPricingImport(
      'https://api-docs.deepseek.com/quick_start/pricing',
    );
    expect(result.offers[0]).toMatchObject({
      modelName: 'Grok 4.7',
      input: 2,
      output: 6,
    });
    expect(
      fetchMock.mock.calls.some(([input]) =>
        String(input).startsWith('/pricing-proxy/fetch'),
      ),
    ).toBe(true);
  });

  it('explains when CORS blocks direct fetch and the proxy is absent', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn((input: RequestInfo | URL) => {
        if (String(input).startsWith('/pricing-proxy')) {
          return Promise.resolve({
            ok: false,
            status: 404,
            headers: { get: () => null },
            text: async () => 'Not found',
          });
        }
        return Promise.reject(new TypeError('Failed to fetch'));
      }),
    );

    await expect(
      fetchPricingImport('https://api-docs.deepseek.com/quick_start/pricing'),
    ).rejects.toThrow(/local pricing proxy is unavailable/);
  });
});
