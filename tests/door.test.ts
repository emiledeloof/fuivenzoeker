import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import { test } from "node:test";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { event, ticket } from "@/db/schema";
import { deleteOrganisation, deleteUser } from "@/lib/account";
import { cancelScan, getNewTickets, type DoorTicket } from "@/lib/door";
import { checkIn, claimTickets, countWalkIn, getScanCount, giveBackTicket, undoCheckIn } from "@/lib/tickets";
import { askDoor, newFuif, newOrganisation, newUser, times } from "./fixtures.ts";
import { as } from "./next-stubs.ts";

const MINUTE = 60_000;

/** A party that started an hour ago, with a guest who has a ticket since yesterday. */
async function newParty() {
  const fuif = await newFuif(10);
  const startsAt = new Date(Date.now() - 60 * MINUTE);
  await db.update(event).set({ startsAt }).where(eq(event.id, fuif.event.id));
  const guest = await newUser();
  await claimTickets(fuif.type.id, guest.id, 1);
  const createdAt = new Date(Date.now() - 24 * 60 * MINUTE);
  const [mine] = await db.update(ticket).set({ createdAt }).where(eq(ticket.userId, guest.id)).returning();
  const scan = (id: string, minutesAgo = 0) =>
    checkIn(fuif.event.id, { ticketId: mine.id }, fuif.admin.id, {
      id,
      at: new Date(Date.now() - minutesAgo * MINUTE),
    });
  return { ...fuif, startsAt, guest, mine, scan };
}

/** Runs the actions as this user and gives the whole answer. */
async function answerFor(user: Awaited<ReturnType<typeof newUser>>, ...args: Parameters<typeof askDoor>) {
  let answer;
  await as(user, async () => (answer = await askDoor(...args)));
  return answer as unknown as Awaited<ReturnType<typeof askDoor>>;
}

test("a scan that is sent again stays valid, for another phone it is scanned twice", async () => {
  const { event: fuif, scan } = await newParty();
  const id = randomUUID();
  const results = await times(8, () => scan(id, 10));
  assert.deepEqual(new Set(results.map(({ status }) => status)), new Set(["valid"]));
  assert.equal((await getScanCount(fuif.id)).scanned, 1);

  const other = await scan(randomUUID(), 20);
  assert.ok(other.status === "already" && results[0].status === "valid");
  assert.deepEqual(other.scannedAt, results[0].scannedAt);
  assert.equal((await scan(id, 10)).status, "valid");
});

test("two phones that send the same ticket at once: one of them hears it", async () => {
  const { scan } = await newParty();
  const results = await times(2, () => scan(randomUUID(), 5));
  assert.deepEqual(results.map(({ status }) => status).sort(), ["already", "valid"]);
});

test("the time at the door is kept, within what is possible", async () => {
  const scannedAt = async (minutesAgo: number) => {
    const party = await newParty();
    const before = Date.now();
    const result = await party.scan(randomUUID(), minutesAgo);
    assert.ok(result.status === "valid");
    return { ago: Math.round((before - result.scannedAt.getTime()) / MINUTE) || 0, ...party };
  };
  assert.equal((await scannedAt(45)).ago, 45);
  assert.equal((await scannedAt(-600)).ago, 0); // from the future
  assert.equal((await scannedAt(60 * 24 * 365)).ago, 24 * 60); // before there was a ticket

  // Not a day before the party either, for a ticket that is older than that.
  const { scan, mine, event: fuif } = await newParty();
  await db
    .update(ticket)
    .set({ createdAt: new Date(0) })
    .where(eq(ticket.id, mine.id));
  const startsAt = new Date(Date.now() - 120 * MINUTE);
  await db.update(event).set({ startsAt }).where(eq(event.id, fuif.id));
  const result = await scan(randomUUID(), 60 * 24 * 365);
  assert.ok(result.status === "valid");
  assert.equal(result.scannedAt.getTime(), startsAt.getTime() - 24 * 60 * MINUTE);
});

test("a cancelled scan does nothing, also when it arrives after its cancellation", async () => {
  const { event: fuif, scan } = await newParty();
  const [sent, late] = [randomUUID(), randomUUID()];
  assert.equal((await scan(sent)).status, "valid");
  await cancelScan(fuif.id, sent);
  assert.equal((await getScanCount(fuif.id)).scanned, 0);
  assert.equal((await scan(sent)).status, "undone");

  await cancelScan(fuif.id, late);
  assert.equal((await scan(late)).status, "undone");
  assert.equal((await getScanCount(fuif.id)).scanned, 0);

  const next = randomUUID();
  assert.equal((await scan(next)).status, "valid");
  await cancelScan(fuif.id, sent); // sent again
  assert.equal((await getScanCount(fuif.id)).scanned, 1);
});

test("a scan and its cancellation at once leave the ticket free", async () => {
  for (let round = 0; round < 5; round++) {
    const { event: fuif, scan } = await newParty();
    const id = randomUUID();
    await Promise.all([scan(id), cancelScan(fuif.id, id), scan(id)]);
    assert.equal((await getScanCount(fuif.id)).scanned, 0);
  }
});

test("a scan that was undone by another phone is not repeated", async () => {
  const { event: fuif, mine, scan } = await newParty();
  const id = randomUUID();
  const first = await scan(id);
  assert.ok(first.status === "valid");
  assert.equal(await undoCheckIn(fuif.id, mine.id, first.scannedAt), true);
  assert.equal((await scan(id)).status, "undone");
  assert.equal((await getScanCount(fuif.id)).scanned, 0);
});

