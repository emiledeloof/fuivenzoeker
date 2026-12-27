const ZONE = "Europe/Brussels"; // the server itself runs in UTC

const format = (options: Intl.DateTimeFormatOptions) => {
  const formatter = new Intl.DateTimeFormat("nl-BE", { ...options, timeZone: ZONE });
  return (date: Date) => formatter.format(date);
};

export const formatDate = format({ weekday: "long", day: "numeric", month: "long", year: "numeric" });
export const formatShortDate = format({ weekday: "short", day: "numeric", month: "short" });
export const formatTime = format({ hour: "2-digit", minute: "2-digit" });

/** The value for an <input type="datetime-local">, in Belgian time. */
export function toLocalInput(date: Date) {
  // The Swedish locale writes dates as 2026-12-27 21:00.
  return new Intl.DateTimeFormat("sv-SE", { dateStyle: "short", timeStyle: "short", timeZone: ZONE })
    .format(date)
    .replace(" ", "T");
}

/** Reads an <input type="datetime-local"> value as Belgian time; null when it is not a valid date. */
export function fromLocalInput(value: unknown) {
  if (typeof value !== "string" || !/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(value)) return null;
  const asUtc = new Date(`${value}Z`);
  if (Number.isNaN(asUtc.getTime())) return null;
  // Belgium is one or two hours ahead of UTC: take the offset that reads back as the same local time.
  for (const hours of [2, 1]) {
    const date = new Date(asUtc.getTime() - hours * 3_600_000);
    if (toLocalInput(date) === value) return date;
  }
  return null;
}
