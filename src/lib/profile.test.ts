import assert from "node:assert/strict";
import { test } from "node:test";
import { parseName, visibleProfile } from "./profile.ts";

const profile = { id: "1", name: "Lotte", username: "lotte", image: "x.webp", isPublic: false };

test("a private profile gives strangers only the username", () => {
  const hidden = { username: "lotte", name: null, image: null, isPrivate: true };
  assert.deepEqual(visibleProfile(profile, undefined), hidden);
  assert.deepEqual(visibleProfile(profile, "2"), hidden);
});

test("the owner, friends, and everyone for a public profile, see all of it", () => {
  const shown = { username: "lotte", name: "Lotte", image: "x.webp", isPrivate: false };
  assert.deepEqual(visibleProfile(profile, "1"), shown);
  assert.deepEqual(visibleProfile(profile, "2", true), shown);
  assert.deepEqual(visibleProfile({ ...profile, isPublic: true }, undefined), shown);
});

test("names are trimmed and bounded", () => {
  assert.equal(parseName("  Lotte "), "Lotte");
  assert.equal(parseName("   "), null);
  assert.equal(parseName("a".repeat(81)), null);
  assert.equal(parseName(null), null);
});
