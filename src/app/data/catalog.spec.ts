import {
  blendedPrice,
  DEFAULT_FAMILIES,
  DEFAULT_PILL_FAMILY_IDS,
  detectCreator,
  detectModelVariant,
  detectVariant,
  discoveredFamily,
  isAlternateOffer,
  matchFamily,
} from './catalog';

describe('family matching', () => {
  const cases: Array<[string, string, string]> = [
    ['Claude Fable 5.1', 'anthropic/claude-fable-5-1', 'claude-fable-5.1'],
    ['Claude Fable 5.2', 'anthropic/claude-fable-5-2', 'claude-fable-5.2'],
    ['Claude Opus 5.5', 'anthropic/claude-opus-5-5', 'claude-opus-5.5'],
    ['Claude Opus 5.6', 'anthropic/claude-opus-5-6', 'claude-opus-5.6'],
    ['Claude Sonnet 5.5', 'anthropic/claude-sonnet-5-5', 'claude-sonnet-5.5'],
    ['Claude Sonnet 5.6', 'anthropic/claude-sonnet-5-6', 'claude-sonnet-5.6'],
    ['GPT-6.3 Astra', 'openai/gpt-6.3-astra', 'gpt-6.3'],
    ['GPT-6 Astra', 'openai/gpt-6-astra', 'gpt-6'],
    ['GPT-6 Sol', 'openai/gpt-6-sol', 'gpt-6'],
    ['Gemini Helium', 'google/gemini-helium', 'gemini-helium'],
    ['MiniMax-M4-Highspeed', 'minimax/minimax-m4-highspeed', 'minimax-m4'],
    ['Muse Wonder Full', 'meta/muse-wonder-full', 'muse-wonder'],
    ['GPT-6.1 Sol', 'openai/gpt-6.1-sol', 'gpt-6.1'],
    ['GPT-6.1 Terra', 'openai-gpt-61-terra', 'gpt-6.1'],
    ['GPT-6.2 Sol', 'openai/gpt-6.2-sol', 'gpt-6.2'],
    ['GPT-6.2 Astra', 'openai/gpt-6.2-astra', 'gpt-6.2'],
    ['Gemini 4 Carbon', 'google/gemini-4-carbon', 'gemini-4-carbon'],
    ['Gemini 4 Hydrogen', 'google/gemini-4-hydrogen', 'gemini-4-hydrogen'],
    ['Grok 4.7', 'xai/grok-4.7', 'grok-4.7'],
    ['Kimi K3.1 Pro', 'moonshotai/kimi-k3.1-pro', 'kimi-k3.1-pro'],
    ['Kimi K3', 'moonshotai/kimi-k3', 'kimi-k3'],
    ['Kimi K3 Fast', 'kimi-k3-fast-api', 'kimi-k3'],
    ['Gemini 4 Neon', 'google/gemini-4-neon', 'gemini-4-neon'],
    ['Qwen 3.8 Max', 'qwen/qwen3.8-max-0902', 'qwen-3.8'],
    ['Qwen 3.8 27B', 'Qwen/Qwen3.8-27B', 'qwen-3.8'],
    ['Qwen 4 35B A3B', 'qwen/qwen4-35b-a3b', 'qwen-4-35b-a3b'],
    ['Qwen4 35B Abliterated', 'qwen4-35b-abliterated', 'qwen-4-35b-a3b'],
    ['Qwen4 35B A3B Uncensored', 'qwen4-35b-a3b-uncensored', 'qwen-4-35b-a3b'],
    ['Inkling 2 Mini', 'thinkingmachines/inkling-2-mini', 'inkling-2'],
    ['DeepSeek V4.1 Flash 1214', 'deepseek-ai/DeepSeek-V4.1-Flash-1214', 'deepseek-v4.1-flash-1214'],
    ['DeepSeek V4.1 Flash 1017', 'deepseek-v4-1-flash-1017', 'deepseek-v4.1-flash-1017'],
    ['DeepSeek V4.1 Flash', 'deepseek-ai/DeepSeek-V4.1-Flash', 'deepseek-v4.1-flash'],
    ['GLM 5.3 Flash', 'z-ai/glm-5.3-flash', 'glm-5.3-flash'],
    ['GLM 5.3', 'z-ai/glm-5.3', 'glm-5.3'],
    ['GLM 5.4', 'z-ai/glm-5.4', 'glm-5.4'],
    ['Hy4 flash', 'tencent/hy4-flash', 'hy4-flash'],
    ['MiniMax M3.1 Flash', 'minimax/minimax-m3.1-flash', 'minimax-m3.1-flash'],
  ];

  for (const [name, id, expected] of cases) {
    it(`maps ${name} to ${expected}`, () => {
      expect(matchFamily(id, name)?.familyId).toBe(expected);
    });
  }

  it('does not collapse Kimi K3.1 Pro into Kimi K3', () => {
    expect(matchFamily('kimi-k3.1-pro', 'Kimi K3.1 Pro')?.familyId).not.toBe(
      'kimi-k3',
    );
  });

  it('does not collapse Flash 1017 into the base Flash family', () => {
    expect(
      matchFamily('deepseek-v4.1-flash-1017', 'DeepSeek V4.1 Flash 1017')
        ?.familyId,
    ).not.toBe('deepseek-v4.1-flash');
  });

  it('does not read Qwen3 8B as the Qwen 3.8 family', () => {
    expect(matchFamily('grayline-qwen3-8b', 'GrayLine Qwen3 8B')).toBeNull();
    expect(matchFamily('qwen3-8b', 'Qwen3 8B')).toBeNull();
    expect(matchFamily('qwen/qwen3.8-27b', 'Qwen3.8 27B')?.familyId).toBe(
      'qwen-3.8',
    );
  });

  it('does not classify GPT-6.1 as GPT-6', () => {
    expect(matchFamily('openai/gpt-6.1-sol', 'GPT-6.1 Sol')?.familyId).toBe(
      'gpt-6.1',
    );
    expect(matchFamily('openai/gpt-6-sol', 'GPT-6 Sol')?.familyId).toBe(
      'gpt-6',
    );
    expect(matchFamily('openai/gpt-6.3-astra', 'GPT-6.3 Astra')?.familyId).toBe(
      'gpt-6.3',
    );
  });

  it('keeps GPT-6.2 separate from GPT-6.1', () => {
    expect(matchFamily('openai/gpt-6.2-sol', 'GPT-6.2 Sol')?.familyId).toBe(
      'gpt-6.2',
    );
    expect(matchFamily('openai/gpt-6.1-sol', 'GPT-6.1 Sol')?.familyId).toBe(
      'gpt-6.1',
    );
  });

  it('groups the curated family list by provider and model name', () => {
    expect(DEFAULT_FAMILIES.map((family) => family.id)).toEqual([
      'qwen-3.8',
      'qwen-4-35b-a3b',
      'claude-fable-5.1',
      'claude-fable-5.2',
      'claude-opus-5.5',
      'claude-opus-5.6',
      'claude-sonnet-5.5',
      'claude-sonnet-5.6',
      'deepseek-v4.1-flash',
      'deepseek-v4.1-flash-1017',
      'deepseek-v4.1-flash-1214',
      'gemini-4-carbon',
      'gemini-4-hydrogen',
      'gemini-4-neon',
      'gemini-helium',
      'muse-wonder',
      'minimax-m3.1-flash',
      'minimax-m4',
      'kimi-k3',
      'kimi-k3.1-pro',
      'gpt-6',
      'gpt-6.1',
      'gpt-6.2',
      'gpt-6.3',
      'hy4-flash',
      'inkling-2',
      'grok-4.7',
      'glm-5.3',
      'glm-5.3-flash',
      'glm-5.4',
    ]);
  });

  it('marks the top-15 leaderboard families as the default pills', () => {
    expect(DEFAULT_PILL_FAMILY_IDS).toHaveLength(14);
    expect(
      DEFAULT_FAMILIES.filter((family) => family.isDefault).map(
        (family) => family.id,
      ),
    ).toEqual([
      'claude-fable-5.1',
      'claude-fable-5.2',
      'claude-opus-5.5',
      'claude-sonnet-5.5',
      'deepseek-v4.1-flash-1214',
      'gemini-4-neon',
      'gemini-helium',
      'muse-wonder',
      'minimax-m4',
      'kimi-k3.1-pro',
      'gpt-6',
      'gpt-6.2',
      'gpt-6.3',
      'glm-5.4',
    ]);
    expect(new Set(DEFAULT_PILL_FAMILY_IDS)).toEqual(
      new Set(
        DEFAULT_FAMILIES.filter((family) => family.isDefault).map(
          (family) => family.id,
        ),
      ),
    );
  });

  it('keeps DeepSeek V4.1 Flash 1214 separate from 1017 and base Flash', () => {
    expect(
      matchFamily(
        'deepseek-ai/DeepSeek-V4.1-Flash-1214',
        'DeepSeek V4.1 Flash 1214',
      )?.familyId,
    ).toBe('deepseek-v4.1-flash-1214');
    expect(
      matchFamily(
        'deepseek-v4.1-flash-1214-uncensored',
        'DeepSeek V4.1 Flash 1214 Uncensored',
      )?.familyId,
    ).toBe('deepseek-v4.1-flash-1214');
    expect(
      matchFamily('deepseek-v4-1-flash-1017', 'DeepSeek V4.1 Flash 1017')
        ?.familyId,
    ).toBe('deepseek-v4.1-flash-1017');
    expect(
      matchFamily('deepseek-ai/DeepSeek-V4.1-Flash', 'DeepSeek V4.1 Flash')
        ?.familyId,
    ).toBe('deepseek-v4.1-flash');
  });

  it('uses a canonical id when the display name is ambiguous', () => {
    expect(
      discoveredFamily(
        'abliteration-ai',
        'abliterated-model-large-flash',
        'Abliterated Model Large Flash',
        'deepseek/deepseek-v4.1-flash-1017',
      ),
    ).toEqual({
      familyId: 'deepseek-v4.1-flash-1017',
      familyName: 'DeepSeek V4.1 Flash 1017',
    });
    expect(
      discoveredFamily(
        'abliteration-ai',
        'abliterated-model-large-flash-v2',
        'Abliterated Model Large Flash V2',
        'deepseek/deepseek-v4.1-flash-1214',
      ).familyId,
    ).toBe('deepseek-v4.1-flash-1214');
  });

  it('does not put Qwen4 Max or Qwen 3.5 35B in the Qwen 4 35B family', () => {
    expect(matchFamily('qwen/qwen4-max', 'Qwen4 Max')).toBeNull();
    expect(matchFamily('qwen/qwen3.5-35b-a3b', 'Qwen3.5 35B-A3B')).toBeNull();
  });
});

