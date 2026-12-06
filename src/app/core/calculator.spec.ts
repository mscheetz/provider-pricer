import { estimateMonthlyCost } from './calculator';

const base = { input: 2, output: 10, cacheRead: 0.2 };

describe('estimateMonthlyCost', () => {
  it('calculates standard input + output cost', () => {
    const cost = estimateMonthlyCost(base, {
      requests: 1_000_000,
      inputTokens: 1,
      outputTokens: 1,
      cacheHitPercent: 0,
    });
    expect(cost).toBeCloseTo(12, 6);
  });

  it('bills cache hits at the cache-read rate', () => {
    const cost = estimateMonthlyCost(base, {
      requests: 1_000_000,
      inputTokens: 1,
      outputTokens: 0,
      cacheHitPercent: 50,
    });
    expect(cost).toBeCloseTo(1.1, 6);
  });

  it('falls back to input pricing when cache-read is missing', () => {
    const cost = estimateMonthlyCost(
      { input: 2, output: 10, cacheRead: null },
      {
        requests: 1_000_000,
        inputTokens: 1,
        outputTokens: 0,
        cacheHitPercent: 100,
      },
    );
    expect(cost).toBeCloseTo(2, 6);
  });

  it('returns null when a required price is missing', () => {
    expect(
      estimateMonthlyCost(
        { input: null, output: 10, cacheRead: null },
        {
          requests: 1,
          inputTokens: 1,
          outputTokens: 1,
          cacheHitPercent: 0,
        },
      ),
    ).toBeNull();
  });

  it('clamps negative usage to zero', () => {
    const cost = estimateMonthlyCost(base, {
      requests: -10,
      inputTokens: -5,
      outputTokens: -5,
      cacheHitPercent: 0,
    });
    expect(cost).toBe(0);
  });
});
