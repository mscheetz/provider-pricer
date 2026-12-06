import {
  decodeEntities,
  parseAbliterator,
  parseAllModels,
  parseLutheos,
  parseUncensoredLlm,
  parseUnlid,
} from './scraped-parsers';

describe('decodeEntities', () => {
  it('decodes named and numeric entities', () => {
    expect(decodeEntities('A &amp; B &#39;C&#39; &#x27;D&#x27;')).toBe(
      "A & B 'C' 'D'",
    );
  });
});

describe('parseAbliterator', () => {
  const html = `
    <div class="hmodels">
      <div class="hmodel">
        <span class="hname"><i></i><a href="/models/kimi-k3.1-pro-abliterated">Kimi K3.1 Pro Abliterated</a></span>
        <span class="hdesc"><code>kimi-k3.1-pro-abliterated</code> · 1M context, text and images</span>
        <span class="hcost">$4 in · $0.40 cached · $15 out</span>
      </div>
      <div class="hmodel">
        <span class="hname"><i></i><a href="/models/deepseek-v4.1-flash-abliterated">DeepSeek V4.1 Flash Abliterated</a></span>
        <span class="hdesc"><code>deepseek-v4.1-flash-abliterated</code> · 1M context</span>
        <span class="hcost">$0.12 in · $0.019 cached · $0.45 out</span>
      </div>
    </div>`;

  it('extracts name, id, prices and context', () => {
    const models = parseAbliterator(html);
    expect(models).toHaveLength(2);
    expect(models[0]).toMatchObject({
      id: 'kimi-k3.1-pro-abliterated',
      input: 4,
      cacheRead: 0.4,
      output: 15,
      context: 1_000_000,
    });
    expect(models[1].input).toBe(0.12);
  });
});

describe('parseLutheos', () => {
  const html = `
    <table><tbody>
      <tr class="_row" id="price-kimi-k3.1-pro-abliterated" data-row="">
        <th scope="row"><span><a class="_name" href="/models/kimi-k3.1-pro-abliterated">Kimi K3.1 Pro Abliterated</a></span></th>
        <td data-col="context">Context 1M tokens</td>
        <td data-col="input"><span>$1.75</span></td>
        <td data-col="cacheRead"><span>$0.175</span></td>
        <td data-col="output"><span>$3.50</span></td>
      </tr>
    </tbody></table>`;

  it('extracts labeled price columns', () => {
    const models = parseLutheos(html);
    expect(models).toHaveLength(1);
    expect(models[0]).toMatchObject({
      id: 'kimi-k3.1-pro-abliterated',
      name: 'Kimi K3.1 Pro Abliterated',
      input: 1.75,
      cacheRead: 0.175,
      output: 3.5,
      context: 1_000_000,
    });
  });
});

describe('parseAllModels', () => {
  const html = `
    <a class="model-catalog-card model-card" href="/llm/models/moonshotai/kimi-k3.1-pro-abliterated">
      <div class="model-catalog-card-body">
        <div class="model-catalog-card-title"><h3>MoonshotAI: Kimi K3.1 Pro Abliterated</h3></div>
        <code class="route-id">moonshotai/kimi-k3.1-pro-abliterated</code>
        <div class="model-meta">
          <span>by moonshotai</span><span>1M tokens context</span>
          <span>$1.50 /M input</span><span>$3 /M output</span>
        </div>
      </div>
    </a>`;

  it('applies the 5.5% platform fee and records it', () => {
    const models = parseAllModels(html);
    expect(models).toHaveLength(1);
    expect(models[0].input).toBeCloseTo(1.5825, 6);
    expect(models[0].output).toBeCloseTo(3.165, 6);
    expect(models[0].context).toBe(1_000_000);
    expect(models[0].note).toContain('5.5%');
  });
});

describe('parseUnlid', () => {
  const html = `
    <table><tbody>
      <tr id="glm-5.3-flash-uncensored" data-i="0" data-name="glm 5.3 flash · uncensored"
          data-in="0.24" data-out="0.96" data-cached="0.084" data-ctx="262144" data-rel="2026-08-28">
        <td>ignored</td>
      </tr>
    </tbody></table>`;

  it('reads data attributes', () => {
    const models = parseUnlid(html);
    expect(models).toHaveLength(1);
    expect(models[0]).toMatchObject({
      id: 'glm-5.3-flash-uncensored',
      name: 'glm 5.3 flash · uncensored',
      input: 0.24,
      output: 0.96,
      cacheRead: 0.084,
      context: 262144,
    });
  });
});

describe('parseUncensoredLlm', () => {
  const html = `
    <table><tbody>
      <tr role="row">
        <td role="cell" data-label="Model" data-primary="true"><span><a style="color:red" href="/models/glm-5.3-flash-uncensored">GLM-5.3 Flash Uncensored</a><span class="ed-meta" style="display:block">glm-5.3-flash-uncensored</span></span></td>
        <td role="cell" data-label="Build"><span class="ed-kind">Uncensored</span></td>
        <td role="cell" data-label="Input $/M" data-numeric="true">$0.1249</td>
        <td role="cell" data-label="Output $/M" data-sorted="true" data-numeric="true">$0.4373</td>
        <td role="cell" data-label="Context" data-numeric="true">128K</td>
        <td role="cell" data-label="Wire formats"><span class="ed-meta">openai</span></td>
      </tr>
    </tbody></table>`;

  it('extracts table cells and context', () => {
    const models = parseUncensoredLlm(html);
    expect(models).toHaveLength(1);
    expect(models[0]).toMatchObject({
      id: 'glm-5.3-flash-uncensored',
      name: 'GLM-5.3 Flash Uncensored',
      input: 0.1249,
      output: 0.4373,
      context: 128_000,
      variantHint: 'Uncensored',
    });
  });
});
