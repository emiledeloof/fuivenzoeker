"use server";

import { eq } from "drizzle-orm";
import { getTranslations } from "next-intl/server";
import { refresh } from "next/cache";
import { db } from "@/db";
import { user } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { flagTexts } from "@/lib/flags";
import { parseName } from "@/lib/profile";
import { deleteUploads, saveAvatar } from "@/lib/uploads";
import { saveImage, storeImage } from "../organisaties/form-values";

export type SaveState = { error?: string; saved?: boolean };

export async function saveProfile(_previous: SaveState, form: FormData): Promise<SaveState> {
  const currentUser = await requireUser();
  const t = await getTranslations("errors");

  const name = parseName(form.get("name"));
  if (!name) return { error: t("name") };

  const { image, error } = await saveImage(form, "photo", saveAvatar, currentUser.id);
  if (error) return { error: t(error) };

  const before = await storeImage(image, () =>
    db.transaction(async (tx) => {
      // Locked, so that two changes at the same moment each see the photo they replace.
      const [locked] = await tx.select().from(user).where(eq(user.id, currentUser.id)).for("no key update");
      await tx
        .update(user)
        .set({ name, isPublic: form.get("isPublic") === "on", image }) // undefined keeps the current photo
        .where(eq(user.id, currentUser.id));
      if (locked) await flagTexts(tx, { userId: locked.id }, [locked.username, name], [locked.username, locked.name]);
      return locked;
    }),
  );
  if (image !== undefined) await deleteUploads(before?.image);
  refresh();
  return { saved: true };
}
