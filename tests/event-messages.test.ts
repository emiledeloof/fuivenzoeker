import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import { eq, inArray, like } from "drizzle-orm";
import { sendEventMessage } from "@/app/[locale]/organisaties/[slug]/beheer/fuiven/[id]/berichten/actions";
import { db } from "@/db";
import { attendance, event, eventMessage, mailOutbox, notification, ticket, user, waitingList } from "@/db/schema";
import { deleteOrganisation, deleteUser, exportUser } from "@/lib/account";
import { countRecipients } from "@/lib/event-messages";
import { cancelEvent } from "@/lib/events";
import { form, newFuif, newUser, times } from "./fixtures.ts";
import { as } from "./next-stubs.ts";

/** A party with one visitor who is going. */
async function newParty() {
  const fuif = await newFuif(5);
  const visitor = await newUser();
  await db.insert(attendance).values({ eventId: fuif.event.id, userId: visitor.id });
  const send = (text = "Hoi", id: string = randomUUID()) =>
    as(fuif.admin, () => sendEventMessage(fuif.organisation.slug, fuif.event.id, form({ id, text })));
  const sent = () => db.$count(eventMessage, eq(eventMessage.eventId, fuif.event.id));
  const mails = (to = visitor) => db.select().from(mailOutbox).where(eq(mailOutbox.to, to.email));
  const heard = (by = visitor) => db.select().from(notification).where(eq(notification.userId, by.id));
  return { ...fuif, visitor, send, sent, mails, heard };
}

test("reaches everyone who is going or has a valid ticket once, and nobody else", async () => {
  const party = await newParty();
  const { id: eventId } = party.event;
  const [holder, former, waiting] = await times(3, () => newUser({ locale: "en" }));
  const banned = await newUser({ bannedAt: new Date() });
  const unconfirmed = await newUser({ emailVerified: false });
  const place = { eventId, ticketTypeId: party.type.id };
  await db.insert(ticket).values([
    { ...place, userId: holder.id },
    { ...place, userId: holder.id },
    { ...place, userId: banned.id },
    { ...place, userId: former.id, cancelledAt: new Date() },
    { ...place, userId: null, scannedAt: new Date() },
  ]);
  await db.insert(attendance).values([holder, banned, unconfirmed].map(({ id }) => ({ eventId, userId: id })));
  await db.insert(waitingList).values({ ticketTypeId: party.type.id, userId: waiting.id });

  assert.equal(await countRecipients(eventId), 2);
  assert.equal(await party.send("  Neem je <b>ID</b> mee {naam}.\r\nIngang achteraan.  "), "ok");
  const text = "Neem je <b>ID</b> mee {naam}.\nIngang achteraan.";
  for (const person of [party.visitor, holder]) {
    assert.equal((await party.heard(person)).length, 1);
    const mails = await party.mails(person);
    assert.equal(mails.length, 1);
    assert.ok(mails[0].text.includes(`\n\n${text}\n\n`));
    assert.ok(mails[0].text.includes("Chiro") && mails[0].text.includes(`/fuiven/${party.event.slug}`));
  }
  for (const person of [former, waiting, banned, unconfirmed]) {
    assert.equal((await party.heard(person)).length, 0);
    assert.equal((await party.mails(person)).length, 0);
  }
  assert.equal((await exportUser(party.visitor.id)).notifications[0].text, text);
  assert.equal((await exportUser(party.admin.id)).eventMessagesSent[0].text, text);
});

test("the same form sent several times at once is one message, and counts once", async () => {
  const party = await newParty();
  const id = randomUUID();
  assert.deepEqual(new Set(await times(5, () => party.send("Hoi", id))), new Set(["ok"]));
  assert.equal(await party.sent(), 1);
  assert.equal((await party.mails()).length, 1);
  assert.equal((await party.heard()).length, 1);
  assert.deepEqual(await times(2, () => party.send()), ["ok", "ok"]);
});

test("three messages a day, also at the same moment, and a refused one does not count", async () => {
  const party = await newParty();
  for (const text of ["", " \r\n ", "x".repeat(1001)]) assert.equal(await party.send(text), "refused");
  assert.equal(await party.send("Hoi", "x"), "not found");
  await db.delete(attendance).where(eq(attendance.eventId, party.event.id));
  assert.equal(await party.send(), "refused"); // nobody to send it to
  await db.insert(attendance).values({ eventId: party.event.id, userId: party.visitor.id });

  const results = await times(6, () => party.send("\r\n".repeat(499) + "x".repeat(1000)));
  assert.equal(results.filter((result) => result === "ok").length, 3);
  assert.equal(await party.sent(), 3);
  assert.equal((await party.mails()).length, 3);
});

test("only for a published party that is not over", async () => {
  const past = { startsAt: new Date(Date.now() - 7_200_000), endsAt: new Date(Date.now() - 3_600_000) };
  for (const values of [{ status: "draft" }, { status: "cancelled" }, past] as const) {
    const party = await newParty();
    await db.update(event).set(values).where(eq(event.id, party.event.id));
    assert.equal(await party.send(), "refused");
    assert.equal(await party.sent(), 0);
  }
});

test("nothing is sent after the cancellation, and accounts can go meanwhile", async () => {
  for (let round = 0; round < 10; round++) {
    const party = await newParty();
    const leaving = await newUser();
    await db.insert(attendance).values({ eventId: party.event.id, userId: leaving.id });
    const [result] = await Promise.all([party.send(), cancelEvent(party.event.id), deleteUser(leaving.id)]);
    const types = (await party.heard()).map(({ type }) => type);
    assert.equal(types.includes("event_message"), result === "ok");
    assert.ok(types.includes("event_cancelled"));
    assert.equal((await party.mails(leaving)).length, 0);
  }
});

test("the message outlives the account of the sender, not the organisation", async () => {
  const party = await newParty();
  const editor = await newUser();
  const { id: eventId } = party.event;
  await db.insert(eventMessage).values({ id: randomUUID(), eventId, senderId: editor.id, text: "Hoi" });
  assert.equal(await party.send(), "ok");
  await deleteUser(editor.id);
  assert.equal(await party.sent(), 2);
  await deleteOrganisation(party.organisation.id);
  assert.equal(await party.sent(), 0);
  assert.equal((await party.heard()).length, 0);
});

test("works for thousands of visitors", async () => {
  const party = await newParty();
  const prefix = `many-${party.event.slug}-`;
  const ids = Array.from({ length: 5000 }, (_, i) => `${prefix}${i}`);
  await db
    .insert(user)
    .values(ids.map((id) => ({ id, username: id, name: "Test", email: `${id}@example.com`, emailVerified: true })));
  await db.insert(attendance).values(ids.map((userId) => ({ eventId: party.event.id, userId })));
  const start = Date.now();
  assert.equal(await party.send("x".repeat(1000)), "ok");
  assert.ok(Date.now() - start < 10_000);
  assert.equal(await db.$count(mailOutbox, like(mailOutbox.to, `${prefix}%`)), 5000);
  assert.equal(await db.$count(notification, inArray(notification.userId, ids)), 5000);
});
