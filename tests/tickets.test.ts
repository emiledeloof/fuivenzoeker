import assert from "node:assert/strict";
import { test } from "node:test";
import { setTimeout } from "node:timers/promises";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { event, notification, ticket, ticketType, user, waitingList } from "@/db/schema";
import { deleteUser } from "@/lib/account";
import { cancelEvent } from "@/lib/events";
import {
  checkIn,
  claimTickets,
  countWalkIn,
  getMyTickets,
  getScanCount,
  giveBackTicket,
  joinWaitingList,
  leaveWaitingList,
  undoCheckIn,
  updateTicketType,
} from "@/lib/tickets";
import { taken } from "@/lib/waiting-list";
import { newFuif, newUser, times } from "./fixtures.ts";

const countTaken = (typeId: string) => db.$count(ticket, taken(typeId));
const getHolders = async (typeId: string) => {
  const rows = await db.select().from(ticket).where(taken(typeId));
  return rows.map(({ userId }) => userId).sort();
};
const succeeded = (results: object[]) => results.filter((result) => !("error" in result)).length;

test("parallel claims never pass the capacity", async () => {
  const { type } = await newFuif(5);
  const visitors = await times(20, () => newUser());
  const results = await Promise.all(visitors.map(({ id }) => claimTickets(type.id, id, 2)));
  assert.equal(succeeded(results), 2);
  assert.equal(await countTaken(type.id), 4);
});

test("parallel claims never pass the maximum per person", async () => {
  const { type } = await newFuif(100, 3);
  const { id } = await newUser();
  assert.equal(succeeded(await times(10, () => claimTickets(type.id, id, 1))), 3);
  assert.equal(await countTaken(type.id), 3);
  assert.ok("error" in (await claimTickets(type.id, (await newUser()).id, 4)));
});

test("no tickets for an event that is a draft, cancelled or over", async () => {
  const { type, event: fuif } = await newFuif(5);
  const { id } = await newUser();
  const past = { startsAt: new Date(Date.now() - 7_200_000), endsAt: new Date(Date.now() - 3_600_000) };
  for (const values of [{ status: "draft" }, { status: "cancelled" }, { status: "published", ...past }] as const) {
    await db.update(event).set(values).where(eq(event.id, fuif.id));
    assert.ok("error" in (await claimTickets(type.id, id, 1)), values.status);
  }
});

test("whoever claims while the event is being cancelled hears about it", async () => {
  const { type, event: fuif } = await newFuif(5);
  const { id } = await newUser();
  let claim, cancel;
  await db.transaction(async (tx) => {
    // Holds the claim up right before it stores the ticket, when it has already seen a published event.
    await tx.select().from(user).where(eq(user.id, id)).for("update");
    claim = claimTickets(type.id, id, 1);
    await setTimeout(200);
    cancel = cancelEvent(fuif.id);
    await setTimeout(200);
  });
  assert.ok("title" in (await claim!));
  assert.equal(await cancel, true);
  assert.equal(await db.$count(notification, and(eq(notification.userId, id), eq(notification.eventId, fuif.id))), 1);
  assert.ok("error" in (await claimTickets(type.id, id, 1)));
});

test("parallel scans check a ticket in once", async () => {
  const { admin, type, event: fuif } = await newFuif(1);
  const guest = await newUser();
  await claimTickets(type.id, guest.id, 1);
  const [{ ticket: mine }] = await getMyTickets(guest.id);

  const other = await newFuif(1);
  assert.equal((await checkIn(other.event.id, { code: mine.code }, other.admin.id)).status, "wrong_event");
  const results = await times(10, () => checkIn(fuif.id, { code: mine.code }, admin.id));
  assert.equal(results.filter(({ status }) => status === "valid").length, 1);
  assert.equal(results.filter(({ status }) => status === "already").length, 9);
  assert.equal(await giveBackTicket(mine.id, guest.id), false);
});