describe('base model variants', () => {
  it('distinguishes Sol from Terra', () => {
    expect(
      detectModelVariant('gpt-6.1', 'openai/gpt-6.1-sol', 'GPT-6.1 Sol').key,
    ).toBe('sol');
    expect(
      detectModelVariant('gpt-6.1', 'openai/gpt-6.1-terra', 'GPT-6.1 Terra')
        .key,
    ).toBe('terra');
  });

  it('distinguishes Astra from Sol in GPT-6.2', () => {
    expect(
      detectModelVariant('gpt-6.2', 'openai/gpt-6.2-astra', 'GPT-6.2 Astra')
        .key,
    ).toBe('astra');
    expect(
      detectModelVariant('gpt-6.2', 'openai/gpt-6.2-sol', 'GPT-6.2 Sol').key,
    ).toBe('sol');
  });

  it('distinguishes Qwen Max, Flash, 27B, Prime and 0902', () => {
    const key = (modelId: string, modelName: string) =>
      detectModelVariant('qwen-3.8', modelId, modelName).key;
    expect(key('qwen/qwen3.8-max', 'Qwen3.8 Max')).toBe('max');
    expect(key('qwen/qwen3.8-flash', 'Qwen3.8 Flash')).toBe('flash');
    expect(key('qwen/qwen3.8-omni-flash', 'Qwen3.8 Omni Flash')).toBe(
      'omni-flash',
    );
    expect(key('qwen/qwen3.8-27b', 'Qwen3.8 27B')).toBe('27b');
    expect(key('qwen/qwen3.8-max-prime', 'Qwen3.8 Max Prime')).toBe(
      'max-prime',
    );
    expect(key('qwen/qwen3.8-max-0902', 'Qwen3.8 Max 0902')).toBe('max-0902');
    expect(key('qwen/qwen3.8-2.4t-a95b', 'Qwen3.8 2.4T A95B')).toBe('2.4t');
  });

  it('distinguishes Inkling Small from Mini', () => {
    expect(
      detectModelVariant('inkling-2', 'inkling-2-small', 'Inkling 2 Small')
        .key,
    ).toBe('small');
    expect(
      detectModelVariant('inkling-2', 'inkling-2-mini', 'Inkling 2 Mini').key,
    ).toBe('mini');
  });

  it('falls back to a single standard variant for other families', () => {
    expect(
      detectModelVariant(
        'deepseek-v4.1-flash',
        'deepseek-v4.1-flash',
        'DeepSeek V4.1 Flash',
      ),
    ).toEqual({ key: 'standard', label: 'Standard' });
  });
});

