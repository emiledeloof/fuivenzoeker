"use server";

import { getTranslations } from "next-intl/server";
import { randomBytes } from "node:crypto";
import type { ActionState } from "@/components/action-form";
import { db } from "@/db";
import { member, organisation } from "@/db/schema";
import { localeRedirect } from "@/i18n/redirect";
import { requireUser } from "@/lib/auth";
import { slugify } from "@/lib/validation";
import { withinLimit } from "@/lib/rate-limit";
import { saveAvatar } from "@/lib/uploads";
import { parseOrganisation, saveImage } from "./form-values";

export async function createOrganisation(form: FormData): Promise<ActionState> {
  const user = await requireUser();
  const t = await getTranslations("errors");
  const { values, error } = parseOrganisation(form);
  if (!values) return { error: t(error) };
  if (!withinLimit(`create-organisation:${user.id}`, 5, 3600)) {
    return { error: t("tooManyOrganisations") };
  }
  const logo = await saveImage(form.get("logo"), saveAvatar);
  if (logo === null) return { error: t("image") };

  const base = slugify(values.name) || "organisatie";
  const slug = await db.transaction(async (tx) => {
    const insert = (slug: string) =>
      tx.insert(organisation).values({ ...values, logo, slug }).onConflictDoNothing().returning();
    // "nieuw" is the page with this form.
    let [created] = base === "nieuw" ? [] : await insert(base);
    if (!created) [created] = await insert(`${base}-${randomBytes(3).toString("hex")}`);
    await tx.insert(member).values({ organisationId: created.id, userId: user.id, role: "admin" });
    return created.slug;
  });
  return localeRedirect(`/organisaties/${slug}/beheer`);
}
