import assert from "node:assert/strict";
import { test } from "node:test";
import { eq } from "drizzle-orm";
import {
  blockReportedUser,
  createReport,
  deleteReportedOrganisation,
  refuseOrganisation,
  resolveReport,
} from "@/app/[locale]/moderatie/actions";
import { db } from "@/db";
import { mailOutbox, moderatorDecision, organisation, report, session, user } from "@/db/schema";
import { getFriends } from "@/lib/friends";
import { claimTickets } from "@/lib/tickets";
import { friendship } from "@/db/schema";
import { form, newEvent, newFuif, newOrganisation, newUser, times } from "./fixtures.ts";
import { as } from "./next-stubs.ts";

const newReport = async (target: Pick<typeof report.$inferInsert, "userId" | "organisationId">) =>
  (
    await db
      .insert(report)
      .values({ ...target, reason: "x" })
      .returning()
  )[0];
const mailsTo = (email: string) => db.select().from(mailOutbox).where(eq(mailOutbox.to, email));
const decisionsBy = async (moderatorId: string) =>
  (await db.select().from(moderatorDecision).where(eq(moderatorDecision.moderatorId, moderatorId)))
    .map(({ decision, target }) => [decision, target])
    .sort();

test("blocking keeps the account, ends its sessions and hides it, also for the only admin of a group", async () => {
  const moderator = await newUser({ isModerator: true });
  const [target, friend] = await times(2, () => newUser());
  await newOrganisation({ [target.id]: "admin" });
  await db.insert(friendship).values({ requesterId: target.id, addresseeId: friend.id, acceptedAt: new Date() });
  await db.insert(session).values({ id: target.id, token: target.id, userId: target.id, expiresAt: new Date(4e12) });
  const { id } = await newReport({ userId: target.id });

  assert.equal(await as(friend, () => blockReportedUser(id)), "not found");
  assert.deepEqual(new Set(await times(3, () => as(moderator, () => blockReportedUser(id)))), new Set(["ok"]));
  const blocked = await db.query.user.findFirst({ where: eq(user.id, target.id) });
  assert.ok(blocked?.bannedAt);
  assert.equal(blocked.email, target.email);
  assert.equal(await db.$count(session, eq(session.userId, target.id)), 0);
  assert.deepEqual(await getFriends(friend.id), []);
  assert.equal(await as(friend, () => createReport({ userId: target.id }, form({ reason: "x" }))), "refused");
  assert.equal(await as(moderator, () => resolveReport(id)), "ok");
  assert.deepEqual(await decisionsBy(moderator.id), [
    ["report_resolved", id],
    ["user_blocked", target.id],
  ]);

  const other = await newReport({ userId: (await newUser({ isModerator: true })).id });
  assert.equal(await as(moderator, () => blockReportedUser(other.id)), "refused");
});

test("ticket holders of upcoming parties get a mail before a moderator deletes the organisation", async () => {
  const moderator = await newUser({ isModerator: true });
  const { organisation: group, type } = await newFuif(5);
  const guest = await newUser();
  await newEvent(group.id, { status: "draft", title: "Concept" });
  await claimTickets(type.id, guest.id, 1);
  const { id } = await newReport({ organisationId: group.id });

  assert.equal(await as(moderator, () => deleteReportedOrganisation(id)), "ok");
  assert.equal(await db.$count(organisation, eq(organisation.id, group.id)), 0);
  const subjects = (await mailsTo(guest.email)).map(({ subject }) => subject).sort();
  assert.deepEqual(subjects, ["Geannuleerd: Winterfuif", "Je tickets voor Winterfuif"]);
  assert.deepEqual(await decisionsBy(moderator.id), [["organisation_deleted", group.slug]]);
});

test("whoever created a refused organisation gets the reason once", async () => {
  const moderator = await newUser({ isModerator: true });
  const creator = await newUser();
  const { id } = await newOrganisation({ [creator.id]: "admin" }, { approvedAt: null, createdById: creator.id });
  const refuse = () => as(moderator, () => refuseOrganisation(id, form({ reason: "Bestaat al" })));
  assert.deepEqual((await times(2, refuse)).sort(), ["ok", "refused"]);
  const mails = await mailsTo(creator.email);
  assert.equal(mails.length, 1);
  assert.match(mails[0].text, /Bestaat al/);
});
