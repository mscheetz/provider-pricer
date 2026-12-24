import { Component, computed, inject, signal } from '@angular/core';
import { ThemeService } from './core/theme';
import { PricingStore } from './core/pricing-store';
import { matchesModelSearch } from './core/model-search';
import { formatDateTime, formatTime } from './core/format';
import { Leaderboard } from './components/leaderboard/leaderboard';
import { Matrix } from './components/matrix/matrix';
import { Calculator } from './components/calculator/calculator';
import { ProviderDirectory } from './components/provider-directory/provider-directory';
import { ModelManager } from './components/model-manager/model-manager';

@Component({
  selector: 'app-root',
  imports: [Leaderboard, Matrix, Calculator, ProviderDirectory, ModelManager],
  templateUrl: './app.html',
  styleUrl: './app.scss',
})
export class App {
  protected readonly store = inject(PricingStore);
  protected readonly theme = inject(ThemeService);
  protected readonly drawerOpen = signal(false);
  protected readonly drawerTab = signal<'models' | 'providers'>('models');
  protected readonly modelQuery = signal('');
  protected readonly formatDateTime = formatDateTime;
  protected readonly formatTime = formatTime;

  protected readonly modelSearchResults = computed(() => {
    const query = this.modelQuery().trim();
    if (!query) return [];
    const selected = new Set(this.store.selectedFamilyIds());
    return this.store
      .availableFamilies()
      .filter((family) =>
        matchesModelSearch(query, [
          family.name,
          family.shortName,
          family.id,
          family.creator.name,
          family.creator.id,
        ]),
      )
      .map((family) => ({
        ...family,
        selected: selected.has(family.id),
      }))
      .sort((a, b) => {
        if (a.selected !== b.selected) return a.selected ? -1 : 1;
        return a.name.localeCompare(b.name);
      })
      .slice(0, 20);
  });

  protected openManager(tab: 'models' | 'providers' = 'models'): void {
    this.drawerTab.set(tab);
    this.drawerOpen.set(true);
  }

  protected setModelQuery(value: string): void {
    this.modelQuery.set(value);
  }

  protected clearModelQuery(): void {
    this.modelQuery.set('');
  }

  protected chooseModelSearchResult(familyId: string): void {
    if (this.store.selectedFamilyIds().includes(familyId)) {
      this.store.selectFamily(familyId);
    } else {
      this.store.addFamily(familyId);
    }
    this.modelQuery.set('');
  }
}
