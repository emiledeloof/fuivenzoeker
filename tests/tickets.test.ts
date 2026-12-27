import assert from "node:assert/strict";
import { test } from "node:test";
import { setTimeout } from "node:timers/promises";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { event, notification, ticket, ticketType, user } from "@/db/schema";
import { cancelEvent } from "@/lib/events";
import { checkIn, claimTickets, getMyTickets, giveBackTicket, joinWaitingList, updateTicketType } from "@/lib/tickets";
import { taken } from "@/lib/waiting-list";
import { newFuif, newUser, times } from "./fixtures.ts";

const countTaken = (typeId: string) => db.$count(ticket, taken(typeId));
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
