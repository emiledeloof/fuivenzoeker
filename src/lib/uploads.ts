import { randomUUID } from "node:crypto";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import sharp, { type ResizeOptions } from "sharp";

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
    output = await sharp(input).rotate().resize(size).webp().toBuffer();
  } catch {
    return null;
  }
  const name = `${randomUUID()}.webp`;
  await mkdir(process.env.UPLOAD_DIR!, { recursive: true });
  await writeFile(filePath(name), output);
  return name;
}

export async function readUpload(name: string) {
  if (!FILE_NAME.test(name)) return null;
  return readFile(filePath(name)).catch((error: NodeJS.ErrnoException) => {
    if (error.code === "ENOENT") return null;
    throw error;
  });
}

export const deleteUpload = (name: string) => rm(filePath(name), { force: true });
