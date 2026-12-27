import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import { and, eq, isNull, like, ne, notLike } from "drizzle-orm";
import { saveProfile } from "@/app/[locale]/instellingen/actions";
import { createReport, decideHeldMessage, resolveReport } from "@/app/[locale]/moderatie/actions";
import { createOrganisation } from "@/app/[locale]/organisaties/actions";
import { updateOrganisation } from "@/app/[locale]/organisaties/[slug]/beheer/actions";
import { createEvent, updateEvent } from "@/app/[locale]/organisaties/[slug]/beheer/fuiven/actions";
import { sendEventMessage } from "@/app/[locale]/organisaties/[slug]/beheer/fuiven/[id]/berichten/actions";
import { db } from "@/db";
import {
  actionLimit,
  attendance,
  event,
  eventMessage,
  mailOutbox,
  moderatorDecision,
  notification,
  organisation,
  report,
  user,
} from "@/db/schema";
import { deleteUser, exportUser } from "@/lib/account";
import { cancelEvent } from "@/lib/events";
import { wordList } from "@/lib/word-list";
import { eventForm, form, newEvent, newFuif, newOrganisation, newUser, times } from "./fixtures.ts";
import { as } from "./next-stubs.ts";

const [bad, worse] = wordList;
type Kind = "userId" | "eventId" | "organisationId";
const flags = (kind: Kind, id: string) =>
  db
    .select()
    .from(report)
    .where(and(eq(report[kind], id), eq(report.automatic, true), isNull(report.resolvedAt)));
// Other tests make organisations meanwhile, and moderators get a mail about those too.
const mailsTo = (email: string) =>
  db
    .select()
    .from(mailOutbox)
    .where(and(eq(mailOutbox.to, email), notLike(mailOutbox.subject, "Nieuwe %")));

test("a party is flagged once it is published, and again only when a listed text changed", async () => {
  const moderator = await newUser({ isModerator: true });
  const admin = await newUser();
  const { id: organisationId, slug } = await newOrganisation({ [admin.id]: "admin" });
  const { id } = await newEvent(organisationId, { status: "draft" });
  const save = (values: object) =>
    as(admin, () => updateEvent(slug, id, form({ ...eventForm, transport: `Bus ${bad}`, ...values })));
  const open = () => flags("eventId", id);

  assert.equal(await save({}), "ok");
  assert.equal((await open()).length, 0);
  assert.equal(await save({ publish: "1" }), "ok");
  const [first] = await open();
  assert.equal(first.reason, `Bus ${bad}`);
  assert.equal(await as(moderator, () => resolveReport(first.id)), "ok");
  await save({ title: "Zomerfuif" });
  assert.equal((await open()).length, 0);

  await times(3, () => save({ title: `Fuif ${worse}` }));
  const [second, ...more] = await open();
  assert.equal(more.length, 0);
  assert.equal(second.reason, `Fuif ${worse}\nBus ${bad}`);
  // Another text replaces the flag, so a moderator who still sees the old one cannot close it.
  await save({ title: `Feest ${worse}` });
  const [third, ...others] = await open();
  assert.equal(others.length, 0);
  assert.notEqual(third.id, second.id);
  assert.deepEqual(third.createdAt, second.createdAt);
  assert.equal(await as(moderator, () => resolveReport(second.id)), "refused");
  assert.equal((await db.query.event.findFirst({ where: eq(event.id, id) }))?.status, "published");

  assert.equal(await as(admin, () => createEvent(slug, form({ ...eventForm, title: bad, publish: "1" }))), "ok");
  const [created] = await db.select().from(event).where(eq(event.title, bad));
  assert.equal((await flags("eventId", created.id)).length, 1);
  // A copy is a new party, also when a moderator found the first one fine.
  await db.update(report).set({ resolvedAt: new Date() }).where(eq(report.eventId, created.id));
  const copy = form({ ...eventForm, title: bad, publish: "1", copyOf: created.id });
  assert.equal(await as(admin, () => createEvent(slug, copy)), "ok");
  const [copied] = await db
    .select()
    .from(event)
    .where(and(eq(event.title, bad), ne(event.id, created.id)));
  assert.equal((await flags("eventId", copied.id)).length, 1);
});

test("names of people and organisations are flagged when they are saved, and go with the account", async () => {
  const admin = await newUser();
  const name = `Groep ${bad}`;
  assert.equal(await as(admin, () => createOrganisation(form({ name, description: "", proof: "x" }))), "ok");
  const [group] = await db.select().from(organisation).where(eq(organisation.createdById, admin.id));
  const [flag] = await flags("organisationId", group.id);
  assert.equal(flag.reason, name);
  await db.update(report).set({ resolvedAt: new Date() }).where(eq(report.id, flag.id));
  const rename = (values: object) => as(admin, () => updateOrganisation(group.slug, form({ name, ...values })));
  await rename({ description: "Hallo" });
  assert.equal((await flags("organisationId", group.id)).length, 0);
  await rename({ description: worse });
  assert.equal((await flags("organisationId", group.id)).length, 1);

  const person = await newUser();
  assert.equal(await saveAs(person, "Test"), 0);
  assert.equal(await saveAs(person, `Test ${bad}`), 1);
  assert.equal((await exportUser(person.id)).textsFoundAutomatically[0].text, `Test ${bad}`);
  await deleteUser(person.id);
  assert.equal((await flags("userId", person.id)).length, 0);
});
async function saveAs(person: typeof user.$inferSelect, name: string) {
  assert.equal(await as(person, () => saveProfile({}, form({ name }))), "ok");
  return (await flags("userId", person.id)).length;
}