describe('variant detection', () => {
  it('detects abliterated and uncensored builds', () => {
    expect(
      detectVariant('kimi-k3.1-pro-abliterated', 'Kimi K3.1 Pro Abliterated')
        .variant,
    ).toBe('abliterated');
    expect(
      detectVariant('glm-5.3-uncensored', 'GLM 5.3 Uncensored').variant,
    ).toBe('uncensored');
    expect(detectVariant('deepseek-v4.1-flash', 'DeepSeek V4.1 Flash').variant).toBe(
      'standard',
    );
  });

  it('treats heretic builds as abliterated', () => {
    expect(
      detectVariant('deepseek-v4.1-flash-heretic', 'DeepSeek Heretic').variant,
    ).toBe('abliterated');
  });
});

describe('alternate tiers', () => {
  it('marks spot, flex, TEE, ultrafast and US router offers', () => {
    expect(isAlternateOffer({ id: 'x-spot', name: 'Model Spot' })).toBe(true);
    expect(isAlternateOffer({ id: 'x:tee', name: 'Model (TEE)' })).toBe(true);
    expect(isAlternateOffer({ id: 'x-ultrafast', name: 'Model Ultrafast' })).toBe(
      true,
    );
    expect(
      isAlternateOffer({ id: 'accounts/fireworks/routers/x-fast', name: 'X' }),
    ).toBe(true);
    expect(isAlternateOffer({ id: 'x', name: 'X' })).toBe(false);
  });
});