test("undoing removes only the check-in that was seen, and makes the ticket usable again", async () => {
  const { admin, type, event: fuif } = await newFuif(1);
  const guest = await newUser();
  await claimTickets(type.id, guest.id, 1);
  const [{ ticket: mine }] = await getMyTickets(guest.id);
  const scan = async () => {
    const result = await checkIn(fuif.id, { code: mine.code }, admin.id);
    assert.equal(result.status, "valid");
    return "scannedAt" in result ? result.scannedAt : assert.fail();
  };

  const first = await scan();
  assert.equal(await undoCheckIn((await newFuif(1)).event.id, mine.id, first), false);
  assert.deepEqual(await times(5, () => undoCheckIn(fuif.id, mine.id, first)), Array(5).fill(true));
  assert.equal((await getScanCount(fuif.id)).scanned, 0);
  await setTimeout(5); // two check-ins are never in the same millisecond

  const second = await scan();
  assert.equal(await undoCheckIn(fuif.id, mine.id, first), false);
  assert.equal((await getScanCount(fuif.id)).scanned, 1);
  assert.equal(await undoCheckIn(fuif.id, mine.id, second), true);
  assert.equal(await giveBackTicket(mine.id, guest.id), true);
});

test("an undone check-in and a deleted account never leave a ticket that nobody can use", async () => {
  for (let round = 0; round < 5; round++) {
    const { admin, type, event: fuif } = await newFuif(1);
    const [guest, next] = await times(2, () => newUser());
    await claimTickets(type.id, guest.id, 1);
    await joinWaitingList(type.id, next.id);
    const [{ ticket: mine }] = await getMyTickets(guest.id);
    const result = await checkIn(fuif.id, { ticketId: mine.id }, admin.id);
    const { scannedAt } = result as { scannedAt: Date };
    await Promise.all([undoCheckIn(fuif.id, mine.id, scannedAt), deleteUser(guest.id)]);
    // Either the place stayed taken by someone inside, or it went to the first in line.
    const { scanned, total } = await getScanCount(fuif.id);
    assert.equal(total, 1);
    assert.deepEqual(await getHolders(type.id), scanned ? [null] : [next.id]);
    if (scanned) assert.equal(await undoCheckIn(fuif.id, mine.id, scannedAt), false);
  }
});

test("no tap for a walk-in is lost, and the number stays above zero", async () => {
  const { event: fuif } = await newFuif(1);
  await times(20, () => countWalkIn(fuif.id, 1));
  await times(5, () => countWalkIn(fuif.id, -1));
  assert.deepEqual(await getScanCount(fuif.id), { total: 0, scanned: 0, walkIns: 15, inside: 15 });
  await times(20, () => countWalkIn(fuif.id, -1));
  assert.equal((await getScanCount(fuif.id)).walkIns, 0);
  const [{ updatedAt }] = await db.select().from(event).where(eq(event.id, fuif.id));
  assert.deepEqual(updatedAt, fuif.updatedAt);
});

test("a ticket that is given back frees its place and no longer gets anyone in", async () => {
  const { admin, type, event: fuif } = await newFuif(1);
  const [guest, next] = await times(2, () => newUser());
  await claimTickets(type.id, guest.id, 1);
  const [{ ticket: mine }] = await getMyTickets(guest.id);

  assert.equal(await giveBackTicket(mine.id, next.id), false);
  const results = await times(5, () => giveBackTicket(mine.id, guest.id));
  assert.equal(results.filter(Boolean).length, 1);
  assert.equal((await checkIn(fuif.id, { ticketId: mine.id }, admin.id)).status, "cancelled");
  assert.ok("title" in (await claimTickets(type.id, next.id, 1)));
});

test("the capacity never drops below what is taken, also during claims", async () => {
  const { type, event: fuif } = await newFuif(10);
  const visitors = await times(8, () => newUser());
  const lower = (capacity: number) => updateTicketType(fuif.id, type.id, { name: "Standaard", capacity });
  await claimTickets(type.id, visitors[0].id, 3);
  assert.ok(await lower(2));
  await Promise.all([...visitors.map(({ id }) => claimTickets(type.id, id, 1)), lower(4), lower(3)]);
  const [{ capacity }] = await db.select().from(ticketType).where(eq(ticketType.id, type.id));
  assert.ok((await countTaken(type.id)) <= capacity);
});

