"use server";

import { eq } from "drizzle-orm";
import { getTranslations } from "next-intl/server";
import { refresh } from "next/cache";
import { db } from "@/db";
import { user } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { parseName } from "@/lib/profile";
import { deleteUpload, saveAvatar } from "@/lib/uploads";

export type SaveState = { error?: string; saved?: boolean };

export async function saveProfile(_previous: SaveState, form: FormData): Promise<SaveState> {
  const currentUser = await requireUser();
  const t = await getTranslations("errors");

  const name = parseName(form.get("name"));
  if (!name) return { error: t("name") };

  const photo = form.get("photo");
  let image: string | undefined;
  if (photo instanceof File && photo.size > 0) {
    const saved = await saveAvatar(Buffer.from(await photo.arrayBuffer()));
    if (!saved) return { error: t("photo") };
    image = saved;
  }

  await db
    .update(user)
    .set({ name, isPublic: form.get("isPublic") === "on", image }) // undefined keeps the current photo
    .where(eq(user.id, currentUser.id));

  if (image && currentUser.image) await deleteUpload(currentUser.image);
  refresh();
  return { saved: true };
}
