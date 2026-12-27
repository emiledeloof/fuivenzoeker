import assert from "node:assert/strict";
import { test } from "node:test";
import { setTimeout } from "node:timers/promises";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { attendance, event, mailOutbox, notification, ticket, user, waitingList } from "@/db/schema";
import { deleteUser } from "@/lib/account";
import { storeDetails } from "@/lib/event-changes";
import { announceNextChange, remindNextEvent } from "@/lib/event-news";
import { notifyVisitors } from "@/lib/visitors";
import { cancelEvent } from "@/lib/events";
import { updateEvent } from "@/app/[locale]/organisaties/[slug]/beheer/fuiven/actions";
import { eventForm, form, newFuif, newUser, times } from "./fixtures.ts";
import { as } from "./next-stubs.ts";

type Values = Partial<typeof event.$inferInsert>;

const dates = { startsAt: new Date("2050-01-08T20:00Z"), endsAt: new Date("2050-01-09T02:00Z") };

/** A party with one visitor who is going, far ahead: the jobs also see the parties of other tests. */
async function newParty(values: Values = dates) {
  const fuif = await newFuif(5);
  const visitor = await newUser();
  await db.insert(attendance).values({ eventId: fuif.event.id, userId: visitor.id });
  await db.update(event).set(values).where(eq(event.id, fuif.event.id));
  const heard = (type: "event_changed" | "event_reminder") =>
    db
      .select()
      .from(notification)
      .where(
        and(eq(notification.userId, visitor.id), eq(notification.eventId, fuif.event.id), eq(notification.type, type)),
      );
  const set = (next: Values) => db.update(event).set(next).where(eq(event.id, fuif.event.id));
  return { ...fuif, visitor, heard, set };
}

const later = () => new Date(Date.now() + 6 * 60_000);

/** Runs a job the way several copies of the app do at once. */
const everywhere = (job: (now: Date) => Promise<boolean>, now: Date) =>
  times(5, async () => {
    while (await job(now));
  });

const saveAs = (party: Awaited<ReturnType<typeof newParty>>, values: Record<string, string>) =>
  as(party.admin, () =>
    updateEvent(
      party.organisation.slug,
      party.event.id,
      form({
        ...eventForm,
        startsAt: "2050-01-08T21:00",
        endsAt: "2050-01-09T03:00",
        ...values,
      }),
    ),
  );

test("two editors and several copies of the app: one message with the last state", async () => {
  const party = await newParty();
  const save = (values: Record<string, string>) => saveAs(party, values);
  assert.equal(await save({ title: "Zomerfuif" }), "ok");
  await everywhere(announceNextChange, later());
  assert.equal((await party.heard("event_changed")).length, 0);

  assert.deepEqual(await Promise.all([save({ venue: "Zaal B" }), save({ venue: "Zaal C" })]), ["ok", "ok"]);
  assert.equal(await announceNextChange(), false); // not yet
  await everywhere(announceNextChange, later());
  const [saved] = await db.select().from(event).where(eq(event.id, party.event.id));
  const messages = await party.heard("event_changed");
  assert.equal(messages.length, 1);
  assert.deepEqual(messages[0].changes, [{ field: "venue", from: "Zaal", to: saved.venue }]);
});

test("practical details are saved without telling visitors", async () => {
  const party = await newParty();
  const details = { doorPrice: "5,50", doorPayment: "both", cloakroom: "1 euro", transport: "Laatste bus om 1 uur" };
  assert.equal(await saveAs(party, details), "ok");
  const [saved] = await db.select().from(event).where(eq(event.id, party.event.id));
  const { doorPrice, doorPayment, cloakroom, transport, announceAt } = saved;
  assert.deepEqual(
    { doorPrice, doorPayment, cloakroom, transport, announceAt },
    { ...details, doorPrice: 550, announceAt: null },
  );
  await everywhere(announceNextChange, later());
  assert.equal((await party.heard("event_changed")).length, 0);
});

test("ticket holders get a mail about a new minimum age", async () => {
  const party = await newParty();
  const holder = await newUser({ locale: "en" });
  await db.insert(ticket).values({ ticketTypeId: party.type.id, eventId: party.event.id, userId: holder.id });
  assert.equal(await saveAs(party, { minimumAge: "16" }), "ok");
  await everywhere(announceNextChange, later());
  const mails = await db.select().from(mailOutbox).where(eq(mailOutbox.to, holder.email));
  assert.equal(mails.length, 1);
  assert.match(mails[0].text, /\nMinimum age: 16 years \(was none\)\n/);
});

test("a party that is cancelled tells nothing else", async () => {
  const party = await newParty();
  await party.set({ knownDetails: { ...storeDetails(party.event), city: "Aalst" }, announceAt: new Date() });
  await cancelEvent(party.event.id);
  await everywhere(announceNextChange, later());
  assert.equal((await party.heard("event_changed")).length, 0);
});

test("one reminder the day before, by day, for whoever still has a ticket", async () => {
  const party = await newParty();
  const former = await newUser();
  await db.insert(ticket).values({
    ticketTypeId: party.type.id,
    eventId: party.event.id,
    userId: former.id,
    cancelledAt: new Date(),
  });
  const reminders = async (now: string) => {
    await everywhere(remindNextEvent, new Date(now));
    return (await party.heard("event_reminder")).length;
  };
  assert.equal(await reminders("2050-01-06T20:30Z"), 0); // 21:30 two days before
  assert.equal(await reminders("2050-01-07T08:59Z"), 0); // 9:59
  assert.equal(await reminders("2050-01-07T20:00Z"), 0); // 21:00
  assert.equal(await reminders("2050-01-08T20:00Z"), 0); // the party has started
  assert.equal(await reminders("2050-01-07T09:00Z"), 1);
  assert.equal(await reminders("2050-01-07T10:00Z"), 1);
  assert.equal(await db.$count(notification, eq(notification.userId, former.id)), 0);

  await party.set({ startsAt: new Date("2050-01-08T18:00Z") });
  assert.equal(await reminders("2050-01-07T10:00Z"), 1); // the same day, an hour earlier
  await party.set({ startsAt: new Date("2050-02-08T20:00Z"), endsAt: new Date("2050-02-09T02:00Z") });
  assert.equal(await reminders("2050-01-07T10:00Z"), 1);
  assert.equal(await reminders("2050-02-08T10:00Z"), 2); // was down the day before
});

