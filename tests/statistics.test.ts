import assert from "node:assert/strict";
import { test } from "node:test";
import { and, eq, isNull } from "drizzle-orm";
import { db } from "@/db";
import { attendance, event, eventLike, friendship, ticket } from "@/db/schema";
import { deleteUser } from "@/lib/account";
import { fromLocalInput } from "@/lib/dates";
import { passOnTicket } from "@/lib/pass-on";
import {
  countTakenThen,
  countWaiting,
  getArrivals,
  getEarlierParties,
  getTicketDays,
  getTotals,
} from "@/lib/statistics";
import { ticketRows } from "@/lib/statistics-rows";
import {
  checkIn,
  claimTickets,
  countWalkIn,
  getTicketTypes,
  giveBackTicket,
  joinWaitingList,
  undoCheckIn,
} from "@/lib/tickets";
import { newEvent, newFuif, newType, newUser, times } from "./fixtures.ts";

const local = (value: string) => fromLocalInput(value)!;
const ticketsOf = (userId: string) =>
  db
    .select()
    .from(ticket)
    .where(and(eq(ticket.userId, userId), isNull(ticket.cancelledAt)));
const perDay = async (eventId: string) =>
  ticketRows(await getTicketDays(eventId)).rows.map(({ at, count }) => [at.toISOString().slice(0, 10), count]);

test("passed on, given back and handed out from the waiting list each count once", async () => {
  const { event: fuif, type } = await newFuif(3, 3);
  const other = await newType(fuif.id, 5);
  const [giver, friend, quitter, waiting] = await times(4, () => newUser());
  await db.insert(friendship).values({ requesterId: giver.id, addresseeId: friend.id, acceptedAt: new Date() });
  await claimTickets(type.id, giver.id, 1);
  await claimTickets(type.id, quitter.id, 2);
  await joinWaitingList(type.id, waiting.id);
  assert.equal(await countWaiting(fuif.id), 1);
  // Everything so far happened a while ago.
  await db
    .update(ticket)
    .set({ createdAt: local("2026-10-01T23:30") })
    .where(eq(ticket.eventId, fuif.id));

  const [passed] = await ticketsOf(giver.id);
  assert.equal(await passOnTicket(passed.id, giver.id, friend.id), undefined);
  const [first, second] = await ticketsOf(quitter.id);
  assert.ok(await giveBackTicket(first.id, quitter.id)); // goes to who is waiting
  assert.ok(await giveBackTicket(second.id, quitter.id));

  const totals = await getTotals(fuif.id);
  assert.deepEqual([totals.taken, totals.free, totals.givenBack, totals.passedOn], [2, 6, 2, 1]);
  assert.deepEqual(
    totals.types.map(({ id, taken, givenBack }) => [id, taken, givenBack]),
    [
      [type.id, 2, 2],
      [other.id, 0, 0],
    ],
  );
  assert.deepEqual(
    totals.types.map(({ taken }) => taken),
    (await getTicketTypes(fuif.id)).map(({ taken }) => taken),
  );
  assert.equal(await countWaiting(fuif.id), 0);

  // Three on the first day, and the one from the waiting list today: passing on is no new ticket.
  const days = (await getTicketDays(fuif.id)).filter(({ count }) => count !== 0);
  assert.equal(days.length, 2);
  assert.deepEqual(days[0], { day: "2026-10-01", count: 3 });
  assert.equal(days[1].count, 1);

  await deleteUser(friend.id);
  const after = await getTotals(fuif.id);
  const { rows } = ticketRows(await getTicketDays(fuif.id));
  assert.equal(
    rows.reduce((sum, { count }) => sum + count, 0),
    after.taken + after.givenBack,
  );
});

