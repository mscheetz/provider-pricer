import { matchesModelSearch } from './model-search';

describe('model search', () => {
  it('matches a partial model name regardless of punctuation or case', () => {
    const family = ['DeepSeek V4.1 Flash 1214', 'V4.1 Flash 1214', 'DeepSeek'];
    expect(matchesModelSearch('DeepSeek V4.1 Flash', family)).toBe(true);
    expect(matchesModelSearch('DeepSeek V', family)).toBe(true);
    expect(matchesModelSearch('deepseek v4.1', family)).toBe(true);
    expect(matchesModelSearch('flash 1214', family)).toBe(true);
    expect(matchesModelSearch('DeepSeek-V4.1-Flash', family)).toBe(true);
  });

  it('matches by model creator name or id', () => {
    const family = ['Qwen 4 35B A3B', 'Qwen4 35B', 'alibaba', 'Alibaba'];
    expect(matchesModelSearch('Alibaba', family)).toBe(true);
    expect(matchesModelSearch('alibaba qwen', family)).toBe(true);
    expect(matchesModelSearch('OpenAI', family)).toBe(false);
  });

  it('matches every whitespace token across name and creator', () => {
    expect(
      matchesModelSearch('alibaba qwen', ['Qwen 3.8', 'Qwen 3.8', 'Alibaba']),
    ).toBe(true);
    expect(
      matchesModelSearch('qwen gemini', ['Qwen 3.8', 'Qwen 3.8', 'Alibaba']),
    ).toBe(false);
  });

  it('shows everything for an empty query', () => {
    expect(matchesModelSearch('', ['GPT-6.2'])).toBe(true);
  });
});
