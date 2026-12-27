import assert from "node:assert/strict";
import { test } from "node:test";
import { and, eq, inArray, like } from "drizzle-orm";
import { setFollow } from "@/app/[locale]/organisaties/actions";
import { updateOrganisation } from "@/app/[locale]/organisaties/[slug]/beheer/actions";
import { createEvent, updateEvent } from "@/app/[locale]/organisaties/[slug]/beheer/fuiven/actions";
import { db } from "@/db";
import { follower, mailOutbox, notification, organisation } from "@/db/schema";
import { eventForm, form, newEvent, newOrganisation, newUser, times } from "./fixtures.ts";
import { as } from "./next-stubs.ts";

const publishForm = { ...eventForm, publish: "1" };

/** Who was told about a new party of the organisation, once for each notification. */
const told = async (organisationId: string) =>
  (
    await db
      .select({ userId: notification.userId })
      .from(notification)
      .where(and(eq(notification.organisationId, organisationId), eq(notification.type, "event_published")))
  )
    .map(({ userId }) => userId)
    .sort();

test("followers hear once about a party, however often and by whomever it is published", async () => {
  const [admin, editor, a, b] = await times(4, () => newUser());
  const { id, slug } = await newOrganisation({ [admin.id]: "admin", [editor.id]: "editor" });
  for (const user of [a, b]) {
    const results = await times(4, () => as(user, () => setFollow(id, true)));
    assert.deepEqual(new Set(results), new Set(["ok"]));
  }
  assert.equal(await db.$count(follower, eq(follower.organisationId, id)), 2);

  const draft = await newEvent(id, { status: "draft" });
  assert.equal(await as(admin, () => updateEvent(slug, draft.id, form(eventForm))), "ok");
  assert.deepEqual(await told(id), []);

  const publish = (user: typeof admin) => as(user, () => updateEvent(slug, draft.id, form(publishForm)));
  assert.deepEqual(new Set(await times(8, (i) => publish(i % 2 ? admin : editor))), new Set(["ok"]));
  const both = [a.id, b.id].sort();
  assert.deepEqual(await told(id), both);

  assert.equal(await as(admin, () => updateEvent(slug, draft.id, form(eventForm))), "ok");
  assert.equal(await publish(admin), "ok");
  assert.deepEqual(await told(id), both);
});

test("whoever stops following hears nothing about the next party", async () => {
  const [admin, stays, stops] = await times(3, () => newUser());
  const { id, slug } = await newOrganisation({ [admin.id]: "admin" });
  for (const user of [stays, stops]) await as(user, () => setFollow(id, true));
  assert.equal(await as(stops, () => setFollow(id, false)), "ok");
  assert.equal(await as(admin, () => createEvent(slug, form(publishForm))), "ok");
  assert.deepEqual(await told(id), [stays.id]);
});

test("an organisation that waits for approval cannot be followed", async () => {
  const [admin, visitor] = await times(2, () => newUser());
  const { id } = await newOrganisation({ [admin.id]: "admin" }, { approvedAt: null });
  assert.equal(await as(visitor, () => setFollow(id, true)), "not found");
  assert.equal(await db.$count(follower, eq(follower.organisationId, id)), 0);
});

test("moderators hear about a new name of an approved organisation only", async () => {
  const [admin, dutch, english] = [
    await newUser(),
    await newUser({ isModerator: true }),
    await newUser({ isModerator: true, locale: "en" }),
  ];
  const { id, slug } = await newOrganisation({ [admin.id]: "admin" }, { name: "Oud", approvedAt: null });
  const mailsAbout = (name: string) =>
    db
      .select()
      .from(mailOutbox)
      .where(and(inArray(mailOutbox.to, [dutch.email, english.email]), like(mailOutbox.subject, `%${name}`)));
  const save = (name: string, description = "") =>
    as(admin, () => updateOrganisation(slug, form({ name, description })));
  const saveAtOnce = async (name: string, description?: string) =>
    assert.deepEqual(new Set(await times(4, () => save(name, description))), new Set(["ok"]));

  await saveAtOnce("Wachtend");
  await db.update(organisation).set({ approvedAt: new Date() }).where(eq(organisation.id, id));
  await saveAtOnce("Wachtend", "Andere tekst");
  assert.deepEqual(await mailsAbout("Wachtend"), []);

  await saveAtOnce("Nieuw");
  const mails = await mailsAbout("Nieuw");
  assert.deepEqual(mails.map(({ to }) => to).sort(), [dutch.email, english.email].sort());
  for (const { to, text } of mails) {
    assert.match(text, /: Wachtend\n.*: Nieuw\n/);
    assert.equal(text.includes(`/en/organisaties/${slug}`), to === english.email);
  }
  assert.ok((await db.query.organisation.findFirst({ where: eq(organisation.id, id) }))?.approvedAt);
});

test("the sixth new name within the hour is refused, other changes are not", async () => {
  const admin = await newUser();
  const { id, slug } = await newOrganisation({ [admin.id]: "admin" });
  const save = (name: string, description = "") =>
    as(admin, () => updateOrganisation(slug, form({ name, description })));
  for (const name of ["A", "B", "C", "D", "E"]) assert.equal(await save(name), "ok");
  assert.equal(await save("F"), "refused");
  assert.equal(await save("E", "Andere tekst"), "ok");
  assert.equal((await db.query.organisation.findFirst({ where: eq(organisation.id, id) }))?.name, "E");
});
