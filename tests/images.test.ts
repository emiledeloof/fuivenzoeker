import assert from "node:assert/strict";
import { mkdtemp, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, test } from "node:test";
import { eq } from "drizzle-orm";
import sharp from "sharp";
import { saveProfile } from "@/app/[locale]/instellingen/actions";
import { storeImage } from "@/app/[locale]/organisaties/form-values";
import { updateOrganisation } from "@/app/[locale]/organisaties/[slug]/beheer/actions";
import { updateEvent } from "@/app/[locale]/organisaties/[slug]/beheer/fuiven/actions";
import { db } from "@/db";
import { event, organisation, user } from "@/db/schema";
import { readUpload, savePoster } from "@/lib/uploads";
import { eventForm, form, newFuif, times } from "./fixtures.ts";
import { as } from "./next-stubs.ts";

// Its own directory: other tests save images at the same time.
const dir = await mkdtemp(path.join(tmpdir(), "uploads-"));
process.env.UPLOAD_DIR = dir;
after(() => rm(dir, { recursive: true }));

const picture = await sharp({ create: { width: 9, height: 9, channels: 3, background: "red" } })
  .png()
  .toBuffer();
const withFile = (values: Record<string, string>, field: string) => {
  const data = form(values);
  data.set(field, new File([new Uint8Array(picture)], "x.png"));
  return data;
};

test("a photo, logo and poster can be replaced and removed, and no file stays behind", async () => {
  const { admin, organisation: group, event: party } = await newFuif(5);
  const { id } = party;
  const details = { name: "Chiro", description: "" };
  const cases = [
    {
      field: "photo",
      save: (data: FormData) => saveProfile({}, data),
      values: { name: "Test" },
      current: async () => (await db.query.user.findFirst({ where: eq(user.id, admin.id) }))!.image,
    },
    {
      field: "logo",
      save: (data: FormData) => updateOrganisation(group.slug, data),
      values: details,
      current: async () => (await db.query.organisation.findFirst({ where: eq(organisation.id, group.id) }))!.logo,
    },
    {
      field: "poster",
      save: (data: FormData) => updateEvent(group.slug, id, data),
      values: eventForm,
      current: async () => (await db.query.event.findFirst({ where: eq(event.id, id) }))!.poster,
    },
  ];
  for (const { field, save, values, current } of cases) {
    // At the same moment, all of them having read the page before the others saved.
    const results = await times(4, () => as(admin, () => save(withFile(values, field))));
    assert.deepEqual(new Set(results), new Set(["ok"]), field);
    const name = (await current())!;
    assert.ok(await readUpload(name), field);
    assert.deepEqual(await readdir(dir), [name], field);

    assert.equal(await as(admin, () => save(form(values))), "ok");
    assert.equal(await current(), name, field);
    assert.equal(await as(admin, () => save(form({ ...values, [`remove-${field}`]: "on" }))), "ok");
    assert.equal(await current(), null, field);
    assert.equal(await readUpload(name), null, field);
  }
});

test("a new image goes again when storing it fails", async () => {
  const name = (await savePoster(picture))!;
  await assert.rejects(storeImage(name, () => Promise.reject(new Error("no database"))));
  assert.equal(await readUpload(name), null);
});