test("days and quarters follow the Belgian clock", async () => {
  const { event: fuif, type } = await newFuif(10);
  const { id: userId } = await newUser();
  const place = { eventId: fuif.id, ticketTypeId: type.id, userId };
  await db.insert(ticket).values([
    { ...place, createdAt: new Date("2026-10-24T21:59Z") }, // 23:59 in summer time
    { ...place, createdAt: new Date("2026-10-24T22:00Z") }, // midnight
    { ...place, createdAt: new Date("2026-10-25T22:59Z"), scannedAt: new Date("2026-10-25T00:44:59Z") },
    { ...place, createdAt: new Date("2026-10-25T23:00Z"), scannedAt: new Date("2026-10-25T01:30Z") }, // midnight in winter time
  ]);
  assert.deepEqual(await perDay(fuif.id), [
    ["2026-10-24", 1],
    ["2026-10-25", 2],
    ["2026-10-26", 1],
  ]);
  assert.deepEqual(await getArrivals(fuif.id), [
    { at: Date.parse("2026-10-25T00:30Z"), count: 1 },
    { at: Date.parse("2026-10-25T01:30Z"), count: 1 },
  ]);
});

test("at the door: an undone check-in is no arrival, and whoever deletes their account stays inside", async () => {
  const { admin, event: fuif, type } = await newFuif(10);
  const [guest, other] = await times(2, () => newUser());
  await claimTickets(type.id, guest.id, 1);
  await claimTickets(type.id, other.id, 1);
  await db.insert(eventLike).values({ eventId: fuif.id, userId: guest.id });
  await db.insert(attendance).values({ eventId: fuif.id, userId: guest.id });
  const [mine] = await ticketsOf(guest.id);
  const [theirs] = await ticketsOf(other.id);
  await checkIn(fuif.id, { code: mine.code }, admin.id);
  const mistake = await checkIn(fuif.id, { code: theirs.code }, admin.id);
  assert.ok(mistake.status === "valid");
  assert.ok(await undoCheckIn(fuif.id, theirs.id, mistake.scannedAt));
  await countWalkIn(fuif.id, 1);

  const before = await getTotals(fuif.id);
  assert.deepEqual([before.likes, before.going], [1, 1]);
  assert.deepEqual(before.door, { total: 2, scanned: 1, walkIns: 1, inside: 2 });
  assert.deepEqual(
    (await getArrivals(fuif.id)).map(({ count }) => count),
    [1],
  );
  await deleteUser(guest.id);
  const after = await getTotals(fuif.id);
  assert.deepEqual([after.likes, after.going, after.taken], [0, 0, 2]);
  assert.deepEqual(after.door, before.door);
});

test("compares with a party of the same organisation that is over, at the same moment before the start", async () => {
  const { organisation } = await newFuif(1);
  const party = (startsAt: string, values: Partial<typeof event.$inferInsert> = {}) =>
    newEvent(organisation.id, {
      startsAt: local(startsAt),
      endsAt: new Date(local(startsAt).getTime() + 6 * 3_600_000),
      ...values,
    });
  const current = await party("2099-11-07T21:00");
  const oldest = await party("2024-11-09T21:00");
  const latest = await party("2025-11-08T21:00");
  await party("2025-12-08T21:00", { status: "draft" });
  await party("2025-12-09T21:00", { status: "cancelled" });
  await party("2099-10-07T21:00"); // not over yet
  await newFuif(1); // of someone else
  assert.deepEqual(
    (await getEarlierParties(current)).map(({ id }) => id),
    [latest.id, oldest.id],
  );
  assert.deepEqual(await getEarlierParties(oldest), []);

  // Two weeks before the start at 21:00, with the change to winter time in between.
  const type = await newType(latest.id, 10);
  const { id: userId } = await newUser();
  const place = { eventId: latest.id, ticketTypeId: type.id, userId };
  await db.insert(ticket).values([
    { ...place, createdAt: local("2025-10-25T20:59") },
    { ...place, createdAt: local("2025-10-25T21:01") },
    { ...place, createdAt: local("2025-10-01T12:00"), cancelledAt: local("2025-10-25T20:00") }, // given back by then
    { ...place, createdAt: local("2025-10-01T12:00"), cancelledAt: local("2025-10-26T12:00") }, // not yet
  ]);
  assert.equal(await countTakenThen(latest, current, local("2099-10-24T21:00")), 2);
});
