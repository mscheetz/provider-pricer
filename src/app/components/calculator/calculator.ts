import { Component, computed, inject } from '@angular/core';
import { PricingStore } from '../../core/pricing-store';
import {
  formatNumber,
  formatPercent,
  formatPrice,
  formatUsd,
} from '../../core/format';

@Component({
  selector: 'app-calculator',
  templateUrl: './calculator.html',
  styleUrl: './calculator.scss',
})
export class Calculator {
  protected readonly store = inject(PricingStore);
  protected readonly formatUsd = formatUsd;
  protected readonly formatPrice = formatPrice;
  protected readonly formatNumber = formatNumber;
  protected readonly formatPercent = formatPercent;

  protected readonly maxMonthly = computed(() => {
    const rows = this.store.calculatorRows();
    return rows.length ? rows[rows.length - 1].monthlyUsd : 0;
  });

  protected readonly cheapestMonthly = computed<number | null>(() => {
    const rows = this.store.calculatorRows();
    return rows.length ? rows[0].monthlyUsd : null;
  });

  protected barWidth(value: number): number {
    const max = this.maxMonthly();
    if (!max) return 0;
    return Math.max(1.5, (value / max) * 100);
  }

  protected deltaLabel(vsCheapest: number): string {
    if (vsCheapest < 0.05) return 'Cheapest';
    return `+${formatPercent(vsCheapest)}`;
  }

  protected setRequests(value: string): void {
    this.store.requestsPerMonth.set(Math.max(0, Number(value) || 0));
  }

  protected setInputTokens(value: string): void {
    this.store.inputTokensPerRequest.set(Math.max(0, Number(value) || 0));
  }

  protected setOutputTokens(value: string): void {
    this.store.outputTokensPerRequest.set(Math.max(0, Number(value) || 0));
  }

  protected setCacheHit(value: string): void {
    this.store.cacheHitPercent.set(Math.min(100, Math.max(0, Number(value) || 0)));
  }

  protected applyPreset(preset: 'chat' | 'agent' | 'batch'): void {
    if (preset === 'chat') {
      this.store.requestsPerMonth.set(10_000);
      this.store.inputTokensPerRequest.set(2_000);
      this.store.outputTokensPerRequest.set(500);
      this.store.cacheHitPercent.set(20);
    } else if (preset === 'agent') {
      this.store.requestsPerMonth.set(2_000);
      this.store.inputTokensPerRequest.set(30_000);
      this.store.outputTokensPerRequest.set(4_000);
      this.store.cacheHitPercent.set(60);
    } else {
      this.store.requestsPerMonth.set(100_000);
      this.store.inputTokensPerRequest.set(1_000);
      this.store.outputTokensPerRequest.set(800);
      this.store.cacheHitPercent.set(0);
    }
  }
}
