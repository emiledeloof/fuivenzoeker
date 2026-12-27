import assert from "node:assert/strict";
import { test } from "node:test";
import { parseName, visibleProfile } from "./profile.ts";

const profile = { id: "1", name: "Lotte", username: "lotte", image: "x.webp", isPublic: false, bannedAt: null };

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

test("a blocked account gives friends only the username too, even when it is public", () => {
  const blocked = visibleProfile({ ...profile, isPublic: true, bannedAt: new Date() }, "2", true);
  assert.deepEqual(blocked, { username: "lotte", name: null, image: null, isPrivate: true });
});

test("names are trimmed and bounded", () => {
  assert.equal(parseName("  Lotte "), "Lotte");
  assert.equal(parseName("   "), null);
  assert.equal(parseName("a".repeat(81)), null);
  assert.equal(parseName(null), null);
});

test("names cannot hold links or characters that change the text around them", () => {
  for (const name of ["Jan-Baptist D'Hondt", "J.P. Janssens", "K.S.A. Leuven", "Chiro St. Jozef", "Zoë 🎉"]) {
    assert.equal(parseName(name), name);
  }
  for (const name of ["https://a", "www.a", "Win op site.be", "SITE.BE/win", "a\nb", "a\0b", "a\u202eb", "a\u2028b"]) {
    assert.equal(parseName(name), null, JSON.stringify(name));
  }
});
