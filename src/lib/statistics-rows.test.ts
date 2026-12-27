import assert from "node:assert/strict";
import { test } from "node:test";
import { fromLocalInput, toLocalInput } from "./dates.ts";
import { arrivalRows, daysBetween, ticketRows } from "./statistics-rows.ts";

const local = (value: string) => fromLocalInput(value)!;
const days = (rows: { at: Date; count: number }[]) =>
  rows.map(({ at, count }) => [toLocalInput(at).slice(5, 10), count]);

test("a row for every day, also across the change of the hour", () => {
  const { perWeek, rows } = ticketRows([
    { day: "2026-03-28", count: 2 },
    { day: "2026-03-31", count: 1 },
  ]);
  assert.equal(perWeek, false);
  assert.deepEqual(days(rows), [
    ["03-28", 2],
    ["03-29", 0],
    ["03-30", 0],
    ["03-31", 1],
  ]);
  assert.deepEqual(ticketRows([]).rows, []);
});

test("more than a month becomes weeks from Monday, with the same total", () => {
  const { perWeek, rows } = ticketRows([
    { day: "2026-10-04", count: 1 }, // a Sunday
    { day: "2026-10-05", count: 2 },
    { day: "2026-11-08", count: 3 },
  ]);
  assert.equal(perWeek, true);
  assert.deepEqual(days(rows), [
    ["09-28", 1],
    ["10-05", 2],
    ["10-12", 0],
    ["10-19", 0],
    ["10-26", 0],
    ["11-02", 3],
  ]);
});

test("a passed-on ticket of a deleted account comes off an earlier day", () => {
  const { rows } = ticketRows([
    { day: "2026-10-04", count: 3 },
    { day: "2026-10-05", count: 1 },
    { day: "2026-10-06", count: -2 },
  ]);
  assert.deepEqual(days(rows), [["10-04", 2]]);
});

const arrivals = (startsAt: string, endsAt: string, scans: (string | number)[]) =>
  arrivalRows(
    scans.map((at) => ({ at: typeof at === "number" ? at : local(at).getTime(), count: 1 })),
    { startsAt: local(startsAt), endsAt: local(endsAt) },
  );

test("arrivals per quarter, without the scans of someone trying it out", () => {
  const result = arrivals("2026-12-27T21:00", "2026-12-28T03:00", [
    "2026-12-20T15:00",
    "2026-12-27T20:45",
    "2026-12-27T21:15",
  ]);
  assert.deepEqual(
    result.rows.map(({ at, count }) => [toLocalInput(at).slice(11), count]),
    [
      ["20:45", 1],
      ["21:00", 0],
      ["21:15", 1],
    ],
  );
  assert.deepEqual([result.elsewhere, result.perHour, result.needsZone, result.manyDays], [1, false, false, false]);
  assert.deepEqual(arrivals("2026-12-27T21:00", "2026-12-28T03:00", []).rows, []);
});

test("the hour that comes twice stays two hours, and the skipped one is no gap", () => {
  const twice = arrivals("2026-10-24T21:00", "2026-10-25T04:00", [
    Date.parse("2026-10-25T00:30Z"), // 02:30 in summer time
    Date.parse("2026-10-25T01:30Z"), // 02:30 in winter time
  ]);
  assert.equal(twice.rows.length, 5);
  assert.equal(twice.needsZone, true);
  const skipped = arrivals("2026-03-28T21:00", "2026-03-29T04:00", ["2026-03-29T01:45", "2026-03-29T03:00"]);
  assert.equal(skipped.rows.length, 2);
  assert.equal(skipped.needsZone, false);
});

test("a long party gets hours with their day", () => {
  const result = arrivals("2026-07-03T12:00", "2026-07-05T23:00", ["2026-07-03T12:15", "2026-07-04T20:45"]);
  assert.deepEqual([result.perHour, result.manyDays, result.rows.length], [true, true, 33]);
});

test("days are those of the calendar in Belgium", () => {
  assert.equal(daysBetween(local("2026-10-24T23:30"), local("2026-10-26T00:15")), 2);
  assert.equal(daysBetween(local("2026-10-24T01:00"), local("2026-10-24T21:00")), 0);
});
