import { Component, inject } from '@angular/core';
import { PricingStore, type MatrixCell } from '../../core/pricing-store';
import { blendedPrice } from '../../data/catalog';
import {
  formatContext,
  formatDate,
  formatPrice,
} from '../../core/format';
import type { ProviderInfo } from '../../data/types';

@Component({
  selector: 'app-matrix',
  templateUrl: './matrix.html',
  styleUrl: './matrix.scss',
})
export class Matrix {
  protected readonly store = inject(PricingStore);
  protected readonly formatPrice = formatPrice;
  protected readonly formatContext = formatContext;
  protected readonly formatDate = formatDate;

  protected shortProvider(provider: ProviderInfo): string {
    return provider.name
      .replace(/\s*AI$/i, '')
      .replace('UncensoredLLM.ai', 'UncensoredLLM')
      .replace('Together AI', 'Together')
      .replace('Fireworks AI', 'Fireworks');
  }

  protected blend(cell: MatrixCell): number | null {
    return cell.offer ? blendedPrice(cell.offer) : null;
  }

  protected cellTitle(cell: MatrixCell): string {
    if (!cell.offer) {
      return `${cell.provider.name}: no offer for this model`;
    }
    const offer = cell.offer;
    return [
      `${cell.provider.name} · ${offer.modelName}`,
      `Variant: ${offer.variantLabel}`,
      `Input: ${formatPrice(offer.input)} / 1M`,
      `Cached: ${formatPrice(offer.cacheRead)} / 1M`,
      `Output: ${formatPrice(offer.output)} / 1M`,
      `Context: ${formatContext(offer.context)}`,
      ...(offer.note ? [offer.note] : []),
      `Verified: ${formatDate(offer.verifiedAt)}`,
    ].join('\n');
  }
}
