# Provider Pricer — Implementation Plan

**Status:** Approved
**Date:** 2026-12-06
**Scope:** One-page Angular dashboard comparing live per-1M-token pricing across the 13 providers listed in `providers.md`.

---

## 1. Product

A single-page Angular dashboard, no backend, focused on exact per-1M-token pricing across the 13 providers in `providers.md`.

### Main sections

1. **Header** — brand, data freshness, theme toggle, refresh action.
2. **Model picker** — defaults to **DeepSeek V4.1 Flash 1017**; searchable.
3. **Provider leaderboard** — every provider offering the selected model, ranked by blended cost. Shows input, output, cached input, context window, offer variant (standard / abliterated / uncensored), and source link. Cheapest input, output, and blended offers get badges.
4. **Comparison matrix** — rows are the selected models, columns are providers. Sticky headers, cheapest-per-row highlighting, horizontal scroll on desktop, stacked cards on mobile.
5. **Cost calculator** — input tokens, output tokens, cache-hit percentage, requests/month → monthly ranking per provider and savings vs. the most expensive option.
6. **Provider directory** — all 13 providers, their featured model, data-verified date, and outbound link, so providers that do not offer the selected model are still represented.
7. **Manage models drawer** — add/remove models, reset to the 13 defaults, saved in `localStorage`.

### Pricing display rules

- **Input** and **output** $/1M tokens are always shown.
- **Cached input (read)** is shown wherever the provider publishes it. Missing cache prices show `—`, never `$0`.
- **Cache write** is shown in expanded offer details when published.
- The calculator accepts a cache-hit percentage so cached-read pricing affects the monthly ranking.
- The headline leaderboard blend defaults to standard input/output so the ranking does not assume a cache rate.
- Zero or missing prices show as “Free” or “—”, and are not treated as cheapest unless genuinely free.

### Add/remove models

- Remove any of the 13 default models from the matrix.
- Re-add them later.
- Search the full aggregated chat-model catalog and add other models offered by these providers.
- Auto-switch the selected model if the current one is removed.
- Reset to the `providers.md` defaults.
- Persist the custom set locally (no account/backend).
- Models offered by only one provider are allowed but flagged “single provider.”
- Manual price entry for models outside every provider feed is out of scope for v1.

---

## 2. Design Decisions

| Decision | Choice |
|---|---|
| Framework | Angular 22.3, standalone, zoneless, signals |
| Styling | SCSS with CSS variables |
| Routing / SSR | None |
| Theme | Light default + persistent light/dark toggle |
| Default leaderboard model | DeepSeek V4.1 Flash 1017 |
| Currency / unit | USD per 1M tokens |
| Default offer selection | Standard on-demand pay-as-you-go list price |
| Excluded aliases | Batch, TEE, router, spot, flex, ultrafast, region-specific |
| Variants | Labeled, not normalized away |
| Backend | None — static snapshot + browser revalidation for models.dev providers |

---

## 3. Data Pipeline

### Primary feed — models.dev v2 per-provider shards

Used for the 8 indexed providers:

| Provider | models.dev slug |
|---|---|
| Venice AI | `venice` |
| Abliteration | `abliteration-ai` |
| Refuseless | `refuseless` |
| OpenRouter | `openrouter` |
| DeepInfra | `deepinfra` |
| Together AI | `togetherai` |
| Fireworks AI | `fireworks-ai` |
| Groq | `groq` |

- Endpoint: `https://models.dev/experimental/v2.0/providers/{provider-id}.json`
- Index: `https://models.dev/experimental/v2.0/index.json`
- Costs: `cost.text.input.price`, `cost.text.input.cache.read`, `cost.text.output.price` (USD per 1M tokens).
- `canonical_id` drives cross-provider model matching.

### Scraped feeds — 5 providers without models.dev entries

| Provider | Source | Structure |
|---|---|---|
| Abliterator | `abliterator.ai/pricing` | Server-rendered cards |
| Lutheos | `lutheos.com/pricing` | Server-rendered table; row IDs and labeled `data-col` columns |
| AllModels | `allmodels.io/llm/models` | Server-rendered catalog + 5.5% platform fee |
| Unlid | `unlid.ai/models` | Server-rendered rows with `data-in` / `data-out` / `data-cached` / `data-ctx` |
| UncensoredLLM.ai | `uncensoredllm.ai/pricing` | Server-rendered pricing page (Next.js) |

