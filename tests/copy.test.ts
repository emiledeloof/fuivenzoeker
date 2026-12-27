import assert from "node:assert/strict";
import { mkdtemp, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, test } from "node:test";
import { and, eq, ne } from "drizzle-orm";
import sharp from "sharp";
import { createEvent, deleteEvent, updateEvent } from "@/app/[locale]/organisaties/[slug]/beheer/fuiven/actions";
import { db } from "@/db";
import { event, ticketType } from "@/db/schema";
import { getTicketTypes } from "@/lib/tickets";
import { readUpload, savePoster } from "@/lib/uploads";
import { eventForm, form, newEvent, newFuif, newOrganisation, newUser } from "./fixtures.ts";
import { as } from "./next-stubs.ts";

// Its own directory: other tests save images at the same time.
const dir = await mkdtemp(path.join(tmpdir(), "uploads-"));
process.env.UPLOAD_DIR = dir;
after(() => rm(dir, { recursive: true }));

const picture = await sharp({ create: { width: 9, height: 9, channels: 3, background: "red" } })
  .png()
  .toBuffer();
const without = { ...eventForm, "remove-poster": "on" };

async function newSource(values: Partial<typeof event.$inferInsert> = {}) {
  const { admin, organisation, event: source } = await newFuif(5, 2);
  const poster = (await savePoster(picture))!;
  await db
    .update(event)
    .set({ poster, ...values })
    .where(eq(event.id, source.id));
  const copies = () =>
    db.query.event.findMany({ where: and(eq(event.organisationId, organisation.id), ne(event.id, source.id)) });
  return { admin, slug: organisation.slug, id: source.id, poster, copies };
}

test("a copy takes the ticket types along, without their sale times, and nothing of the past", async () => {
  const { admin, slug, id, copies } = await newSource({ status: "cancelled", remindedFor: "2026-01-01" });
  await db
    .update(ticketType)
    .set({ salesStartAt: new Date(), salesEndAt: new Date() })
    .where(eq(ticketType.eventId, id));
  await db.insert(ticketType).values({ eventId: id, name: "Alumni", capacity: 3, maxPerUser: 1 });

  assert.equal(await as(admin, () => createEvent(slug, form({ ...eventForm, copyOf: id }))), "ok");
  const [copy, ...others] = await copies();
  assert.equal(others.length, 0);
  assert.deepEqual([copy.status, copy.remindedFor], ["draft", null]);
  const types = await getTicketTypes(copy.id);
  assert.deepEqual(
    types.map(({ type }) => [type.name, type.capacity, type.maxPerUser, type.salesStartAt, type.salesEndAt]),
    [
      ["Standaard", 5, 2, null, null],
      ["Alumni", 3, 1, null, null],
    ],
  );
  assert.equal(await db.$count(ticketType, eq(ticketType.eventId, id)), 2);
});

test("each copy has a poster of its own, unless the organiser removes it", async () => {
  const { admin, slug, id, poster, copies } = await newSource({ status: "draft" });
  const files = async () => (await readdir(dir)).length;
  const before = await files();
  const copyOf = (values: Record<string, string>) =>
    as(admin, () => createEvent(slug, form({ ...values, copyOf: id })));

  assert.equal(await copyOf(without), "ok");
  assert.equal((await copies())[0].poster, null);
  assert.equal(await files(), before);

  await copyOf(eventForm);
  await copyOf(eventForm);
  const [first, second] = (await copies()).filter((copy) => copy.poster);
  assert.equal(new Set([poster, first.poster, second.poster]).size, 3);

  assert.equal(await as(admin, () => updateEvent(slug, first.id, form(without))), "ok");
  assert.equal(await readUpload(first.poster!), null);
  assert.ok(await readUpload(poster));
  assert.equal(await as(admin, () => deleteEvent(slug, id)), "ok");
  assert.equal(await readUpload(poster), null);
  assert.ok(await readUpload(second.poster!));
});

test("a party that is gone or of another organisation cannot be copied", async () => {
  const { admin, slug, id, copies } = await newSource({ status: "draft" });
  const { id: foreign } = await newEvent((await newOrganisation({ [(await newUser()).id]: "admin" })).id);
  await as(admin, () => deleteEvent(slug, id));
  const files = await readdir(dir);
  for (const copyOf of [id, foreign, "x", ""]) {
    assert.equal(await as(admin, () => createEvent(slug, form({ ...eventForm, copyOf }))), "refused", copyOf);
  }
  assert.deepEqual(await copies(), []);
  assert.deepEqual(await readdir(dir), files);
});
