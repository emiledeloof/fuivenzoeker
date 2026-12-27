import { randomUUID } from "node:crypto";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import sharp, { type ResizeOptions } from "sharp";

// By content, whatever the file is called. Other formats, SVG above all, can take minutes to draw.
sharp.block({ operation: ["VipsForeignLoad"] });
sharp.unblock({ operation: ["VipsForeignLoadJpeg", "VipsForeignLoadPng", "VipsForeignLoadWebp"] });

const MAX_PIXELS = 65_000_000; // above what phones make by default

const FILE_NAME = /^[0-9a-f-]{36}\.webp$/;

function filePath(name: string) {
  if (!FILE_NAME.test(name)) throw new Error("Invalid upload name");
  return path.join(/* turbopackIgnore: true */ process.env.UPLOAD_DIR!, name);
}

/** Square, for profile photos and organisation logos. Null when the input is not a usable image. */
export const saveAvatar = (input: Buffer) => save(input, { width: 512, height: 512, fit: "cover" });

/** Keeps its proportions. Null when the input is not a usable image. */
export const savePoster = (input: Buffer) =>
  save(input, { width: 1600, height: 1600, fit: "inside", withoutEnlargement: true });

async function save(input: Buffer, size: ResizeOptions) {
  let output: Buffer;
  try {
    // Re-encoding drops EXIF data, which can hold the GPS position of the photo.
    output = await sharp(input, { limitInputPixels: MAX_PIXELS })
      .rotate()
      .resize(size)
      .timeout({ seconds: 10 })
      .webp()
      .toBuffer();
  } catch {
    return null;
  }
  return store(output);
}

async function store(output: Buffer) {
  const name = `${randomUUID()}.webp`;
  await mkdir(process.env.UPLOAD_DIR!, { recursive: true });
  await writeFile(filePath(name), output);
  return name;
}

/** The same image as a file of its own. Null when the file is gone. */
export async function copyUpload(name: string) {
  const content = await readUpload(name);
  return content && store(content);
}

export async function readUpload(name: string) {
  if (!FILE_NAME.test(name)) return null;
  return readFile(filePath(name)).catch((error: NodeJS.ErrnoException) => {
    if (error.code === "ENOENT") return null;
    throw error;
  });
}

/** For files that no row mentions any more, so one that will not go must not turn the change into an error. */
export async function deleteUploads(...names: (string | null | undefined)[]) {
  for (const name of names) {
    if (!name) continue;
    await rm(filePath(name), { force: true }).catch((error) => console.error("Deleting upload failed", name, error));
  }
}
