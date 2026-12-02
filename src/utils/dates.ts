/** Firestore gives a Timestamp; older documents may hold a number (milliseconds) or nothing yet (pending write). */
export function toDate(value: unknown): Date | null {
  if (!value) return null;
  if (typeof value === 'object' && value !== null && 'toDate' in value && typeof (value as { toDate: unknown }).toDate === 'function') {
    return (value as { toDate: () => Date }).toDate();
  }
  if (typeof value === 'number') return new Date(value);
  return null;
}

/** 24-hour clock, e.g. 07:05 and 19:43. Written out by hand so it looks the same on every phone and browser, whatever its language. */
export function formatTime(date: Date | null): string {
  if (!date) return '';
  const two = (n: number) => String(n).padStart(2, '0');
  return `${two(date.getHours())}:${two(date.getMinutes())}`;
}

const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();

/** The calendar day of a message, as a number, so two messages on the same day share it. A message that has not reached the
 *  server yet has no timestamp; it was just sent, so it counts as today. */
export function dayKey(date: Date | null, now: Date = new Date()): number {
  return startOfDay(date ?? now);
}

/** Day heading for the chat, like WhatsApp: Today, Yesterday, otherwise the date (e.g. "26 November 2026"). */
export function formatDayLabel(date: Date | null, now: Date = new Date()): string {
  const d = date ?? now;
  const diff = Math.round((startOfDay(now) - startOfDay(d)) / 86400000);
  if (diff <= 0) return 'Today';
  if (diff === 1) return 'Yesterday';
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
}

/** Time for today, otherwise the same day heading as in the chat (Yesterday, or the full date). Used in the match list. */
export function formatListTime(date: Date | null, now: Date = new Date()): string {
  if (!date) return '';
  const label = formatDayLabel(date, now);
  return label === 'Today' ? formatTime(date) : label;
}
