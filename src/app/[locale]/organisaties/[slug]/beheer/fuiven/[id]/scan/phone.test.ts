import assert from "node:assert/strict";
import { test } from "node:test";
import type { Entry } from "@/lib/unsent-scans";
import { applyBuckets, decide, emptyList, mark, nextToSend, settle, toAction, type Result } from "./phone.ts";

const scanOf = (ticketId: string, id = `scan-${ticketId}`): Entry & { kind: "scan" } => ({
  kind: "scan",
  id,
  ticketId,
  hash: `hash-${ticketId}`,
  typeName: "Standaard",
  at: 1000,
});

function listOf(...tickets: [string, boolean][]) {
  const list = emptyList();
  for (const [id, scanned] of tickets) {
    const name = id.slice(0, 2);
    const others = [...list.tickets.values()].filter(({ ticketId }) => ticketId.startsWith(name));
    applyBuckets(list, {
      [name]: {
        version: "1",
        tickets: [
          ...others.map(
            (one) => [one.ticketId, one.hash, one.typeName, one.scanned] as [string, string, string, boolean],
          ),
          [id, `hash-${id}`, "Standaard", scanned],
        ],
      },
    });
  }
  list.complete = true;
  return list;
}

test("the phone decides by its own list, and never lets one ticket in twice", () => {
  const list = listOf(["aa1", false], ["aa2", true]);
  assert.equal(decide(list, [], { hash: "hash-aa1" }).status, "valid");
  assert.equal(decide(list, [], { ticketId: "aa2" }).status, "already");
  assert.equal(decide(list, [], { hash: "other" }).status, "not_listed");
  // Its own check-in counts before the list has it, and without any list.
  for (const known of [list, emptyList()]) {
    const found = decide(known, [scanOf("aa1")], { hash: "hash-aa1" });
    assert.deepEqual([found.status, found.entry?.id], ["already", "scan-aa1"]);
  }
  // Undone on the phone: valid again.
  assert.equal(decide(list, [{ kind: "cancel", id: "scan-aa1" }], { hash: "hash-aa1" }).status, "valid");
});

test("half a list does not say that a ticket is not on it", () => {
  assert.equal(decide(emptyList(), [], { hash: "x" }).status, "offline");
});

test("a new bucket replaces the old one, and a ticket changed here is fetched again", () => {
  const list = listOf(["aa1", false], ["aa2", false], ["bb1", false]);
  mark(list, "aa1", true);
  assert.equal(decide(list, [], { ticketId: "aa1" }).status, "already");
  assert.notEqual(list.versions.aa, "1");
  assert.equal(list.versions.bb, "1");
  applyBuckets(list, { aa: { version: "", tickets: [] } });
  assert.deepEqual([...list.tickets.keys()], ["bb1"]);
});

test("what was sent goes, what turned out wrong stays until it was seen", () => {
  const [good, twice, gone] = ["aa1", "aa2", "aa3"].map((id) => scanOf(id));
  const tap: Entry = { kind: "walkIn", id: "tap", change: 1 };
  const later: Entry = { kind: "walkIn", id: "later", change: 1 };
  const sent = [good, twice, gone, tap];
  const results = [
    { status: "valid", at: "t1" },
    { status: "already", at: "t1", scannedAt: "t2" },
    { status: "passed_on", at: "t1", cancelledAt: "t3" },
    { status: "counted" },
  ] as Result[];
  const left = settle([...sent, later], sent, results);
  assert.deepEqual(left, [
    { ...twice, conflict: { status: "already", at: "t1", otherAt: "t2" } },
    { ...gone, conflict: { status: "passed_on", at: "t1", otherAt: "t3" } },
    later,
  ]);
  // A conflict is asked about once, for its name, and keeps what was found first.
  assert.deepEqual(nextToSend(left, { [twice.id]: "" }), [left[1], later]);
  assert.deepEqual(settle(left, [left[0]], [{ status: "undone" }] as Result[]), left);
  assert.equal(JSON.stringify(left).includes("name"), false);
});

test("a check-in undone while it was on its way is still cancelled", () => {
  const sent = scanOf("aa1");
  const cancel: Entry = { kind: "cancel", id: sent.id };
  assert.deepEqual(settle([cancel], [sent], [{ status: "valid" }] as Result[]), [cancel]);
  assert.deepEqual(settle([cancel], [cancel], [{ status: "undone" }] as Result[]), []);
});

test("the server hears how long ago a scan was, not the clock of the phone", () => {
  assert.deepEqual(toAction(scanOf("aa1"), 61_000), { kind: "scan", id: "scan-aa1", ticketId: "aa1", age: 60_000 });
});
