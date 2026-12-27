import assert from "node:assert/strict";
import { test } from "node:test";
import { calendarFile, googleCalendarLink } from "./calendar.ts";
import { fromLocalInput } from "./dates.ts";

const party = {
  id: "0b8f7c52-8d0e-4a53-9f0e-0d5a3b1c2d4e",
  title: "Winterfuif",
  status: "published" as const,
  startsAt: fromLocalInput("2026-12-31T21:00")!,
  endsAt: fromLocalInput("2027-01-01T04:00")!,
  venue: "Zaal",
  address: "Kerkstraat 1",
  city: "Gent",
  updatedAt: new Date("2026-12-01T12:00:00.123Z"),
  organiser: "Georganiseerd door Chiro.",
  url: "https://example.com/fuiven/winterfuif",
};
/** The lines as a calendar reads them. */
const read = (file: string) => file.replaceAll("\r\n ", "").split("\r\n");
const names = (file: string) => read(file).map((line) => line.split(":")[0]);

test("a party past midnight is one event, in UTC", () => {
  const lines = read(calendarFile(party));
  assert.ok(lines.includes("DTSTART:20261231T200000Z"));
  assert.ok(lines.includes("DTEND:20270101T030000Z"));
  assert.ok(lines.includes("DTSTAMP:20261201T120000Z"));
  assert.ok(lines.includes("LOCATION:Zaal\\, Kerkstraat 1\\, Gent"));
});

test("the night the clock changes keeps its real length", () => {
  const night = (startsAt: string, endsAt: string) =>
    read(calendarFile({ ...party, startsAt: fromLocalInput(startsAt)!, endsAt: fromLocalInput(endsAt)! }));
  const winter = night("2026-10-24T22:00", "2026-10-25T05:00");
  assert.ok(winter.includes("DTSTART:20261024T200000Z"));
  assert.ok(winter.includes("DTEND:20261025T040000Z"));
  const summer = night("2027-03-27T22:00", "2027-03-28T05:00");
  assert.ok(summer.includes("DTSTART:20270327T210000Z"));
  assert.ok(summer.includes("DTEND:20270328T030000Z"));
});

test("a changed party keeps its UID and gets a higher SEQUENCE", () => {
  const field = (file: string, name: string) =>
    read(file)
      .find((line) => line.startsWith(`${name}:`))!
      .slice(name.length + 1);
  const before = calendarFile(party);
  const after = calendarFile({ ...party, status: "cancelled", updatedAt: new Date("2026-12-02T12:00:00Z") });
  assert.equal(field(before, "UID"), field(after, "UID"));
  assert.ok(Number(field(after, "SEQUENCE")) > Number(field(before, "SEQUENCE")));
  assert.equal(field(before, "STATUS"), "CONFIRMED");
  assert.equal(field(after, "STATUS"), "CANCELLED");
});

test("text never adds a line or a field", () => {
  for (const end of ["\r\n", "\n", "\r", "\u0085", "\u2028", "\u2029", "\v", "\f", "\0"]) {
    const text = `A${end}END:VEVENT${end}ATTACH:x`;
    const file = calendarFile({ ...party, title: text, venue: text, organiser: text });
    assert.deepEqual(names(file), names(calendarFile(party)));
    assert.doesNotMatch(file.replaceAll("\r\n", ""), /[\p{Cc}\u2028\u2029]/u);
  }
  assert.ok(read(calendarFile({ ...party, title: "a,b;c\\n\nd" })).includes("SUMMARY:a\\,b\\;c\\\\n\\nd"));
});

test("a line holds at most 75 bytes and never splits a character", () => {
  for (let i = 0; i < 80; i++) {
    const title = "x".repeat(i) + "🎉é👩‍👩‍👧".repeat(12);
    const file = calendarFile({ ...party, title });
    for (const line of file.split("\r\n")) {
      assert.ok(Buffer.byteLength(line) <= 75);
      assert.ok(line.isWellFormed());
    }
    assert.ok(read(file).includes(`SUMMARY:${title}`));
  }
});

test("the Google link carries the same party", () => {
  const link = new URL(googleCalendarLink({ ...party, title: "A & B\n#1 🎉" }));
  assert.equal(link.searchParams.get("text"), "A & B\n#1 🎉");
  assert.equal(link.searchParams.get("dates"), "20261231T200000Z/20270101T030000Z");
  assert.equal(link.searchParams.get("location"), "Zaal, Kerkstraat 1, Gent");
  assert.equal(link.searchParams.get("details"), `${party.organiser}\n${party.url}`);
});
