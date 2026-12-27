import type { Locale } from "../i18n/locales.ts";
import { formatDateTime } from "./dates.ts";

type Details = {
  startsAt: Date;
  endsAt: Date;
  venue: string;
  address: string;
  city: string;
  minimumAge: number | null;
};
/** The details as text, dates in ISO format: this is stored as JSON. */
export type StoredDetails = Record<Exclude<keyof Details, "minimumAge">, string> & {
  minimumAge?: string; // empty: everyone is welcome, absent: stored before this was announced
};
export type EventChange = { field: keyof Details; from: string; to: string };

const DELAY = 5 * 60_000;

export const storeDetails = ({ startsAt, endsAt, venue, address, city, minimumAge }: Details): StoredDetails => ({
  startsAt: startsAt.toISOString(),
  endsAt: endsAt.toISOString(),
  venue,
  address,
  city,
  minimumAge: String(minimumAge ?? ""),
});

/** What visitors have to know after an edit. Other fields, such as the title, are left out on purpose. */
export function findChanges(known: StoredDetails, now: Details): EventChange[] {
  const current = storeDetails(now);
  return (["startsAt", "endsAt", "venue", "address", "city", "minimumAge"] as const)
    .map((field) => ({ field, from: known[field] ?? current[field]!, to: current[field]! }))
    .filter(({ from, to }) => from !== to);
}

type Before = Details & { status: string; knownDetails: StoredDetails | null; announceAt: Date | null };

/**
 * The columns that make announceNextChange tell visitors about an edit, five minutes after the first change.
 * Later edits in those minutes keep that moment and what visitors knew before, so they get one message with the
 * last state, or none when everything is back to what it was.
 */
export function pendingNews(before: Before, after: Details, now = new Date()) {
  const matters = before.status === "published" && (before.announceAt || before.endsAt > now || after.endsAt > now);
  const known = before.knownDetails ?? storeDetails(before);
  if (!matters || findChanges(known, after).length === 0) return { knownDetails: null, announceAt: null };
  return { knownDetails: known, announceAt: before.announceAt ?? new Date(now.getTime() + DELAY) };
}

/** The old and new value as people read them, for the "eventChange" messages. */
export function changeValues({ field, from, to }: EventChange, locale: Locale) {
  const isDate = field === "startsAt" || field === "endsAt";
  // "none" is the choice in the messages for a party without a minimum age.
  const text = (value: string) => (isDate ? formatDateTime(new Date(value), locale) : value || "none");
  return { from: text(from), to: text(to) };
}
