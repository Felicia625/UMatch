import { dayKey, formatDayLabel, formatListTime, formatTime } from '../../src/utils/dates';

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

  it('uses the date, not the weekday, from two days ago', () => {
    expect(formatDayLabel(new Date(2026, 10, 30, 9, 0), NOW)).toBe('30 November 2026');
    expect(formatDayLabel(new Date(2026, 10, 26, 9, 0), NOW)).toBe('26 November 2026');
  });

  it('uses the full date for older days and other years', () => {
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

describe('formatListTime', () => {
  it('shows the time for today', () => {
    expect(formatListTime(new Date(2026, 11, 2, 19, 43), NOW)).toBe('19:43');
  });

  it('shows Yesterday, then the full date, for older chats', () => {
    expect(formatListTime(new Date(2026, 11, 1, 23, 0), NOW)).toBe('Yesterday');
    expect(formatListTime(new Date(2026, 10, 26, 9, 0), NOW)).toBe('26 November 2026');
  });

  it('shows nothing when there is no timestamp yet', () => {
    expect(formatListTime(null, NOW)).toBe('');
  });
});

describe('formatTime', () => {
  it('uses the 24-hour clock with two digits', () => {
    expect(formatTime(new Date(2026, 11, 2, 19, 43))).toBe('19:43');
    expect(formatTime(new Date(2026, 11, 2, 7, 5))).toBe('07:05');
    expect(formatTime(new Date(2026, 11, 2, 0, 0))).toBe('00:00');
    expect(formatTime(new Date(2026, 11, 2, 12, 0))).toBe('12:00');
    expect(formatTime(new Date(2026, 11, 2, 23, 59))).toBe('23:59');
  });

  it('shows nothing when there is no timestamp yet', () => {
    expect(formatTime(null)).toBe('');
  });
});