- Each provider gets a small adapter with saved HTML fixtures and tests.
- No headless browser required — all pages expose server-rendered rows.
- AllModels prices have the 5.5% platform fee applied and are labeled “incl. router fee.”

### Normalization rules

- USD per 1M tokens; cache-read pricing when published.
- Exclude batch/TEE/router/spot/flex/ultrafast/region aliases from default pricing; retain as alternate offers.
- Use pay-as-you-go list prices; ignore monthly-plan and crypto-plan discounts.
- Label standard vs. abliterated/uncensored variants.
- Treat `$0` as free only when explicitly stated; otherwise show unavailable.

### Refresh

- `npm run data:refresh` fetches models.dev and the five pricing pages, validates parsed offers, and writes `public/data/prices.json`.
- The app ships with that snapshot.
- A manual “Refresh live” action re-fetches the 8 models.dev providers in the browser.
- The 5 scraped providers keep their snapshot with a “verified on” date.
- Source links and per-provider freshness are always visible.

---

## 4. Model Catalog

`providers.md` lists 13 model families. Each family uses one flagship variant plus a variant picker.

1. Claude Sonnet 5.5
2. GPT-6.1 (Sol / Terra)
3. Kimi K3.1 Pro
4. Gemini 4 Neon
5. Kimi K3
6. Qwen 3.8 (Max / Flash / 27B / Prime / 0902)
7. Inkling 2 (Mini / Small)
8. DeepSeek V4.1 Flash
9. DeepSeek V4.1 Flash 1017
10. GLM 5.3
11. GLM 5.3 Flash
12. Hy4 Flash
13. MiniMax M3.1 Flash

Known conflicts to handle explicitly:

- **GPT-6.1** — Sol and Terra are distinct; default to Sol, offer Terra in the picker.
- **Qwen 3.8** — default to Max; offer Flash, 27B, Prime, 0902.
- **Inkling 2** — default to Small; offer Mini.
- **Kimi K3.1 Pro** — standard vs. highspeed variants.
- **Abliterated/uncensored variants** — surfaced as separate labeled offers, not merged.

### Current price data (verified 2026-12-06)

Sample of the spread for DeepSeek V4.1 Flash 1017 input per 1M tokens:

- Unlid: ~$0.0107 (fast) / $0.098 (standard via DeepInfra)
- Refuseless: $0.01
- OpenRouter: $0.02
- DeepInfra: $0.098
- Venice: $0.30
- Together / Fireworks: $0.30
- Lutheos: $0.08 (standard) / $0.10 (abliterated)
- Abliterator: $0.12

Kimi K3.1 Pro input: Unlid ~$0.37, Venice $2, Abliterator $4.
Output ranges from ~$2.67 (Unlid) to $15 (Abliterator).

---

## 5. Stack & Structure

- Angular 22.3, standalone, signals, SCSS, no router/SSR.
- Node 26.14 LTS, npm, Vitest.
- Scaffold in a temp directory and copy into the repo root so `.git`, `providers.md`, and `docs/` are preserved.
- Custom SCSS with light/dark CSS variables. No Material or Tailwind unless a need appears.
- Tabular numerals for prices, accessible tables, keyboard-friendly drawer, responsive down to mobile.

```text
src/app/
  app.ts / app.html / app.scss
  core/pricing-store.ts
  core/theme.ts
  data/catalog.ts
  data/types.ts
  data/normalize.ts
  components/...
public/data/prices.json
scripts/refresh-prices.ts
scripts/sources/*.ts
scripts/__fixtures__/*.html
```

---

## 6. Verification

- Unit tests for normalization, family matching, AllModels fee, cheapest-offer selection, and calculator math.
- Parser fixture tests for all five scraped providers.
- Snapshot validation: all 13 providers present, expected model coverage, no duplicate identities.
- `npm test` and `npm run build` must pass.
- Manual desktop/mobile check with `ng serve`.

---

## 7. Known Limits

- Scraped providers are snapshot-based, not live in the browser.
- Prices exclude taxes, plan discounts, cache-write fees, and enterprise pricing unless explicitly shown.
- Variant differences are labeled, not normalized away.
- models.dev coverage varies by provider; missing models show an explicit “pricing unavailable” state.

---

## 8. Build Order

1. Install Node 26 and scaffold Angular 22 into the repo safely.
2. Build the provider/model catalog and price-normalization layer.
3. Add the models.dev + five-provider refresh pipeline with fixtures.
4. Build the leaderboard, matrix, calculator, theme toggle, and model manager.
5. Run parser tests, the production build, and a desktop/mobile check.
