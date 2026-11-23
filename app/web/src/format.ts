// The UI is in English, so dates use en-GB (24-hour clock, "Tue 25 Nov") in the browser's time zone.
const time = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
const day = new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });

export const formatTime = (iso: string) => time.format(new Date(iso));

export const formatDay = (iso: string) => day.format(new Date(iso)).replace(',', '');

export const formatDeparture = (iso: string) => `${formatDay(iso)}, ${formatTime(iso)}`;

/** Amount without the "per seat" label, e.g. "₺25" or "₺12.50"; "Free" when there is no price. */
export function formatPrice(price: number | null): string {
  if (price == null || price === 0) return 'Free';
  return `₺${Number.isInteger(price) ? price : price.toFixed(2)}`;
}

export const isPast = (iso: string) => new Date(iso).getTime() <= Date.now();

export const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? '' : 's'}`;

/** Up to two initials for an avatar: "Elif Yılmaz" → "EY". */
export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const letters = parts.length > 1 ? [parts[0], parts[parts.length - 1]] : parts;
  return letters.map((p) => p[0]!.toLocaleUpperCase()).join('') || '?';
}

/** Value for <input type="datetime-local"> in the browser's time zone. */
export function toLocalInputValue(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/** Start and end (exclusive) of a calendar day in the browser's time zone, as ISO strings. */
export function dayRange(day: string): { after: string; before: string } {
  const start = new Date(`${day}T00:00`);
  const end = new Date(start);
  end.setDate(end.getDate() + 1);
  return { after: start.toISOString(), before: end.toISOString() };
}
