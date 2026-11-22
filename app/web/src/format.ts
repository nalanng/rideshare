const dateTime = new Intl.DateTimeFormat(undefined, {
  weekday: 'short',
  day: 'numeric',
  month: 'short',
  hour: '2-digit',
  minute: '2-digit',
});

export const formatDeparture = (iso: string) => dateTime.format(new Date(iso));

export const formatPrice = (price: number | null) => (price == null ? 'Free' : `${price.toFixed(2)} per seat`);

export const isPast = (iso: string) => new Date(iso).getTime() <= Date.now();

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
