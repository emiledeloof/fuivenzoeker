import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, test } from "node:test";
import sharp from "sharp";
import { deleteUpload, readUpload, saveAvatar } from "./uploads.ts";

const dir = await mkdtemp(path.join(tmpdir(), "uploads-"));
process.env.UPLOAD_DIR = dir;
after(() => rm(dir, { recursive: true }));

test("avatars become square webp files without EXIF data", async () => {
  const photo = await sharp({ create: { width: 900, height: 600, channels: 3, background: "red" } })
    .withExif({ IFD0: { Copyright: "secret" } })
    .jpeg()
    .toBuffer();
  assert.ok((await sharp(photo).metadata()).exif);

  const name = await saveAvatar(photo);
  assert.ok(name);
  const saved = await sharp((await readUpload(name))!).metadata();
  assert.deepEqual([saved.format, saved.width, saved.height, saved.exif], ["webp", 512, 512, undefined]);

  await deleteUpload(name);
  assert.equal(await readUpload(name), null);
});

test("other files and path tricks are refused", async () => {
  assert.equal(await saveAvatar(Buffer.from("<script>")), null);
  assert.equal(await readUpload("../../etc/passwd"), null);
});
