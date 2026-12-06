import type { PriceOffer } from '../data/types';

export interface UsageEstimate {
  requests: number;
  inputTokens: number;
  outputTokens: number;
  /** 0–100 */
  cacheHitPercent: number;
}

/**
 * Estimate monthly USD cost for one offer.
 * Cached input is billed at the published cache-read rate when present,
 * otherwise at the standard input rate.
 */
export function estimateMonthlyCost(
  offer: Pick<PriceOffer, 'input' | 'output' | 'cacheRead'>,
  usage: UsageEstimate,
): number | null {
  if (offer.input === null || offer.output === null) return null;
  const requests = Math.max(0, usage.requests);
  const inputTokens = Math.max(0, usage.inputTokens);
  const outputTokens = Math.max(0, usage.outputTokens);
  const cacheHit = Math.min(100, Math.max(0, usage.cacheHitPercent)) / 100;
  const cacheRate = offer.cacheRead ?? offer.input;

  const inputCost =
    inputTokens * (1 - cacheHit) * offer.input +
    inputTokens * cacheHit * cacheRate;
  const outputCost = outputTokens * offer.output;

  return (requests * (inputCost + outputCost)) / 1_000_000;
}
