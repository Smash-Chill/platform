/**
 * Dates as people read them: "Tue 22 Dec 2026" rather than "2026-12-22".
 *
 * A tournament's `date` is a plain calendar day (YYYY-MM-DD) with no time zone. Parsing it
 * with `new Date("2026-12-22")` reads it as midnight UTC, which in some zones is the day
 * before, so it is built from its parts as a local date instead. Anything that does not
 * look like a date is shown as it is rather than as "Invalid Date".
 */
export function formatEventDate(day: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day);
  if (match === null) return day;
  const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  return date.toLocaleDateString(undefined, {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

/** A moment, such as a registration deadline: "Thu 17 Dec, 3:56 pm". */
export function formatMoment(millis: number): string {
  return new Date(millis).toLocaleString(undefined, {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
  });
}
