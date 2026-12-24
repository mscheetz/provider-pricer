# Provider Pricer

A one-page Angular dashboard comparing per-million-token pricing across the 14 built-in providers, plus any custom providers you add locally. It covers input, output and cached-input pricing, standard vs. abliterated / uncensored variants, a provider leaderboard, model-by-provider matrix, monthly cost calculator and a local model manager.

## Run it

```bash
npm install
npm start        # http://localhost:4200 (also starts the pricing proxy)
npm run build    # static production build in dist/provider-pricer
npm test         # unit + parser tests
```

Node 22.22+ / 24.15+ / 26+ is required by Angular 22. The project was built and tested with Node 26.14.

## Deploy to GitHub Pages

This repo includes a GitHub Actions workflow at `.github/workflows/deploy-pages.yml`. It builds with the correct sub-path base href for project pages and publishes `dist/provider-pricer/browser`.

1. Push the workflow to the default branch (`master` or `main`).
2. In the repository, open **Settings → Pages**.
3. Set **Source** to **GitHub Actions**.
4. Run the **Deploy to GitHub Pages** workflow, or push a commit to the default branch.

For `mscheetz/provider-pricer`, the deployed site will be:

```text
https://mscheetz.github.io/provider-pricer/
```

The workflow detects `<user>.github.io` repositories and uses `/` as the base href; project repositories use `/<repo-name>/`. If you serve the app from a custom domain at the root, use `--base-href /`. To test a project build locally:

```bash
npm run build -- --base-href /provider-pricer/
```

GitHub Pages is a static host, so the local pricing proxy is not available there. Auto-import still tries direct fetches; for CORS-blocked providers use the paste fallback. Custom providers and selections are stored per browser origin, so they do not transfer from localhost to the deployed site.

## What it shows

