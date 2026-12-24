import {
  Component,
  computed,
  effect,
  HostListener,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { PricingStore } from '../../core/pricing-store';
import type { CustomOfferDetails } from '../../core/custom-provider';
import {
  fetchPricingImport,
  parsePricingText,
  type PricingImportResult,
} from '../../core/pricing-import';
import { matchFamily } from '../../data/catalog';
import { matchesModelSearch } from '../../core/model-search';
import { formatPrice } from '../../core/format';
import type { ProviderInfo } from '../../data/types';

interface CustomFormState {
  name: string;
  url: string;
  pricingUrl: string;
  apiUrl: string;
  modelName: string;
  input: string;
  output: string;
  cacheRead: string;
  cacheWrite: string;
  context: string;
  note: string;
}

interface ImportedRow extends CustomOfferDetails {
  id: string;
  selected: boolean;
  familyId: string | null;
  familyName: string | null;
}

function emptyCustomForm(): CustomFormState {
  return {
    name: '',
    url: '',
    pricingUrl: '',
    apiUrl: '',
    modelName: '',
    input: '',
    output: '',
    cacheRead: '',
    cacheWrite: '',
    context: '',
    note: '',
  };
}

@Component({
  selector: 'app-model-manager',
  templateUrl: './model-manager.html',
  styleUrl: './model-manager.scss',
})
export class ModelManager {
  protected readonly store = inject(PricingStore);
  readonly open = input(false);
  readonly initialTab = input<'models' | 'providers'>('models');
  readonly closed = output<void>();

  protected readonly mode = signal<'models' | 'providers'>('models');
  protected readonly query = signal('');
  protected readonly creator = signal('all');

  protected readonly customFormOpen = signal(false);
  protected readonly customProviderId = signal<string | null>(null);
  protected readonly customDraft = signal<CustomFormState>(emptyCustomForm());
  protected readonly customError = signal<string | null>(null);
  protected readonly importLoading = signal(false);
  protected readonly importError = signal<string | null>(null);
  protected readonly importRows = signal<ImportedRow[]>([]);
  protected readonly importOnlyTracked = signal(true);
  protected readonly importScale = signal(1);
  protected readonly pasteText = signal('');
  protected readonly formatPrice = formatPrice;

  constructor() {
    effect(() => {
      if (this.open()) this.mode.set(this.initialTab());
    });
  }

  protected readonly filtered = computed(() => {
    const query = this.query().trim();
    const creator = this.creator();
    const selected = new Set(this.store.selectedFamilyIds());
    return this.store
      .availableFamilies()
      .filter((family) => {
        if (creator !== 'all' && family.creator.id !== creator) return false;
        if (!query) return true;
        return matchesModelSearch(query, [
          family.name,
          family.shortName,
          family.id,
          family.creator.name,
          family.creator.id,
        ]);
      })
      .map((family) => ({
        ...family,
        selected: selected.has(family.id),
      }))
      .sort((a, b) => a.name.localeCompare(b.name));
  });

  protected readonly selectedCount = computed(
    () => this.store.selectedFamilies().length,
  );

  protected readonly selectedProviderCount = computed(
    () => this.store.selectedProviders().length,
  );

  protected readonly customEditingProvider = computed(
    () =>
      this.store
        .customProviders()
        .find((record) => record.provider.id === this.customProviderId())
        ?.provider ?? null,
  );

  protected readonly customImportUrls = computed(() => {
    const editing = this.customEditingProvider();
    if (editing) {
      return [editing.apiUrl ?? '', editing.pricingUrl].filter(Boolean);
    }
    const draft = this.customDraft();
    return [draft.apiUrl, draft.pricingUrl].filter(Boolean);
  });

  protected readonly selectedImportCount = computed(
    () => this.importRows().filter((row) => row.selected).length,
  );

  protected readonly trackedImportCount = computed(
    () => this.importRows().filter((row) => row.familyId).length,
  );

  protected readonly visibleImportRows = computed(() => {
    const rows = this.importRows();
    if (!this.importOnlyTracked()) return rows;
    const tracked = rows.filter((row) => row.familyId);
    return tracked.length ? tracked : rows;
  });

  @HostListener('document:keydown.escape')
  protected onEscape(): void {
    if (this.customFormOpen()) {
      this.cancelCustom();
      return;
    }
    if (this.open()) this.closed.emit();
  }

  protected close(): void {
    this.closed.emit();
  }

  protected setMode(mode: 'models' | 'providers'): void {
    this.customFormOpen.set(false);
    this.mode.set(mode);
  }

  protected toggle(familyId: string): void {
    this.store.toggleFamily(familyId);
  }

  protected toggleProvider(providerId: string): void {
    this.store.toggleProvider(providerId);
  }

  protected reset(): void {
    if (this.mode() === 'providers') {
      this.store.resetProviders();
      return;
    }
    this.query.set('');
    this.creator.set('all');
    this.store.resetFamilies();
  }

  protected clearFilters(): void {
    this.query.set('');
    this.creator.set('all');
  }

  protected setQuery(value: string): void {
    this.query.set(value);
  }

  protected setCreator(value: string): void {
    this.creator.set(value);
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

  protected sourceLabel(provider: ProviderInfo): string {
    if (provider.source === 'custom') return 'Custom entry';
    if (provider.source === 'models.dev') return 'Live feed';
    return provider.apiUrl ? 'Snapshot API' : 'Snapshot';
  }

  protected startCustomProvider(): void {
    this.customProviderId.set(null);
    this.customDraft.set(emptyCustomForm());
    this.customError.set(null);
    this.resetImport();
    this.customFormOpen.set(true);
  }

  protected startCustomOffer(providerId: string): void {
    this.customProviderId.set(providerId);
    this.customDraft.set(emptyCustomForm());
    this.customError.set(null);
    this.resetImport();
    this.customFormOpen.set(true);
  }

  protected cancelCustom(): void {
    this.customFormOpen.set(false);
    this.customProviderId.set(null);
    this.customDraft.set(emptyCustomForm());
    this.customError.set(null);
    this.resetImport();
  }

  private resetImport(): void {
    this.importRows.set([]);
    this.importError.set(null);
    this.importLoading.set(false);
    this.importOnlyTracked.set(true);
    this.importScale.set(1);
    this.pasteText.set('');
  }

  protected setCustomField(field: keyof CustomFormState, value: string): void {
    this.customDraft.update((draft) => ({ ...draft, [field]: value }));
    this.customError.set(null);
  }

  protected submitCustom(event: Event): void {
    event.preventDefault();
    if (this.importRows().length) {
      this.addImportedOffers();
      return;
    }
    this.saveCustom();
  }

  protected async fetchCustomPricing(): Promise<void> {
    const urls = this.customImportUrls();
    if (!urls.length) {
      this.importError.set(
        'Enter a pricing page URL or pricing API URL first.',
      );
      return;
    }
    this.importLoading.set(true);
    this.importError.set(null);
    this.importRows.set([]);
    try {
      const result = await fetchPricingImport(urls);
      this.applyImport(result);
    } catch (error) {
      const message = (error as Error).message;
      this.importError.set(
        /failed to fetch|networkerror|load failed/i.test(message)
          ? 'The provider blocked the browser request (CORS). Paste the pricing page HTML or JSON below and parse it.'
          : message,
      );
    } finally {
      this.importLoading.set(false);
    }
  }

  protected parseCustomPaste(): void {
    const text = this.pasteText().trim();
    if (!text) {
      this.importError.set('Paste the pricing page HTML or JSON first.');
      return;
    }
    const result = parsePricingText(text, this.customImportUrls()[0] ?? '');
    if (!result.offers.length) {
      this.importError.set(
        'No model prices were found in the pasted content. Make sure the pricing table or JSON is included.',
      );
      return;
    }
    this.applyImport(result);
  }

  private applyImport(result: PricingImportResult): void {
    const matched = result.offers.filter(
      (offer) => matchFamily(offer.modelName, offer.modelName) !== null,
    ).length;
    const selectAll = matched === 0 && result.offers.length <= 25;
    const rows: ImportedRow[] = result.offers.map((offer, index) => {
      const family = matchFamily(offer.modelName, offer.modelName);
      return {
        ...offer,
        id: `${index}:${offer.modelName.toLowerCase()}:${offer.input}:${offer.output}`,
        selected: Boolean(family) || selectAll,
        familyId: family?.familyId ?? null,
        familyName: family?.familyName ?? null,
      };
    });
    this.importRows.set(rows);
    this.importOnlyTracked.set(true);
    this.importScale.set(1);
    this.importError.set(null);

    if (!this.customProviderId()) {
      const source = result.sourceUrl ?? this.customImportUrls()[0] ?? '';
      this.customDraft.update((draft) => ({
        ...draft,
        name:
          draft.name ||
          result.providerName ||
          this.providerNameFromUrl(source),
        pricingUrl:
          draft.pricingUrl || draft.apiUrl ? draft.pricingUrl : source,
      }));
    }
  }

  private providerNameFromUrl(url: string): string {
    try {
      const host = new URL(url).hostname.replace(/^www\./, '');
      const label = host.split('.')[0] ?? '';
      return label
        .split(/[-_]/)
        .filter(Boolean)
        .map((part) => part[0]?.toUpperCase() + part.slice(1))
        .join(' ');
    } catch {
      return '';
    }
  }

  protected toggleImportRow(id: string): void {
    this.importRows.update((rows) =>
      rows.map((row) =>
        row.id === id ? { ...row, selected: !row.selected } : row,
      ),
    );
  }

  protected selectVisibleImports(selected: boolean): void {
    const visible = new Set(this.visibleImportRows().map((row) => row.id));
    this.importRows.update((rows) =>
      rows.map((row) =>
        visible.has(row.id) ? { ...row, selected } : row,
      ),
    );
  }

  protected setImportOnlyTracked(value: boolean): void {
    this.importOnlyTracked.set(value);
  }

  protected setImportScale(value: string): void {
    const parsed = Number(value);
    if (Number.isFinite(parsed) && parsed > 0) {
      this.importScale.set(parsed);
    }
  }

  protected scaledPrice(value: number | null): number | null {
    if (value === null) return null;
    return (
      Math.round(value * this.importScale() * 1_000_000) / 1_000_000
    );
  }

  protected showManualEntry(): void {
    this.importRows.set([]);
    this.importError.set(null);
    this.pasteText.set('');
  }

  protected cancelImport(): void {
    this.resetImport();
  }

  protected addImportedOffers(): void {
    const editingId = this.customProviderId();
    const draft = this.customDraft();
    const selected = this.importRows()
      .filter((row) => row.selected)
      .map<CustomOfferDetails>((row) => ({
        modelName: row.modelName,
        input: this.scaledPrice(row.input) as number,
        output: this.scaledPrice(row.output) as number,
        cacheRead: this.scaledPrice(row.cacheRead),
        cacheWrite: this.scaledPrice(row.cacheWrite),
        context: row.context,
        note: row.note,
      }));

    if (!selected.length) {
      this.customError.set('Select at least one imported model.');
      return;
    }
    if (!editingId) {
      if (!draft.name.trim()) {
        this.customError.set('Provider name is required.');
        return;
      }
      if (!draft.pricingUrl.trim() && !draft.apiUrl.trim()) {
        this.customError.set('Enter a pricing page URL or pricing API URL.');
        return;
      }
    }

    const result = editingId
      ? this.store.addCustomOffers(editingId, selected)
      : this.store.addCustomProviderWithOffers(
          {
            name: draft.name,
            url: draft.url,
            pricingUrl: draft.pricingUrl,
            apiUrl: draft.apiUrl,
          },
          selected,
        );

    if (!result) {
      this.customError.set('Could not add the imported offers.');
      return;
    }

    this.customFormOpen.set(false);
    this.customProviderId.set(null);
    this.customDraft.set(emptyCustomForm());
    this.customError.set(null);
    this.resetImport();
  }

  protected saveCustom(): void {
    const draft = this.customDraft();
    const editingId = this.customProviderId();
    const errors: string[] = [];
    const name = draft.name.trim();
    const modelName = draft.modelName.trim();
    const pricingUrl = draft.pricingUrl.trim();
    const apiUrl = draft.apiUrl.trim();

    if (!editingId && !name) errors.push('Provider name is required.');
    if (!editingId && !pricingUrl && !apiUrl) {
      errors.push('Enter a pricing page URL or pricing API URL.');
    }
    if (!modelName) errors.push('Model name is required.');

    const requiredNumber = (label: string, value: string): number | null => {
      if (!value.trim()) {
        errors.push(`${label} is required.`);
        return null;
      }
      const parsed = Number(value);
      if (!Number.isFinite(parsed) || parsed < 0) {
        errors.push(`${label} must be a non-negative number.`);
        return null;
      }
      return parsed;
    };
    const optionalNumber = (label: string, value: string): number | null => {
      if (!value.trim()) return null;
      const parsed = Number(value);
      if (!Number.isFinite(parsed) || parsed < 0) {
        errors.push(`${label} must be a non-negative number.`);
        return null;
      }
      return parsed;
    };

    const input = requiredNumber('Input price', draft.input);
    const output = requiredNumber('Output price', draft.output);
    const cacheRead = optionalNumber('Cached input price', draft.cacheRead);
    const cacheWrite = optionalNumber('Cache write price', draft.cacheWrite);
    const context = optionalNumber('Context length', draft.context);

    if (errors.length) {
      this.customError.set(errors[0]);
      return;
    }

    const offer: CustomOfferDetails = {
      modelName,
      input: input as number,
      output: output as number,
      cacheRead,
      cacheWrite,
      context: context === null ? null : Math.round(context),
      note: draft.note.trim() || null,
    };

    const result = editingId
      ? this.store.addCustomOffer(editingId, offer)
      : this.store.addCustomProvider(
          { name, url: draft.url, pricingUrl, apiUrl },
          offer,
        );

    if (!result) {
      this.customError.set('Could not save this provider. Check the details.');
      return;
    }

    this.customFormOpen.set(false);
    this.customProviderId.set(null);
    this.customDraft.set(emptyCustomForm());
    this.customError.set(null);
    this.resetImport();
  }

  protected deleteCustomProvider(provider: ProviderInfo): void {
    const confirmed =
      typeof confirm === 'undefined' ||
      confirm(`Delete ${provider.name} and all of its custom offers?`);
    if (!confirmed) return;
    this.store.deleteCustomProvider(provider.id);
  }
}
