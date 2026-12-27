import assert from "node:assert/strict";
import { test } from "node:test";
import { changeValues, findChanges, pendingNews, storeDetails } from "./event-changes.ts";

const now = new Date("2027-01-01T12:00Z");
const minutes = (count: number) => new Date(now.getTime() + count * 60_000);
const party = {
  startsAt: new Date("2027-01-09T20:00Z"),
  endsAt: new Date("2027-01-10T02:00Z"),
  venue: "Zaal A",
  address: "Kerkstraat 1",
  city: "Gent",
  minimumAge: null as number | null,
};
const published = { ...party, status: "published", knownDetails: null, announceAt: null };
const nothing = { knownDetails: null, announceAt: null };

test("several edits become one message with the last state", () => {
  const first = { ...party, venue: "Zaal B" };
  const afterFirst = { ...published, ...first, ...pendingNews(published, first, now) };
  assert.deepEqual(afterFirst.announceAt, minutes(5));

  const second = { ...first, venue: "Zaal C", city: "Aalst" };
  const pending = pendingNews(afterFirst, second, minutes(4));
  assert.deepEqual(pending.announceAt, minutes(5));
  assert.deepEqual(findChanges(pending.knownDetails!, second), [
    { field: "venue", from: "Zaal A", to: "Zaal C" },
    { field: "city", from: "Gent", to: "Aalst" },
  ]);
  assert.deepEqual(pendingNews(afterFirst, party, minutes(4)), nothing);
});

test("nobody hears about a draft, a party that is over or a save without changes", () => {
  const moved = { ...party, venue: "Zaal B" };
  assert.deepEqual(pendingNews(published, { ...party }, now), nothing);
  assert.deepEqual(pendingNews({ ...published, status: "draft" }, moved, now), nothing);
  assert.deepEqual(pendingNews(published, moved, new Date("2027-01-11T12:00Z")), nothing);
});

test("a change is still told when the party ends before the message goes out", () => {
  const running = new Date("2027-01-09T23:00Z");
  const shorter = { ...party, endsAt: new Date("2027-01-09T23:01Z") };
  const saved = { ...published, ...shorter, ...pendingNews(published, shorter, running) };
  assert.ok(pendingNews(saved, shorter, new Date("2027-01-09T23:02Z")).announceAt);
});

test("dates are written in Belgian time and in the language of the reader", () => {
  const [change] = findChanges(storeDetails(party), { ...party, startsAt: new Date("2027-07-09T20:00Z") });
  assert.deepEqual(changeValues(change, "nl"), {
    from: "zaterdag 9 januari 2027 om 21:00",
    to: "vrijdag 9 juli 2027 om 22:00",
  });
  assert.match(changeValues(change, "en").to, /9 July 2027 at 22:00/);
});

test("a new minimum age is news, also when the known details are from before it was kept", () => {
  const change = findChanges(storeDetails(party), { ...party, minimumAge: 16 });
  assert.deepEqual(change, [{ field: "minimumAge", from: "", to: "16" }]);
  assert.deepEqual(changeValues(change[0], "nl"), { from: "none", to: "16" });
  const older = { ...storeDetails(party), minimumAge: undefined };
  assert.deepEqual(findChanges(older, { ...party, minimumAge: 16 }), []);
});
