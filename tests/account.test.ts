import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import { setTimeout } from "node:timers/promises";
import { eq, getTableName, is, sql } from "drizzle-orm";
import { PgTable } from "drizzle-orm/pg-core";
import sharp from "sharp";
import { db } from "@/db";
import * as schema from "@/db/schema";
import { deleteOrganisation, deleteUser } from "@/lib/account";
import { cleanUp } from "@/lib/clean-up";
import { withinLimit } from "@/lib/rate-limit";
import { checkIn, claimTickets, getScanCount } from "@/lib/tickets";
import { readUpload, savePoster } from "@/lib/uploads";
import { newEvent, newFuif, newOrganisation, newType, newUser, times } from "./fixtures.ts";

const upload = async () =>
  (await savePoster(
    await sharp({ create: { width: 9, height: 9, channels: 3, background: "red" } })
      .png()
      .toBuffer(),
  ))!;

/** The tables with a row that mentions one of the values in any column, so a new table is checked too. */
async function tablesWith(...values: string[]) {
  const found: string[] = [];
  for (const table of Object.values(schema)) {
    if (!is(table, PgTable)) continue;
    const mentions = sql.join(
      values.map((value) => sql`strpos(${table}::text, ${value}) > 0`),
      sql` or `,
    );
    if (await db.$count(table, mentions)) found.push(getTableName(table));
  }
  return found.sort();
}

test("parallel attempts are counted one by one, until the window is over", async () => {
  const results = await times(30, () => withinLimit("test:parallel", 10, 60));
  assert.equal(results.filter(Boolean).length, 10);
  const attempt = () => withinLimit("test:window", 1, 0.3);
  assert.deepEqual([await attempt(), await attempt()], [true, false]);
  await setTimeout(400);
  assert.equal(await attempt(), true);
});

test("deleting an account leaves nothing of it behind", async () => {
  const { type, event, organisation, admin } = await newFuif(5);
  const image = await upload();
  const { id, email } = await newUser({ image });
  const friend = await newUser();
  const expiresAt = new Date(Date.now() + 3_600_000);
  const token = { id, userId: id, expiresAt };
  await claimTickets(type.id, id, 2);
  await db.insert(schema.session).values({ ...token, token: id });
  await db.insert(schema.account).values({ ...token, accountId: id, providerId: "credential" });
  await db.insert(schema.verification).values({ ...token, identifier: "reset", value: id });
  await db.insert(schema.member).values({ organisationId: organisation.id, userId: id, role: "scanner" });
  const invitation = { organisationId: organisation.id, role: "scanner", expiresAt } as const;
  await db.insert(schema.memberInvitation).values([
    { ...invitation, email },
    { ...invitation, email: "ander@example.com", invitedById: id },
  ]);
  const other = await newType(event.id, 5);
  await db.insert(schema.waitingList).values({ ticketTypeId: other.id, userId: id });
  await db.insert(schema.follower).values({ organisationId: organisation.id, userId: id });
  await db.insert(schema.eventLike).values({ eventId: event.id, userId: id });
  await db.insert(schema.attendance).values({ eventId: event.id, userId: id });
  await db.insert(schema.eventInvite).values({ eventId: event.id, senderId: id, recipientId: friend.id });
  await db.insert(schema.friendship).values({ requesterId: id, addresseeId: friend.id });
  await db.insert(schema.block).values({ blockerId: id, blockedId: admin.id });
  await db.insert(schema.eventMessage).values({ id: randomUUID(), eventId: event.id, senderId: id, text: "x" });
  await db.insert(schema.notification).values({ userId: friend.id, actorId: id, type: "friend_request" });
  await db.insert(schema.report).values([
    { reporterId: id, eventId: event.id, reason: "x" },
    { reporterId: friend.id, userId: id, reason: "x" },
  ]);
  await db.insert(schema.moderatorDecision).values({ moderatorId: id, decision: "report_resolved", target: "x" });
  await db.update(schema.organisation).set({ createdById: id }).where(eq(schema.organisation.id, organisation.id));
  // Of all tables only these have nothing to do with a user. A new table must be added above or here.
  const all = Object.values(schema)
    .filter((table) => is(table, PgTable))
    .map((table) => getTableName(table));
  // action_limit keeps the id in its keys until the next clean-up: by then it is a random id without a person behind it.
  const without = ["action_limit", "door_action", "event", "rate_limit", "ticket_type"];
  assert.deepEqual(await tablesWith(id, email), all.filter((name) => !without.includes(name)).sort());

  assert.deepEqual(await deleteUser(id), []);
  assert.deepEqual(await tablesWith(id, email), []);
  assert.equal(await readUpload(image), null);
  assert.equal(await db.$count(schema.report, eq(schema.report.eventId, event.id)), 1); // still needs a moderator
});

