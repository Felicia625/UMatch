import { dayKey, formatDayLabel } from '../../src/utils/dates';

// Wednesday 2 December 2026, midday.
const NOW = new Date(2026, 11, 2, 12, 0);

describe('formatDayLabel', () => {
  it('says Today for any time today', () => {
    expect(formatDayLabel(new Date(2026, 11, 2, 0, 5), NOW)).toBe('Today');
    expect(formatDayLabel(new Date(2026, 11, 2, 23, 59), NOW)).toBe('Today');
  });

  it('says Yesterday across midnight', () => {
    expect(formatDayLabel(new Date(2026, 11, 1, 23, 59), NOW)).toBe('Yesterday');
  });

  it('uses the weekday for the last week', () => {
    expect(formatDayLabel(new Date(2026, 10, 30, 9, 0), NOW)).toBe('Monday');
    expect(formatDayLabel(new Date(2026, 11, 2 - 6, 9, 0), NOW)).toBe('Thursday');
  });

  it('uses the full date from a week ago', () => {
    expect(formatDayLabel(new Date(2026, 10, 25, 9, 0), NOW)).toBe('25 November 2026');
    expect(formatDayLabel(new Date(2025, 0, 5, 9, 0), NOW)).toBe('5 January 2025');
  });

  it('treats a message without a timestamp (still sending) as today', () => {
    expect(formatDayLabel(null, NOW)).toBe('Today');
  });

  it('never shows a future day as anything but Today', () => {
    expect(formatDayLabel(new Date(2026, 11, 3, 1, 0), NOW)).toBe('Today');
  });
});

describe('dayKey', () => {
  it('is equal for two times on the same day and different on another day', () => {
    expect(dayKey(new Date(2026, 11, 2, 0, 1), NOW)).toBe(dayKey(new Date(2026, 11, 2, 23, 59), NOW));
    expect(dayKey(new Date(2026, 11, 1, 23, 59), NOW)).not.toBe(dayKey(new Date(2026, 11, 2, 0, 1), NOW));
  });

  it('puts a message without a timestamp on today', () => {
    expect(dayKey(null, NOW)).toBe(dayKey(new Date(2026, 11, 2, 8, 0), NOW));
  });
});
