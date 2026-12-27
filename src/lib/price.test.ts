import assert from "node:assert/strict";
import { test } from "node:test";
import { formatPrice, parsePrice, toPriceInput } from "./price.ts";

test("a price is read as whole cents, with a comma or a point", () => {
  for (const [text, cents] of [
    ["5", 500],
    ["5,50", 550],
    ["5.50", 550],
    ["5,5", 550],
    ["0", 0],
    ["1.15", 115], // 114.99999999999999 as a float
    ["100", 10000],
  ] as const) {
    assert.equal(parsePrice(text), cents, text);
  }
});

test("anything else is refused", () => {
  for (const text of ["", "-1", "100,01", "999", "1000", "5,555", "1.000,00", "5 euro", "1e2", ",50", "٥"]) {
    assert.equal(parsePrice(text), null, text);
  }
});

test("a price is written the way the language does, and the field reads it back", () => {
  assert.equal(formatPrice(550, "nl").replace(/\s/g, " "), "€ 5,50");
  assert.equal(formatPrice(500, "nl").replace(/\s/g, " "), "€ 5");
  assert.equal(formatPrice(550, "en"), "€5.50");
  assert.equal(toPriceInput(550, "nl"), "5,50");
  for (const cents of [0, 5, 500, 550, 10000]) {
    for (const locale of ["nl", "en"] as const) assert.equal(parsePrice(toPriceInput(cents, locale)), cents);
  }
});