test("deleting an organisation takes its events, tickets and files along, and nothing else", async () => {
  const [logo, poster] = [await upload(), await upload()];
  const [admin, guest] = await times(2, () => newUser());
  const { id } = await newOrganisation({ [admin.id]: "admin" }, { logo });
  const event = await newEvent(id, { poster });
  const type = await newType(event.id, 5);
  await claimTickets(type.id, guest.id, 2);
  const other = await newFuif(5);
  await claimTickets(other.type.id, guest.id, 1);

  assert.equal(await deleteOrganisation(id, true), false); // approved meanwhile: a moderator can no longer refuse it
  assert.equal(await deleteOrganisation(id), true);
  assert.deepEqual(await tablesWith(id, event.id, type.id), []);
  assert.equal(await readUpload(logo), null);
  assert.equal(await readUpload(poster), null);
  assert.deepEqual(await tablesWith(guest.id), ["mail_outbox", "ticket", "user"]);
});

test("the place of a guest who is inside stays taken when they delete their account", async () => {
  const { type, event, admin } = await newFuif(2);
  const [guest, next] = await times(2, () => newUser());
  await claimTickets(type.id, guest.id, 2);
  const [inside, unused] = await db.select().from(schema.ticket).where(eq(schema.ticket.userId, guest.id));
  assert.equal((await checkIn(event.id, { code: inside.code }, admin.id)).status, "valid");
  await db.insert(schema.waitingList).values({ ticketTypeId: type.id, userId: next.id });

  assert.deepEqual(await deleteUser(guest.id), []);
  assert.deepEqual(await tablesWith(guest.id), []);
  assert.equal(await db.$count(schema.ticket, eq(schema.ticket.userId, next.id)), 1); // only the unused place
  assert.deepEqual(await getScanCount(event.id), { total: 2, scanned: 1, walkIns: 0, inside: 1 });
  const again = await checkIn(event.id, { code: inside.code }, admin.id);
  assert.deepEqual([again.status, "name" in again && again.name], ["already", undefined]);
  assert.equal((await checkIn(event.id, { code: unused.code }, admin.id)).status, "unknown");
});

test("the clean-up only takes what is past its period", async () => {
  const daysAgo = (days: number) => new Date(Date.now() - days * 24 * 3_600_000);
  const pending = { emailVerified: false };
  const [old, recent] = [await newUser({ ...pending, createdAt: daysAgo(8) }), await newUser(pending)];
  const member = await newUser({ createdAt: daysAgo(800) });
  const { id: organisationId } = await newOrganisation({ [member.id]: "admin" });
  const news = { userId: member.id, type: "organisation_approved" } as const;
  await db.insert(schema.notification).values([
    { ...news, createdAt: daysAgo(366) },
    { ...news, createdAt: daysAgo(364) },
  ]);
  for (const [name, expiresAt] of [
    ["old", daysAgo(1)],
    ["new", daysAgo(-1)],
  ] as const) {
    const id = `${name}-${member.id}`;
    await db.insert(schema.session).values({ id, token: id, userId: member.id, expiresAt });
    await db.insert(schema.verification).values({ id, identifier: member.id, value: id, expiresAt });
    await db.insert(schema.memberInvitation).values({ organisationId, email: id, role: "scanner", expiresAt });
  }
  await cleanUp();
  const left = (await db.select({ id: schema.user.id }).from(schema.user)).map(({ id }) => id);
  assert.deepEqual(
    [old, recent, member].map(({ id }) => left.includes(id)),
    [false, true, true],
  );
  assert.equal(await db.$count(schema.notification, eq(schema.notification.userId, member.id)), 1);
  assert.deepEqual(
    (await db.select().from(schema.session).where(eq(schema.session.userId, member.id))).map(({ id }) => id),
    [`new-${member.id}`],
  );
  assert.equal(await db.$count(schema.verification, eq(schema.verification.identifier, member.id)), 1);
  assert.equal(await db.$count(schema.memberInvitation, eq(schema.memberInvitation.organisationId, organisationId)), 1);
});
