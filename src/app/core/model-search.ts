/**
 * Match a model search query against a family's name, short name, id and
 * creator. Matching is punctuation- and case-insensitive and every whitespace
 * token must appear, so "DeepSeek V4.1 Flash", "deepseek v4.1" and "Alibaba"
 * all work while "Alibaba Qwen" matches a Qwen family.
 */
export function normalizeSearchValue(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]/g, '');
}

export function matchesModelSearch(
  query: string,
  values: Array<string | null | undefined>,
): boolean {
  const tokens = query
    .trim()
    .toLowerCase()
    .split(/[\s,]+/)
    .map((token) => normalizeSearchValue(token))
    .filter(Boolean);
  if (!tokens.length) return true;

  const haystack = values
    .filter((value): value is string => Boolean(value))
    .map((value) => normalizeSearchValue(value))
    .join(' ');
  if (!haystack) return false;

  return tokens.every((token) => haystack.includes(token));
}
