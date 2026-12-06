import {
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