test("free places go to the first in line, before anyone else can claim them", async () => {
  const { type, event: fuif } = await newFuif(2);
  const [owner, first, second, third, ...others] = await times(9, () => newUser());
  assert.ok(await joinWaitingList(type.id, first.id)); // not sold out yet
  await claimTickets(type.id, owner.id, 2);
  for (const { id } of [first, second, third]) assert.equal(await joinWaitingList(type.id, id), undefined);

  const holders = async () => {
    const rows = await db.select().from(ticket).where(taken(type.id));
    return new Set(rows.map(({ userId }) => userId));
  };
  const [a, b] = await getMyTickets(owner.id);
  await giveBackTicket(a.ticket.id, owner.id);
  assert.deepEqual(await holders(), new Set([owner.id, first.id]));
  // A place that came free without anyone serving the line, like when an event was over for a while.
  await db.update(ticket).set({ cancelledAt: new Date() }).where(eq(ticket.id, b.ticket.id));
  await Promise.all(others.map(({ id }) => claimTickets(type.id, id, 1)));
  assert.deepEqual(await holders(), new Set([first.id, second.id]));
  assert.equal(
    await db.$count(notification, and(eq(notification.userId, first.id), eq(notification.eventId, fuif.id))),
    1,
  );

  await updateTicketType(fuif.id, type.id, { name: "Standaard", capacity: 3 });
  assert.deepEqual(await holders(), new Set([first.id, second.id, third.id]));
});

test("places that come free in several ways at once go to the line, in order", async () => {
  const { type, event: fuif } = await newFuif(2);
  const [owner, leaver, ...others] = await times(10, () => newUser());
  const [first, second, third, fourth, ...outsiders] = others;
  await claimTickets(type.id, owner.id, 2);
  for (const { id } of [leaver, first, second, third, fourth]) await joinWaitingList(type.id, id);

  const mine = await getMyTickets(owner.id);
  await Promise.all([
    ...outsiders.map(({ id }) => claimTickets(type.id, id, 1)),
    ...mine.map(({ ticket }) => giveBackTicket(ticket.id, owner.id)),
    updateTicketType(fuif.id, type.id, { name: "Standaard", capacity: 3 }),
    leaveWaitingList(type.id, leaver.id),
  ]);
  const holders = await getHolders(type.id);
  // Whoever leaves may just have been served.
  const served = holders.includes(leaver.id) ? [leaver, first, second] : [first, second, third];
  assert.deepEqual(holders, served.map(({ id }) => id).sort());
});

test("deleted accounts pass their places on, also when the next in line is deleted too", async () => {
  const { type } = await newFuif(2, 1);
  const [holder, other, gone, first, second, third] = await times(6, () => newUser());
  for (const { id } of [holder, other]) await claimTickets(type.id, id, 1);
  for (const { id } of [gone, first, second, third]) await joinWaitingList(type.id, id);

  const [mine] = await getMyTickets(other.id);
  await Promise.all([deleteUser(holder.id), deleteUser(gone.id), giveBackTicket(mine.ticket.id, other.id)]);
  assert.deepEqual(await getHolders(type.id), [first.id, second.id].sort());
  await deleteUser(first.id); // alone, so nothing else can serve the line
  assert.deepEqual(await getHolders(type.id), [second.id, third.id].sort());
});

test("everyone in line hears once about a cancellation, also when a place comes free", async () => {
  const { type, event: fuif } = await newFuif(1);
  const [owner, first, second, late] = await times(4, () => newUser());
  await claimTickets(type.id, owner.id, 1);
  for (const { id } of [first, second]) await joinWaitingList(type.id, id);

  const [mine] = await getMyTickets(owner.id);
  const [, , refused] = await Promise.all([
    giveBackTicket(mine.ticket.id, owner.id),
    cancelEvent(fuif.id),
    joinWaitingList(type.id, late.id),
  ]);
  const told = (userId: string) =>
    db.$count(
      notification,
      and(eq(notification.userId, userId), eq(notification.eventId, fuif.id), eq(notification.type, "event_cancelled")),
    );
  assert.deepEqual([await told(first.id), await told(second.id), await told(late.id)], [1, 1, refused ? 0 : 1]);
  assert.equal(await db.$count(waitingList, eq(waitingList.ticketTypeId, type.id)), 0);
});
