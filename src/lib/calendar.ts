import type { event } from "../db/schema.ts";

type Party = Pick<
  typeof event.$inferSelect,
  "id" | "title" | "status" | "startsAt" | "endsAt" | "venue" | "address" | "city" | "updatedAt"
> & {
  /** Who organises it, in the language of the visitor. */
  organiser: string;
  /** The public address of the party. */
  url: string;
};

/** An iCalendar file (RFC 5545) with one party. */
export function calendarFile(party: Party) {
  const changed = utc(party.updatedAt);
  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Fuivenzoeker//Fuivenzoeker//NL",
    "BEGIN:VEVENT",
    `UID:${party.id}`,
    // With the same UID, a calendar replaces its copy by the one with the higher number.
    `SEQUENCE:${Math.floor(party.updatedAt.getTime() / 1000)}`,
    `DTSTAMP:${changed}`,
    `LAST-MODIFIED:${changed}`,
    `DTSTART:${utc(party.startsAt)}`,
    `DTEND:${utc(party.endsAt)}`,
    `STATUS:${party.status === "cancelled" ? "CANCELLED" : "CONFIRMED"}`,
    `SUMMARY:${escape(party.title)}`,
    `LOCATION:${escape(place(party))}`,
    `DESCRIPTION:${escape(details(party))}`,
    `URL:${party.url}`,
    "END:VEVENT",
    "END:VCALENDAR",
  ]
    .map((line) => fold(line) + "\r\n")
    .join("");
}

/** Opens Google Calendar with the party filled in. */
export const googleCalendarLink = (party: Party) =>
  `https://calendar.google.com/calendar/render?${new URLSearchParams({
    action: "TEMPLATE",
    text: party.title,
    dates: `${utc(party.startsAt)}/${utc(party.endsAt)}`,
    location: place(party),
    details: details(party),
  })}`;

const place = ({ venue, address, city }: Party) => `${venue}, ${address}, ${city}`;
const details = ({ organiser, url }: Party) => `${organiser}\n${url}`;

/** 20261227T200000Z */
const utc = (date: Date) => date.toISOString().replace(/[-:]|\.\d+/g, "");

/** Without this, a line break in a title would start a field of its own. */
const escape = (text: string) =>
  text
    .replace(/[\\;,]/g, "\\$&")
    .replace(/\r\n|[\r\n\u0085\u2028\u2029]/g, "\\n")
    .replace(/(?!\t)\p{Cc}/gu, "");

/** A line holds at most 75 bytes and goes on after a line break and a space, never in the middle of a character. */
function fold(line: string) {
  let folded = "";
  let length = 0;
  for (const character of line) {
    const size = Buffer.byteLength(character);
    if (length + size > 75) {
      folded += "\r\n ";
      length = 1;
    }
    folded += character;
    length += size;
  }
  return folded;
}