describe('blended price', () => {
  it('uses a 3:1 input:output blend', () => {
    expect(blendedPrice({ input: 2, output: 10 })).toBe(4);
    expect(blendedPrice({ input: null, output: 10 })).toBeNull();
  });
});

describe('creator detection', () => {
  it('uses the curated creator for tracked families', () => {
    expect(detectCreator('gpt-6.1', 'GPT-6.1', 'openai/gpt-6.1-sol').name).toBe(
      'OpenAI',
    );
    expect(
      detectCreator('qwen-4-35b-a3b', 'Qwen 4 35B A3B', null).name,
    ).toBe('Alibaba');
    expect(
      detectCreator('inkling-2', 'Inkling 2', null).name,
    ).toBe('Thinking Machines');
  });

  it('reads the canonical id prefix for other families', () => {
    expect(
      detectCreator('canonical:moonshotai/kimi-k2', 'Kimi K2', 'moonshotai/kimi-k2')
        .name,
    ).toBe('Moonshot AI');
    expect(
      detectCreator('canonical:xai/grok-5', 'Grok 5', 'xai/grok-5').name,
    ).toBe('xAI');
  });

  it('falls back to recognizable model-name tokens', () => {
    expect(
      detectCreator('provider:lutheos:llama-4', 'Llama 4 70B', null, [
        'Llama 4 70B Abliterated',
      ]).id,
    ).toBe('meta');
    expect(
      detectCreator('provider:unlid:mistral-large', 'Mistral Large', null, [
        'Mistral Large Uncensored',
      ]).id,
    ).toBe('mistral');
  });

  it('labels unattributed models as other', () => {
    expect(
      detectCreator('provider:venice:mystery', 'Mystery Model', null, [
        'Mystery Model',
      ]).name,
    ).toBe('Other / unattributed');
  });
});
