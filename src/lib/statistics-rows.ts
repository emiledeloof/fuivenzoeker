import { toLocalInput } from "./dates.ts";

const QUARTER = 15 * 60_000;
const HOUR = 4 * QUARTER;
const DAY = 24 * HOUR;
/** Scans this long before the start or after the end are not arrivals: someone was trying it out. */
export const MARGIN_HOURS = 3;

type Row = { at: Date; count: number };

/** One row per step from the first count to the last, also where nothing happened. */
function fill(counts: Map<number, number>, step: number): Row[] {
  if (counts.size === 0) return [];
  const first = Math.min(...counts.keys());
  const length = (Math.max(...counts.keys()) - first) / step + 1;
  return Array.from({ length }, (_, index) => {
    const at = first + index * step;
    return { at: new Date(at), count: counts.get(at) ?? 0 };
  });
}

function group(rows: { at: number; count: number }[], start: (at: number) => number) {
  const counts = new Map<number, number>();
  for (const { at, count } of rows) counts.set(start(at), (counts.get(start(at)) ?? 0) + count);
  return counts;
}

/**
 * Tickets per Belgian day, or per week from Monday when that is more than a month of days.
 * `days` is in order. `at` is noon UTC, which is the same day in Belgium.
 */
export function ticketRows(days: { day: string; count: number }[]) {
  // A ticket whose new holder deleted their account leaves -1 on the day it was passed on: it comes off an earlier day.
  let missing = 0;
  const rows = days
    .toReversed()
    .map(({ day, count }) => {
      const left = count + missing;
      missing = Math.min(left, 0);
      return { at: Date.parse(`${day}T12:00Z`), count: Math.max(left, 0) };
    })
    .filter(({ count }) => count > 0)
    .reverse();
  const perWeek = rows.length > 0 && rows[rows.length - 1].at - rows[0].at > 30 * DAY;
  const monday = (at: number) => at - ((new Date(at).getUTCDay() + 6) % 7) * DAY;
  return { perWeek, rows: fill(group(rows, perWeek ? monday : (at) => at), perWeek ? 7 * DAY : DAY) };
}

/**
 * Scans per quarter of an hour, or per hour when they are more than twelve hours apart.
 * `elsewhere` were scanned too long before or after the party.
 * shortcut: a party of a week gets a row for each hour, group per day when those exist.
 */
export function arrivalRows(quarters: { at: number; count: number }[], party: { startsAt: Date; endsAt: Date }) {
  const from = party.startsAt.getTime() - MARGIN_HOURS * HOUR;
  const until = party.endsAt.getTime() + MARGIN_HOURS * HOUR;
  const during = quarters.filter(({ at }) => at + QUARTER > from && at < until);
  const sum = (rows: { count: number }[]) => rows.reduce((total, { count }) => total + count, 0);
  const times = during.map(({ at }) => at);
  const perHour = Math.max(...times) - Math.min(...times) >= 12 * HOUR;
  const step = perHour ? HOUR : QUARTER;
  const rows = fill(
    group(during, (at) => at - (at % step)),
    step,
  );
  const local = rows.map(({ at }) => toLocalInput(at));
  return {
    perHour,
    rows,
    elsewhere: sum(quarters) - sum(during),
    manyDays: rows.length * step > DAY,
    // The night summer time ends, the hour from two to three comes twice.
    needsZone: new Set(local).size < local.length,
  };
}

/** Belgian calendar days from one moment to another. */
export const daysBetween = (from: Date, to: Date) =>
  (Date.parse(toLocalInput(to).slice(0, 10)) - Date.parse(toLocalInput(from).slice(0, 10))) / DAY;