/** A party with one visitor and a message that waits. */
async function newHeld() {
  const party = await newFuif(5);
  const moderator = await newUser({ isModerator: true });
  const visitor = await newUser();
  await db.insert(attendance).values({ eventId: party.event.id, userId: visitor.id });
  const id = randomUUID();
  const send = (text = `Hoi ${bad}`, messageId: string = id) =>
    as(party.admin, () => sendEventMessage(party.organisation.slug, party.event.id, form({ id: messageId, text })));
  assert.equal(await send(), "ok");
  const decide = (state: "sent" | "refused", by = moderator) => as(by, () => decideHeldMessage(id, state));
  const state = async () => (await db.query.eventMessage.findFirst({ where: eq(eventMessage.id, id) }))?.state;
  const heard = async (by = visitor) =>
    (await db.$count(notification, eq(notification.userId, by.id))) + (await mailsTo(by.email)).length;
  return { ...party, id, moderator, visitor, send, decide, state, heard };
}

test("a listed message reaches nobody until one of two moderators sends it, once", async () => {
  const held = await newHeld();
  assert.equal(await held.send(), "ok"); // the same form again
  assert.equal(await held.heard(), 0);
  const [mail, ...more] = await mailsTo(held.moderator.email);
  assert.equal(more.length, 0);
  assert.ok(!mail.text.includes(bad) && mail.text.includes("/moderatie"));

  const [late, second] = [await newUser(), await newUser({ isModerator: true })];
  await db.update(attendance).set({ userId: late.id }).where(eq(attendance.userId, held.visitor.id));
  assert.equal(await held.decide("sent", held.admin), "not found");
  const results = await Promise.all([
    held.decide("sent"),
    held.decide("sent", second),
    held.decide("sent"),
    held.decide("sent", second),
  ]);
  assert.deepEqual(results.sort(), ["ok", "refused", "refused", "refused"]);
  assert.equal(await held.heard(late), 2);
  assert.equal(await held.heard(), 0);
  assert.equal(await db.$count(moderatorDecision, eq(moderatorDecision.target, held.id)), 1);

  // The held one counted when it was written, not when it was sent.
  assert.deepEqual([await held.send("a", randomUUID()), await held.send("b", randomUUID())], ["ok", "ok"]);
  assert.equal(await held.send("c", randomUUID()), "refused");
});

test("sending and refusing at the same moment has one outcome", async () => {
  for (let round = 0; round < 5; round++) {
    const held = await newHeld();
    const results = await Promise.all([held.decide("sent"), held.decide("refused")]);
    assert.deepEqual([...results].sort(), ["ok", "refused"]);
    assert.equal(await held.state(), results[0] === "ok" ? "sent" : "refused");
    assert.equal(await held.heard(), results[0] === "ok" ? 2 : 0);
  }
});

test("a message for a party that is cancelled can only be refused", async () => {
  const held = await newHeld();
  await cancelEvent(held.event.id);
  const before = await held.heard();
  assert.equal(await held.decide("sent"), "refused");
  assert.equal(await held.state(), "waiting");
  assert.equal(await held.decide("refused"), "ok");
  assert.equal(await held.state(), "refused");
  assert.equal(await held.heard(), before);
});

test("moderators get one mail per reported target, within a limit, and every report is stored", async () => {
  const limit = like(actionLimit.key, "report-mail:%");
  await db.delete(actionLimit).where(limit);
  const moderator = await newUser({ isModerator: true, locale: "en" });
  const target = await newUser();
  const reporters = await times(5, () => newUser());
  const send = (reporter: typeof target, userId: string) =>
    as(reporter, () => createReport({ userId }, form({ reason: "x" })));
  assert.deepEqual(new Set(await Promise.all(reporters.map((r) => send(r, target.id)))), new Set(["ok"]));
  assert.deepEqual((await times(3, () => send(moderator, target.id))).sort(), ["ok", "refused", "refused"]);
  const reported = async () => (await mailsTo(moderator.email)).filter(({ subject }) => subject === "New report");
  const [mail, ...more] = await reported();
  assert.equal(more.length, 0);
  assert.ok(!reporters.some(({ username }) => mail.text.includes(username)));

  await db.update(actionLimit).set({ count: 10 }).where(limit);
  const other = await newUser();
  assert.equal(await send(reporters[0], other.id), "ok");
  assert.equal(await db.$count(report, eq(report.userId, other.id)), 1);
  assert.equal((await reported()).length, 1);
});
