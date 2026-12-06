import { Component, inject, signal } from '@angular/core';
import { PricingStore } from '../../core/pricing-store';
import { blendedPrice } from '../../data/catalog';
import {
  formatContext,
  formatDate,
  formatPrice,
  formatUsd,
} from '../../core/format';
import type { PriceOffer } from '../../data/types';

@Component({
  selector: 'app-leaderboard',
  templateUrl: './leaderboard.html',
  styleUrl: './leaderboard.scss',
})
export class Leaderboard {
  protected readonly store = inject(PricingStore);
  protected readonly formatPrice = formatPrice;
  protected readonly formatUsd = formatUsd;
  protected readonly formatContext = formatContext;
  protected readonly formatDate = formatDate;
  protected readonly expandedOfferId = signal<string | null>(null);

  protected toggleDetails(offerId: string): void {
    this.expandedOfferId.set(
      this.expandedOfferId() === offerId ? null : offerId,
    );
  }

  protected initials(name: string): string {
    return name
      .replace(/[^a-zA-Z0-9 ]/g, ' ')
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() ?? '')
      .join('');
  }

  protected isCheapestInput(offer: PriceOffer): boolean {
    return this.store.cheapestInput()?.id === offer.id;
  }

  protected isCheapestOutput(offer: PriceOffer): boolean {
    return this.store.cheapestOutput()?.id === offer.id;
  }

  protected isCheapestBlended(offer: PriceOffer): boolean {
    return this.store.cheapestBlended()?.id === offer.id;
  }

  protected blended(offer: PriceOffer): number | null {
    return blendedPrice(offer);
  }

  protected withUnit(value: number | null): string {
    return value === null ? '—' : `${formatPrice(value)} / 1M`;
  }

  protected isSnapshot(offer: PriceOffer): boolean {
    return offer.source === 'scraped';
  }

  protected sourceHost(offer: PriceOffer): string {
    try {
      return new URL(offer.sourceUrl).hostname.replace(/^www\./, '');
    } catch {
      return offer.providerName;
    }
  }

  protected offerTitle(offer: PriceOffer): string {
    const parts = [
      `${offer.providerName} · ${offer.modelName}`,
      `Input ${this.withUnit(offer.input)}`,
      `Output ${this.withUnit(offer.output)}`,
      `Cached input ${this.withUnit(offer.cacheRead)}`,
      `Cache write ${this.withUnit(offer.cacheWrite)}`,
      `Context ${formatContext(offer.context)}`,
      offer.note,
      `Verified ${formatDate(offer.verifiedAt)}`,
    ].filter(Boolean);
    return parts.join('\n');
  }
}
