import assert from "node:assert/strict";
import { test } from "node:test";
import { and, eq } from "drizzle-orm";
import nodemailer from "nodemailer";
import { setFollow } from "@/app/[locale]/organisaties/actions";
import { updateOrganisation } from "@/app/[locale]/organisaties/[slug]/beheer/actions";
import { createEvent, updateEvent } from "@/app/[locale]/organisaties/[slug]/beheer/fuiven/actions";
import { db } from "@/db";
import { follower, notification, organisation } from "@/db/schema";
import { eventForm, form, newEvent, newOrganisation, newUser, times } from "./fixtures.ts";
import { as, runBackground } from "./next-stubs.ts";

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

test("moderators hear about a new name of an approved organisation only", async (t) => {
  type Mail = { to: string; subject: string; text: string };
  const sent: Mail[] = [];
  const transport = { sendMail: async (mail: Mail) => void sent.push(mail) };
  t.mock.method(nodemailer, "createTransport", () => transport as never);

  const [admin, dutch, english] = [
    await newUser(),
    await newUser({ isModerator: true }),
    await newUser({ isModerator: true, locale: "en" }),
  ];
  const { id, slug } = await newOrganisation({ [admin.id]: "admin" }, { name: "Oud", approvedAt: null });
  /** Saves the details a few times at once; the mails to these two moderators, as other tests make some too. */
  const save = async (name: string, description = "") => {
    sent.length = 0;
    const results = await times(4, () => as(admin, () => updateOrganisation(slug, form({ name, description }))));
    assert.deepEqual(new Set(results), new Set(["ok"]));
    await runBackground();
    return sent.filter(({ to }) => [dutch.email, english.email].includes(to));
  };

  assert.deepEqual(await save("Wachtend"), []);
  await db.update(organisation).set({ approvedAt: new Date() }).where(eq(organisation.id, id));
  assert.deepEqual(await save("Wachtend", "Andere tekst"), []);

  const mails = await save("Nieuw");
  assert.deepEqual(mails.map(({ to }) => to).sort(), [dutch.email, english.email].sort());
  for (const { to, subject, text } of mails) {
    assert.match(subject, /^renamedSubject.*"Nieuw"/);
    assert.match(text, /"organisation":"Nieuw","previous":"Wachtend"/);
    assert.equal(text.includes(`/en/organisaties/${slug}"`), to === english.email);
  }
  assert.ok((await db.query.organisation.findFirst({ where: eq(organisation.id, id) }))?.approvedAt);
});
