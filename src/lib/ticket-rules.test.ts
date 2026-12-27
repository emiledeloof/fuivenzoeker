import assert from "node:assert/strict";
import { test } from "node:test";
import { parseCount, saleState, toCsv } from "./ticket-rules.ts";

const now = new Date("2026-12-27T20:00:00Z");
const before = new Date("2026-12-27T19:00:00Z");
const later = new Date("2026-12-27T21:00:00Z");

test("a type is open only inside its window and while places are left", () => {
  const type = { salesStartAt: null, salesEndAt: null, capacity: 2 };
  assert.equal(saleState(type, 1, now), "open");
  assert.equal(saleState(type, 2, now), "sold_out");
  assert.equal(saleState({ ...type, salesStartAt: later }, 0, now), "not_started");
  assert.equal(saleState({ ...type, salesStartAt: now }, 0, now), "open");
  assert.equal(saleState({ ...type, salesStartAt: before, salesEndAt: now }, 0, now), "ended");
});

test("counts are whole numbers within bounds", () => {
  assert.equal(parseCount("4", 10), 4);
  for (const bad of ["0", "11", "-1", "1.5", "1e1", "", " 4", null]) assert.equal(parseCount(bad, 10), null);
});

test("csv cells cannot break out or run as a formula", () => {
  assert.equal(toCsv([["Zoë", 'a"b;c']]), '\uFEFF"Zoë";"a""b;c"\r\n');
  for (const bad of ["=1+1", "+1", "-1", "@SUM(A1)", " =1", "\t=1"]) {
    assert.equal(toCsv([[bad]]), `\uFEFF"'${bad}"\r\n`);
  }
});
