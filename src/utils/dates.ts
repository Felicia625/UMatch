/** Firestore gives a Timestamp; older documents may hold a number (milliseconds) or nothing yet (pending write). */
export function toDate(value: unknown): Date | null {
  if (!value) return null;
  if (typeof value === 'object' && value !== null && 'toDate' in value && typeof (value as { toDate: unknown }).toDate === 'function') {
    return (value as { toDate: () => Date }).toDate();
  }
  if (typeof value === 'number') return new Date(value);
  return null;
}

export function formatTime(date: Date | null): string {
  return date ? date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '';
}

const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();

/** The calendar day of a message, as a number, so two messages on the same day share it. A message that has not reached the
 *  server yet has no timestamp; it was just sent, so it counts as today. */
export function dayKey(date: Date | null, now: Date = new Date()): number {
  return startOfDay(date ?? now);
}

/** Day heading for the chat, like WhatsApp: Today, Yesterday, the weekday for the last week, otherwise the full date. */
export function formatDayLabel(date: Date | null, now: Date = new Date()): string {
  const d = date ?? now;
  const diff = Math.round((startOfDay(now) - startOfDay(d)) / 86400000);
  if (diff <= 0) return 'Today';
  if (diff === 1) return 'Yesterday';
  if (diff < 7) return d.toLocaleDateString('en-US', { weekday: 'long' });
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
}

/** Time for today, otherwise day/month. Used in the match list. */
export function formatListTime(date: Date | null): string {
  if (!date) return '';
  const now = new Date();
  if (date.toDateString() === now.toDateString()) return formatTime(date);
  return `${date.getDate()}/${date.getMonth() + 1}`;
}
