import assert from "node:assert/strict";
import { test } from "node:test";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { block, event, friendship, notification, ticket, ticketType } from "@/db/schema";
import { deleteUser } from "@/lib/account";
import { cancelEvent } from "@/lib/events";
import { passOnTicket } from "@/lib/pass-on";
import { checkIn, claimTickets, getGuests, getMyTickets, giveBackTicket, joinWaitingList } from "@/lib/tickets";
import { notifyVisitors } from "@/lib/visitors";
import { taken } from "@/lib/waiting-list";
import { newFuif, newUser, times } from "./fixtures.ts";

const ROUNDS = 8; // of each race, all at the same time

const befriend = (a: string, b: string, acceptedAt: Date | null = new Date()) =>
  db.insert(friendship).values({ requesterId: a, addresseeId: b, acceptedAt });

/** A sold-out party where the giver holds every ticket, and two friends of the giver. */
async function newGift(capacity = 1, maxPerUser?: number) {
  const fuif = await newFuif(capacity, maxPerUser);
  const [giver, friend, other] = await times(3, () => newUser());
  await befriend(giver.id, friend.id);
  await befriend(other.id, giver.id);
  await claimTickets(fuif.type.id, giver.id, capacity);
  const tickets = (await getMyTickets(giver.id)).map((mine) => mine.ticket);
  return { ...fuif, giver, friend, other, tickets };
}

const holders = async (typeId: string) =>
  (await db.select().from(ticket).where(taken(typeId))).map(({ userId }) => userId).sort();
const told = (userId: string, type: typeof notification.$inferSelect.type) =>
  db.$count(notification, and(eq(notification.userId, userId), eq(notification.type, type)));

test("a friend gets a new ticket in a sold-out party and the old code no longer gets anyone in", async () => {
  const { admin, event: fuif, type, giver, friend, tickets } = await newGift();
  const [old] = tickets;
  assert.equal(await passOnTicket(old.id, giver.id, friend.id), undefined);
  assert.deepEqual(await holders(type.id), [friend.id]);
  assert.deepEqual(await getMyTickets(giver.id), []);
  assert.deepEqual(
    (await getGuests(fuif.id)).map(({ username }) => username),
    [friend.username],
  );
  assert.equal(await told(friend.id, "ticket_received"), 1);

  // No name of the giver at the door.
  const refused = await checkIn(fuif.id, { code: old.code }, admin.id);
  assert.deepEqual([refused.status, "name" in refused], ["passed_on", false]);
  const [{ ticket: received }] = await getMyTickets(friend.id);
  assert.notEqual(received.code, old.code);
  assert.equal((await checkIn(fuif.id, { code: received.code }, admin.id)).status, "valid");
  assert.equal(await passOnTicket(received.id, friend.id, giver.id), "cannotPassOn"); // scanned
});

test("only a friend can receive a ticket, and the giver never hears why it is not possible", async () => {
  const { giver, friend, other, tickets, type } = await newGift(2, 2);
  const [stranger, requested] = await times(2, () => newUser());
  await befriend(giver.id, requested.id, null);
  await db.insert(block).values({ blockerId: other.id, blockedId: giver.id });
  for (const id of [stranger.id, requested.id, other.id, giver.id, "nobody"]) {
    assert.equal(await passOnTicket(tickets[0].id, giver.id, id), "cannotPassOnTo");
  }
  assert.equal(await passOnTicket(tickets[0].id, friend.id, giver.id), "cannotPassOn"); // not theirs
  assert.deepEqual(await holders(type.id), [giver.id, giver.id]);
});

test("no passing on when the party is over or cancelled, or the ticket was given back", async () => {
  const { event: fuif, giver, friend, tickets } = await newGift(2);
  await giveBackTicket(tickets[1].id, giver.id);
  assert.equal(await passOnTicket(tickets[1].id, giver.id, friend.id), "cannotPassOn");
  const past = { startsAt: new Date(Date.now() - 7_200_000), endsAt: new Date(Date.now() - 3_600_000) };
  for (const values of [{ status: "cancelled" }, { status: "published", ...past }] as const) {
    await db.update(event).set(values).where(eq(event.id, fuif.id));
    assert.equal(await passOnTicket(tickets[0].id, giver.id, friend.id), "cannotPassOn", values.status);
  }
});

