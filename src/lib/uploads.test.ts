import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, test } from "node:test";
import sharp from "sharp";
import { deleteUploads, readUpload, saveAvatar, savePoster } from "./uploads.ts";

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

  await deleteUploads(name);
  assert.equal(await readUpload(name), null);
});

test("other files and path tricks are refused", async () => {
  assert.equal(await saveAvatar(Buffer.from("<script>")), null);
  assert.equal(await readUpload("../../etc/passwd"), null);
});

test("only the content decides whether it is an image we accept", async () => {
  const photo = sharp({ create: { width: 90, height: 60, channels: 3, background: "red" } });
  for (const image of [await photo.clone().png().toBuffer(), await photo.clone().webp().toBuffer()]) {
    assert.ok(await saveAvatar(image));
  }
  assert.equal(await saveAvatar(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="9" height="9"/>')), null);
  // A GIF header is enough: its loader is off.
  assert.equal(await saveAvatar(Buffer.from("R0lGODlhAQABAAAAACwAAAAAAQABAAACAkQBADs=", "base64")), null);
});

test("a large phone photo is turned upright and a bigger one than any phone makes is refused", async () => {
  const photo = (width: number, height: number) =>
    sharp({ create: { width, height, channels: 3, background: "red" } })
      .withMetadata({ orientation: 6 })
      .jpeg()
      .toBuffer();
  const name = await savePoster(await photo(8160, 6120));
  const saved = await sharp((await readUpload(name!))!).metadata();
  assert.deepEqual([saved.width, saved.height], [1200, 1600]);
  assert.equal(await savePoster(await photo(10_000, 7000)), null);
});
