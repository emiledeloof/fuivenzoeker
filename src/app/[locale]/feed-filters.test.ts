import assert from "node:assert/strict";
import { test } from "node:test";
import { containing, parseFilters } from "./feed-filters.ts";

const saturday = new Date("2027-01-02T12:00:00Z");
const range = (params: Record<string, string>, now: Date) => {
  const { from, until } = parseFilters(params, now);
  return [from?.toISOString(), until?.toISOString()];
};

test("the weekend runs from Friday to Sunday night, also on those days", () => {
  const weekend = ["2026-12-31T23:00:00.000Z", "2027-01-03T23:00:00.000Z"];
  assert.deepEqual(range({ wanneer: "weekend" }, saturday), weekend);
  assert.deepEqual(range({ wanneer: "weekend" }, new Date("2027-01-03T22:59:00Z")), weekend); // Sunday 23:59
  assert.deepEqual(range({ wanneer: "weekend" }, new Date("2026-12-27T23:00:00Z")), weekend); // Monday 00:00
});

test("the month ends at Belgian midnight, also in December and in summer", () => {
  assert.deepEqual(range({ wanneer: "maand" }, new Date("2026-12-27T12:00:00Z")), [
    undefined,
    "2026-12-31T23:00:00.000Z",
  ]);
  assert.deepEqual(range({ wanneer: "maand" }, new Date("2027-06-05T12:00:00Z")), [
    undefined,
    "2027-06-30T22:00:00.000Z",
  ]);
});

test("a chosen date wins from a period", () => {
  const filters = parseFilters({ vanaf: "2027-02-05", wanneer: "weekend" }, saturday);
  assert.equal(filters.when, "");
  assert.equal(filters.from?.toISOString(), "2027-02-04T23:00:00.000Z");
});

test("invalid parameters are ignored", () => {
  const filters = parseFilters({ q: ["a", "b"], vanaf: "2027-02-31", wanneer: "ooit", pagina: "-1" }, saturday);
  assert.deepEqual(filters, { q: "", page: 1, when: "", date: "", from: null, until: null });
  assert.equal(parseFilters({ q: ` ksa\0${"x".repeat(200)}` }, saturday).q.length, 80);
});

test("LIKE wildcards are searched literally", () => {
  assert.equal(containing("100%_\\"), "%100\\%\\_\\\\%");
});