test("a ticket that was given back or deleted meanwhile is reported", async () => {
  const { scan, mine, guest } = await newParty();
  await giveBackTicket(mine.id, guest.id);
  const result = await scan(randomUUID(), 30);
  assert.ok(result.status === "cancelled" && result.cancelledAt);
  await deleteUser(guest.id);
  assert.equal((await scan(randomUUID(), 30)).status, "unknown");
});

test("a repeated tap for a walk-in counts once", async () => {
  const { event: fuif } = await newFuif(1);
  const ids = [randomUUID(), randomUUID()];
  await Promise.all([...ids, ...ids, ...ids].map((id) => countWalkIn(fuif.id, 1, id)));
  assert.equal((await getScanCount(fuif.id)).walkIns, 2);
});

test("scanning while the organisation is deleted does not make them wait for each other", async () => {
  for (let round = 0; round < 5; round++) {
    const { organisation, scan } = await newParty();
    const [, deleted] = await Promise.all([
      Promise.allSettled([...Array(5)].map(() => scan(randomUUID()))),
      deleteOrganisation(organisation.id),
    ]);
    assert.equal(deleted, true);
  }
});

test("a phone only gets what changed, without names or codes", async () => {
  const { event: fuif, type, mine, guest, scan } = await newParty();
  const known: Record<string, string> = {};
  const tickets = new Map<string, DoorTicket[]>();
  const sync = async () => {
    const { buckets, more } = await getNewTickets(fuif.id, known);
    assert.equal(more, false);
    for (const [name, bucket] of Object.entries(buckets)) {
      known[name] = bucket.version;
      tickets.set(name, bucket.tickets);
    }
    return Object.keys(buckets).length;
  };
  const state = () => [...tickets.values()].flat().find(([id]) => id === mine.id)?.[3];

  assert.equal(await sync(), 1);
  const hash = createHash("sha256").update(mine.code).digest("hex");
  assert.deepEqual([...tickets.values()], [[[mine.id, hash, type.name, false]]]);
  assert.equal(await sync(), 0);

  const id = randomUUID();
  await scan(id);
  assert.deepEqual([await sync(), state()], [1, true]);
  await cancelScan(fuif.id, id);
  assert.deepEqual([await sync(), state()], [1, false]);
  await giveBackTicket(mine.id, guest.id);
  assert.deepEqual([await sync(), state()], [1, undefined]);
  assert.equal(await sync(), 0);
});

test("a long list comes in pieces", async () => {
  const { event: fuif, type, admin } = await newFuif(3000);
  const row = { ticketTypeId: type.id, eventId: fuif.id, userId: admin.id };
  await db.insert(ticket).values(Array.from({ length: 2500 }, () => row));
  const known: Record<string, string> = {};
  let [rounds, received, more] = [0, 0, true];
  while (more) {
    const answer = await getNewTickets(fuif.id, known);
    for (const [name, { version, tickets }] of Object.entries(answer.buckets)) {
      known[name] = version;
      received += tickets.length;
    }
    more = answer.more;
    rounds++;
  }
  assert.deepEqual([rounds, received], [3, 2500]);
});

test("the door answers only those who may scan, and reads anything it gets", async () => {
  const { event: fuif, admin, mine } = await newParty();
  const [stranger, scanner] = await times(2, () => newUser());
  await newOrganisation({ [stranger.id]: "admin" });
  const action = { kind: "scan", id: randomUUID(), age: 0, ticketId: mine.id } as const;
  assert.deepEqual(await answerFor(stranger, fuif.id, action), { error: "no_access" });
  assert.deepEqual(await answerFor(scanner, fuif.id, action), { error: "no_access" });
  assert.deepEqual(await askDoor(fuif.id, action), { error: "signed_out" });
  assert.equal((await getScanCount(fuif.id)).scanned, 0);

  const odd = [
    null,
    "x",
    {},
    { kind: "scan", id: "x", age: 0, ticketId: mine.id },
    { kind: "scan", id: randomUUID(), age: "1", ticketId: mine.id },
    { kind: "scan", id: randomUUID(), age: 0, code: { x: 1 } },
    { kind: "walkIn", id: randomUUID(), change: 100 },
    { kind: "undo", ticketId: mine.id, scannedAt: "yesterday" },
  ] as unknown as Parameters<typeof askDoor>[1][];
  const { results, count, list } = await answerFor(admin, fuif.id, ...odd);
  assert.deepEqual(
    results,
    odd.map(() => ({ status: "unknown" })),
  );
  assert.deepEqual([count.scanned, count.walkIns], [0, 0]);
  assert.equal(JSON.stringify(list).includes(mine.code), false);

  const old = await answerFor(admin, fuif.id, { ...action, age: 1e300 });
  assert.equal(old.results[0].status, "valid");

  // After the party the list is gone, but what was scanned still comes in.
  await db
    .update(event)
    .set({ endsAt: new Date(Date.now() - 1) })
    .where(eq(event.id, fuif.id));
  const late = await answerFor(admin, fuif.id, { kind: "walkIn", id: randomUUID(), change: 1 });
  assert.deepEqual([late.list, late.count.walkIns], [null, 1]);

  await db.update(event).set({ status: "cancelled" }).where(eq(event.id, fuif.id));
  assert.deepEqual(await answerFor(admin, fuif.id, action), { error: "no_access" });
});