test("the maximum per person holds for the friend, also when two people give at once", async () => {
  const { type, giver, friend, other, tickets } = await newGift(2, 2);
  await befriend(other.id, friend.id);
  assert.equal(await passOnTicket(tickets[0].id, giver.id, other.id), undefined);
  const [{ ticket: theirs }] = await getMyTickets(other.id);
  await db.update(ticketType).set({ maxPerUser: 1 }).where(eq(ticketType.id, type.id));
  const results = await Promise.all([
    passOnTicket(tickets[1].id, giver.id, friend.id),
    passOnTicket(theirs.id, other.id, friend.id),
  ]);
  assert.deepEqual(results.filter(Boolean), ["cannotPassOnTo"]);
  assert.equal((await holders(type.id)).filter((id) => id === friend.id).length, 1);
  assert.equal((await holders(type.id)).length, 2);
});

test("one ticket given to two friends, scanned and given back at once goes one way", async () => {
  await times(ROUNDS, async () => {
    const { admin, event: fuif, type, giver, friend, other, tickets } = await newGift();
    const [{ id, code }] = tickets;
    const [toFriend, toOther, scan, back] = await Promise.all([
      passOnTicket(id, giver.id, friend.id),
      passOnTicket(id, giver.id, other.id),
      checkIn(fuif.id, { code }, admin.id),
      giveBackTicket(id, giver.id),
    ]);
    const done = [!toFriend, !toOther, scan.status === "valid", back];
    assert.equal(done.filter(Boolean).length, 1);
    const holder = [friend, other, giver][done.indexOf(true)];
    assert.deepEqual(await holders(type.id), holder ? [holder.id] : []);
  });
});

test("friends who give each other a ticket at once both get one", async () => {
  await times(ROUNDS, async () => {
    const { type, giver, friend, tickets } = await newGift(2);
    await passOnTicket(tickets[0].id, giver.id, friend.id);
    const [{ ticket: theirs }] = await getMyTickets(friend.id);
    const results = await Promise.all([
      passOnTicket(tickets[1].id, giver.id, friend.id),
      passOnTicket(theirs.id, friend.id, giver.id),
    ]);
    assert.deepEqual(results, [undefined, undefined]);
    assert.deepEqual(await holders(type.id), [giver.id, friend.id].sort());
  });
});

test("when the giver or the friend deletes their account meanwhile, the place is kept or goes to the line", async () => {
  await times(ROUNDS, async (round) => {
    const { type, giver, friend, tickets } = await newGift();
    const next = await newUser();
    await joinWaitingList(type.id, next.id);
    const leaving = round % 2 ? giver : friend;
    const [error] = await Promise.all([passOnTicket(tickets[0].id, giver.id, friend.id), deleteUser(leaving.id)]);
    // The friend who leaves takes a received ticket along, a ticket that was passed on in time stays.
    const holder = leaving === giver ? (error ? next : friend) : error ? giver : next;
    assert.deepEqual(await holders(type.id), [holder.id]);
  });
});

test("a place that comes free meanwhile goes to the line, never past the friend's maximum", async () => {
  await times(ROUNDS, async () => {
    const { type, giver, friend, tickets } = await newGift(2, 2);
    const next = await newUser();
    await joinWaitingList(type.id, friend.id);
    await joinWaitingList(type.id, next.id);
    await db.update(ticketType).set({ maxPerUser: 1 }).where(eq(ticketType.id, type.id));
    const [error, back] = await Promise.all([
      passOnTicket(tickets[0].id, giver.id, friend.id),
      giveBackTicket(tickets[1].id, giver.id),
    ]);
    assert.equal(back, true);
    // Either the friend got the free place first and could receive nothing, or the free place went to the next.
    assert.deepEqual(await holders(type.id), [friend.id, error ? giver.id : next.id].sort());
  });
});

test("whoever holds the ticket when the party is cancelled hears about it", async () => {
  await times(ROUNDS, async () => {
    const { event: fuif, type, giver, friend, tickets } = await newGift();
    const [error, cancelled] = await Promise.all([
      passOnTicket(tickets[0].id, giver.id, friend.id),
      cancelEvent(fuif.id),
    ]);
    assert.equal(cancelled, true);
    const [holder, without] = error ? [giver, friend] : [friend, giver];
    assert.deepEqual(await holders(type.id), [holder.id]);
    assert.equal(await told(holder.id, "event_cancelled"), 1);
    assert.equal(await told(without.id, "event_cancelled"), 0);
  });
});

test("changes and reminders go to the friend and no longer to the giver", async () => {
  const { event: fuif, giver, friend, tickets } = await newGift();
  await passOnTicket(tickets[0].id, giver.id, friend.id);
  for (const type of ["event_changed", "event_reminder"] as const) {
    const mailed = await db.transaction((tx) => notifyVisitors(tx, fuif.id, { type }));
    assert.deepEqual(
      mailed.map(({ email }) => email),
      [friend.email],
    );
    assert.equal(await told(friend.id, type), 1);
    assert.equal(await told(giver.id, type), 0);
  }
});
