import assert from "node:assert/strict";
import { test } from "node:test";
import { localePath, preferredLocale } from "./locales.ts";

test("a path moves between languages and keeps its query", () => {
  assert.equal(localePath("en", "/fuiven/x?a=1#b"), "/en/fuiven/x?a=1#b");
  assert.equal(localePath("nl", "/en/fuiven/x?a=1"), "/fuiven/x?a=1");
  assert.equal(localePath("en", "/en/fuiven/x"), "/en/fuiven/x");
  assert.equal(localePath("en", "/"), "/en");
  assert.equal(localePath("en", "/?q=ksa"), "/en?q=ksa");
  assert.equal(localePath("nl", "/en?q=ksa"), "/?q=ksa");
  assert.equal(localePath("en", "/enquete"), "/en/enquete");
});

test("a path never leads to another site", () => {
  for (const path of ["/nl//evil.example", "/en//evil.example", "//evil.example", "/nl/\\evil.example"]) {
    assert.equal(localePath("nl", path), "/evil.example");
  }
});

test("the browser language decides by preference, with Dutch as fallback", () => {
  assert.equal(preferredLocale("nl-BE,nl;q=0.9,en;q=0.8"), "nl");
  assert.equal(preferredLocale("en-GB,en;q=0.9,nl;q=0.8"), "en");
  assert.equal(preferredLocale("en;q=0.5, nl;q=0.7"), "nl");
  assert.equal(preferredLocale("fr-BE,fr;q=0.9,en;q=0.8"), "en");
  assert.equal(preferredLocale("en;q=0"), "nl");
  for (const none of [null, "", "*", "de", ";;,q="]) assert.equal(preferredLocale(none), "nl");
});
