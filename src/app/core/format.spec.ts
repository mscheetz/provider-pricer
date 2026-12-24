import {
  formatContext,
  formatDateTime,
  formatTime,
  localIsoString,
  localTimeZone,
} from './format';

describe('local snapshot timestamps', () => {
  const instant = new Date('2026-12-06T21:39:34.211Z');

  it('formats local ISO with a numeric UTC offset', () => {
    const local = localIsoString(instant);
    expect(local).toMatch(
      /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}[+-]\d{2}:\d{2}$/,
    );
    expect(new Date(local).getTime()).toBe(instant.getTime());
  });

  it('formats the snapshot instant with a date and time', () => {
    const value = formatDateTime(instant.toISOString());
    expect(value).toContain('2026');
    expect(value).toMatch(/\d{1,2}:\d{2}/);
  });

  it('formats a short local time for the mobile header', () => {
    const value = formatTime(instant.toISOString());
    expect(value).toMatch(/^\d{1,2}:\d{2}\s?(AM|PM)$/i);
  });

  it('resolves a timezone label', () => {
    expect(localTimeZone().length).toBeGreaterThan(0);
  });
});

describe('context formatting', () => {
  it('trims trailing .0 on million contexts', () => {
    expect(formatContext(1_000_000)).toBe('1M');
    expect(formatContext(1_048_576)).toBe('1M');
    expect(formatContext(1_500_000)).toBe('1.5M');
    expect(formatContext(2_097_152)).toBe('2.1M');
    expect(formatContext(262_144)).toBe('262K');
    expect(formatContext(null)).toBe('—');
  });
});