- **Leaderboard** — every offer for the selected model family, ranked by a 3:1 input:output blended price. Input, cached input, output, context, variant and source link are visible. Expand any row for cache-write pricing and provenance. Cheapest input, output and blended offers are highlighted.
- **Base-model picker** — families with distinct sub-models (GPT-6.1 Sol/Terra, Qwen 3.8 Max/Flash/27B/Prime/0902, Inkling 2 Small/Mini) default to the flagship and let you switch variants.
- **Comparison matrix** — one row per selected model family, one column per provider, with the cheapest eligible offer in each cell. Sticky table header, bounded vertical scroll and horizontal scroll on desktop; stacked provider cards on mobile.
- **Token calculator** — requests/month, input/output tokens, cache-hit rate and workload presets, ranked by estimated monthly cost.
- **Provider directory** — all 14 built-in providers plus any custom entries, including sources that do not carry the tracked model families. Providers can be hidden from every comparison view with **Hide** / **Show**.
- **Model manager** — add or remove any model family, filter the catalog by model creator (Anthropic, OpenAI, DeepSeek, Alibaba, …), and add custom providers with their own price offers. Its **Providers** tab includes or excludes providers from the leaderboard, matrix and calculator. The model and provider lists are sorted alphabetically. Model, provider and custom data are persisted in `localStorage`.
- **Model search** — the model bar and model manager support partial, punctuation-insensitive search by model name or creator, for example `DeepSeek V`, `DeepSeek V4.1 Flash`, `GLM 5.4` or `Alibaba`. Matching models can be opened or added directly from the model bar results.
- **Default model list** — 14 default pills mapped from the top 15 of the [Website (Fullstack, Agentic) leaderboard on intelligence.ai](https://intelligence.ai/leaderboard/code/fullstack) (GPT-6.2 Astra and Sol share one pill). Default pills stay in leaderboard rank order; user-added models follow alphabetically by model name. The catalog also includes 30 curated family rules, with additional families available through search and the model manager. When extra pills have been added, **Reset to defaults** in the model bar removes them and restores the default set.
- **Theme** — light by default, dark toggle persisted in `localStorage`.

Prices are USD per 1M tokens. The default view is standard pay-as-you-go list pricing. Spot, flex, TEE, ultrafast, US-region and router aliases are retained behind a toggle rather than mixed into the headline ranking. AllModels prices include its 5.5% platform fee and are labeled as such.

Local state keys:

| Key | Purpose |
|---|---|
| `pp.selectedFamilies` | Model families in the matrix |
| `pp.selectedFamily` | Active model family |
| `pp.baseVariants` | Flagship / base-model picker choice per family |
| `pp.selectedProviders` | Providers included in comparisons |
| `pp.customProviders` | Manually entered providers and offers |
| `pp.defaultsFingerprint` | Tracks which default-list version was merged |
| `pp.includeAlternates` | Spot / flex / TEE tier toggle |
| `pp.theme` | Light or dark theme |

An empty provider selection is allowed and persists; the matrix shows an empty state until a provider is added back.

### Custom providers

In **Add provider → Add a new provider**, enter a provider name, optional website, and either a pricing page URL, a pricing API URL, or both. The pricing page may be the provider’s documentation pricing section (for example `/docs/pricing` or `api-docs.example.com/.../pricing`). **Fetch models & prices** tries the API first, then the HTML page, and extracts model names plus input/output/cache prices.

Imported models are shown with checkboxes; models matching the 30 curated families are preselected, and **Show all** reveals the rest. Explicit row labels such as **Input**, **Cached Input** and **Output** take priority over column order, and detected units are normalized to USD per 1M tokens, including pages priced per 1K tokens, per token, or in cents. A **Price multiplier** field can correct a page whose units are still ambiguous.

If a site blocks browser requests with CORS, paste the page HTML or JSON into the fallback box and parse it. You can also skip auto-import and enter one offer manually.

The first offer is created with the provider; **+ Offer** on a custom provider row adds more models from the same source. Model families are auto-detected from the model name, so a tracked model immediately lands in the right leaderboard and matrix; unknown names create a new local family.

Imported and manually entered prices are marked **Custom entry** everywhere. They are stored only in the current browser and can be deleted from the Providers tab.

### CORS and the local pricing proxy

Browser fetches are subject to CORS, so many pricing pages cannot be read directly (for example `api-docs.deepseek.com/quick_start/pricing`). `npm start` also launches a small local proxy on port `8787`; the Angular dev server forwards `/pricing-proxy/*` to it, letting the importer fetch blocked pages server-side and automatically retry.

The proxy accepts a single public HTTP/HTTPS URL, rejects private addresses, times out after 25 seconds and caps responses at 8 MB. Run it separately with `npm run proxy` if needed. A static production build has no proxy endpoint, so those deployments use the paste fallback.

## Data sources

| Provider | Source | Refresh |
|---|---|---|
| Venice AI | models.dev `venice` | Live in browser / snapshot |
| Abliteration | models.dev `abliteration-ai` | Live in browser / snapshot |
| Refuseless | models.dev `refuseless` | Live in browser / snapshot |
| OpenRouter | models.dev `openrouter` | Live in browser / snapshot |
| DeepInfra | models.dev `deepinfra` | Live in browser / snapshot |
| Together AI | models.dev `togetherai` | Live in browser / snapshot |
| Fireworks AI | models.dev `fireworks-ai` | Live in browser / snapshot |
| Groq | models.dev `groq` | Live in browser / snapshot |
| Abliterator | abliterator.ai/pricing | Verified snapshot |
| Lutheos | lutheos.com/pricing | Verified snapshot |
| UncensoredLLM.ai | uncensoredllm.ai/pricing | Verified snapshot |
| AllModels | allmodels.io/llm/models | Verified snapshot |
| Unlid | unlid.ai/models | Verified snapshot |
| OpenUncensored | api.openuncensored.com/v1/models | Verified snapshot (JSON API) |

models.dev shards use `cost.text.input.price`, `cost.text.input.cache.read` and `cost.text.output.price`. The five HTML sources and the OpenUncensored public models API are parsed by adapters in `src/app/data/scraped-parsers.ts`; OpenUncensored reports per-token prices, which are converted to USD per 1M tokens.

### Refresh the bundled snapshot

```bash
npm run data:refresh   # fetch all 14 sources, write public/data/prices.json
npm run data:validate  # assert all providers, default families and offer ids
```

The app fetches the bundled `public/data/prices.json` at startup. “Refresh live” re-fetches the eight models.dev shards in the browser and leaves the six snapshot providers on their verified snapshot date.

Each snapshot records `generatedAt` in UTC plus `generatedAtLocal` and `generatedTimeZone`, so the header can show the exact generation time in local time.

### Adding a source adapter

1. Add a parser to `src/app/data/scraped-parsers.ts` returning `RawScrapedModel[]`.
2. Register the URL and parser in `scripts/refresh-prices.mts`.
3. Add fixture coverage in `src/app/data/scraped-parsers.spec.ts`.
4. Run `npm run data:refresh && npm run data:validate && npm test`.

## Project structure

```text
src/app/
  app.ts / app.html / app.scss
  core/
    pricing-store.ts      # signals, selection, custom providers, live refresh
    calculator.ts         # pure monthly-cost estimate
    custom-provider.ts    # manual provider + offer builders
    model-search.ts       # partial name / creator matching
    pricing-import.ts     # HTML / JSON pricing auto-import
    format.ts             # price / context / date formatting
    theme.ts              # light + dark persistence
  data/
    catalog.ts            # 14 providers, 30 family rules, blending
    normalize.ts          # models.dev + snapshotted normalization
    scraped-parsers.ts    # five HTML adapters + OpenUncensored JSON API
    types.ts              # snapshot / offer / provider types
  components/
    leaderboard/
    matrix/
    calculator/
    provider-directory/
    model-manager/
public/data/prices.json   # bundled snapshot
scripts/
  refresh-prices.mts      # snapshot generator
  validate-snapshot.mjs   # snapshot assertions
  pricing-proxy.mjs       # local CORS-safe pricing fetch proxy
```

## Pricing rules and limits

- Blended price is `(3 × input + output) / 4`. The calculator uses the full input/output/cache model instead.
- Cache-read pricing is shown only when published; missing values display `—`, never `$0`.
- Cache-write pricing appears in the offer tooltip when published, but is not part of the headline or calculator.
- Free or unknown `$0` prices are not treated as cheapest unless explicitly free.
- Scraped providers are snapshots, not live feeds; their verified date and source link are shown.
- Taxes, monthly-plan discounts, crypto discounts, minimums and enterprise pricing are excluded.
- Model families are intentionally broad (e.g. Qwen 3.8 includes Max, Flash and 27B); the base-model picker defaults to the flagship (Max, Sol, Small) and the exact model name is always visible so offers are not conflated.
- The creator filter attributes curated families explicitly, uses the canonical model id prefix when available, and falls back to model-name tokens for scraped-only families. Unattributed builds are grouped as “Other / unattributed”.

## Verification

```bash
npm test               # 114 tests: family matching, search, creators, providers, pricing import, parsers, calculator, app render
npm run build          # production bundle
npm run data:validate  # 1,163 offers, 14 providers, 30 curated families (14 default pills)
```

## License

MIT — see [LICENSE](LICENSE). The license covers the application code. Provider names, model names and pricing data belong to their respective providers and are included for comparison only; they are not part of the licensed software.