test("the clock change does not move the reminder", async () => {
  // Summer time starts on 27 March 2050: 00:30 that night is the 26th in UTC, 10:00 the day after is 08:00 in UTC.
  const party = await newParty({ startsAt: new Date("2050-03-26T23:30Z"), endsAt: new Date("2050-03-27T04:00Z") });
  await everywhere(remindNextEvent, new Date("2050-03-25T10:00Z"));
  assert.equal((await party.heard("event_reminder")).length, 0);
  await everywhere(remindNextEvent, new Date("2050-03-26T09:00Z"));
  assert.equal((await party.heard("event_reminder")).length, 1);

  const monday = await newParty({ startsAt: new Date("2050-03-28T18:00Z"), endsAt: new Date("2050-03-28T22:00Z") });
  await everywhere(remindNextEvent, new Date("2050-03-27T07:59Z"));
  assert.equal((await monday.heard("event_reminder")).length, 0);
  await everywhere(remindNextEvent, new Date("2050-03-27T08:00Z"));
  assert.equal((await monday.heard("event_reminder")).length, 1);
});

test("no reminder for a cancelled party, and first the change", async () => {
  const now = new Date("2050-01-07T10:00Z");
  const cancelled = await newParty({ ...dates, status: "cancelled" });
  await everywhere(remindNextEvent, now);
  assert.equal((await cancelled.heard("event_reminder")).length, 0);
  const changed = await newParty({ ...dates, announceAt: now, knownDetails: storeDetails(cancelled.event) });
  await everywhere(remindNextEvent, now);
  assert.equal((await changed.heard("event_reminder")).length, 0);
});

test("people in line hear about a change and a cancellation, once, but get no reminder", async () => {
  const party = await newParty();
  const [waiting, both] = [await newUser(), await newUser()];
  await db.insert(ticket).values({ ticketTypeId: party.type.id, eventId: party.event.id, userId: both.id });
  await db.insert(waitingList).values([waiting, both].map(({ id }) => ({ ticketTypeId: party.type.id, userId: id })));
  const mailed = async (type: "event_changed" | "event_cancelled" | "event_reminder") => {
    const people = await db.transaction((tx) => notifyVisitors(tx, party.event.id, { type }));
    return people.map(({ email, hasTicket }) => [email, hasTicket]).sort((a, b) => Number(b[1]) - Number(a[1]));
  };
  for (const type of ["event_changed", "event_cancelled"] as const) {
    assert.deepEqual(await mailed(type), [
      [both.email, true],
      [waiting.email, false],
    ]);
  }
  assert.deepEqual(await mailed("event_reminder"), [[both.email, true]]);
  assert.equal(await db.$count(notification, eq(notification.userId, both.id)), 3);
  assert.equal(await db.$count(notification, eq(notification.userId, waiting.id)), 2);
  assert.equal(await db.$count(notification, eq(notification.userId, party.visitor.id)), 3);

  await cancelEvent(party.event.id);
  assert.equal(await db.$count(waitingList, eq(waitingList.ticketTypeId, party.type.id)), 0);
});

test("saving while the party is cancelled leaves one message about the cancellation", async () => {
  for (let round = 0; round < 10; round++) {
    const party = await newParty();
    await Promise.all([saveAs(party, { venue: "Zaal B" }), cancelEvent(party.event.id), saveAs(party, { venue: "C" })]);
    await everywhere(announceNextChange, later());
    const heard = await db.select().from(notification).where(eq(notification.userId, party.visitor.id));
    assert.deepEqual(
      heard.map(({ type }) => type),
      ["event_cancelled"],
    );
  }
});

test("an account that is deleted while a change is announced does not stop the message to the others", async () => {
  const changed = async () => {
    const party = await newParty();
    const leaving = await newUser();
    await db.insert(attendance).values({ eventId: party.event.id, userId: leaving.id });
    await db.insert(ticket).values({ ticketTypeId: party.type.id, eventId: party.event.id, userId: leaving.id });
    await party.set({ knownDetails: { ...storeDetails(party.event), city: "Aalst" }, announceAt: new Date() });
    return { ...party, leaving };
  };

  const party = await changed();
  let announced;
  await db.transaction(async (tx) => {
    // Holds the announcement up after it has read who to tell, and deletes one of them.
    await tx.select().from(user).where(eq(user.id, party.leaving.id)).for("update");
    announced = announceNextChange(later());
    await setTimeout(200);
    await tx.delete(user).where(eq(user.id, party.leaving.id));
  });
  assert.equal(await announced, true);
  assert.equal((await party.heard("event_changed")).length, 1);

  for (let round = 0; round < 10; round++) {
    const party = await changed();
    const [orphaned] = await Promise.all([deleteUser(party.leaving.id), everywhere(announceNextChange, later())]);
    assert.deepEqual(orphaned, []);
    assert.equal((await party.heard("event_changed")).length, 1);
  }
});
