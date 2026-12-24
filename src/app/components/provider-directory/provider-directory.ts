import { Component, inject } from '@angular/core';
import { PricingStore } from '../../core/pricing-store';
import { formatContext, formatDate, formatPrice } from '../../core/format';
import type { ProviderInfo } from '../../data/types';

@Component({
  selector: 'app-provider-directory',
  templateUrl: './provider-directory.html',
  styleUrl: './provider-directory.scss',
})
export class ProviderDirectory {
  protected readonly store = inject(PricingStore);
  protected readonly formatPrice = formatPrice;
  protected readonly formatDate = formatDate;
  protected readonly formatContext = formatContext;

  protected initials(name: string): string {
    return name
      .replace(/[^a-zA-Z0-9 ]/g, ' ')
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() ?? '')
      .join('');
  }

  protected sourceLabel(provider: ProviderInfo): string {
    if (provider.source === 'custom') return 'Custom entry';
    if (provider.source === 'models.dev') return 'Live feed';
    return provider.apiUrl ? 'Snapshot API' : 'Snapshot';
  }
}
