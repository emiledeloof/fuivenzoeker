import assert from "node:assert/strict";
import { test } from "node:test";
import { fromLocalInput, toLocalInput } from "./dates.ts";

test("form dates are Belgian time, in winter and in summer", () => {
  assert.equal(fromLocalInput("2026-12-27T21:00")?.toISOString(), "2026-12-27T20:00:00.000Z");
  assert.equal(fromLocalInput("2026-07-04T21:00")?.toISOString(), "2026-07-04T19:00:00.000Z");
  assert.equal(toLocalInput(new Date("2026-07-04T19:00:00Z")), "2026-07-04T21:00");
});

test("impossible dates are refused", () => {
  assert.equal(fromLocalInput("2026-03-29T02:30"), null); // skipped when summer time starts
  assert.equal(fromLocalInput("2026-02-31T21:00"), null);
  assert.equal(fromLocalInput("morgen"), null);
});
