import { Component, inject, signal } from '@angular/core';
import { ThemeService } from './core/theme';
import { PricingStore } from './core/pricing-store';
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
  protected readonly formatDateTime = formatDateTime;
  protected readonly formatTime = formatTime;

  protected openManager(tab: 'models' | 'providers' = 'models'): void {
    this.drawerTab.set(tab);
    this.drawerOpen.set(true);
  }
}
