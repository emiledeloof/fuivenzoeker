"use server";

import { randomBytes } from "node:crypto";
import { eq } from "drizzle-orm";
import { getTranslations } from "next-intl/server";
import { after } from "next/server";
import type { ActionState } from "@/components/action-form";
import { db } from "@/db";
import { member, organisation, user as userTable } from "@/db/schema";
import { localePath } from "@/i18n/locales";
import { localeRedirect } from "@/i18n/redirect";
import { requireUser } from "@/lib/auth";
import { sendMail } from "@/lib/mail";
import { parseText, slugify } from "@/lib/validation";
import { withinLimit } from "@/lib/rate-limit";
import { saveAvatar } from "@/lib/uploads";
import { parseOrganisation, saveImage } from "./form-values";

export async function createOrganisation(form: FormData): Promise<ActionState> {
  const user = await requireUser();
  const t = await getTranslations("errors");
  const { values, error } = parseOrganisation(form);
  if (!values) return { error: t(error) };
  const proof = parseText(form.get("proof"), 200);
  if (!proof) return { error: t("proof") };
  if (!(await withinLimit(`create-organisation:${user.id}`, 5, 3600))) {
    return { error: t("tooManyOrganisations") };
  }
  const { image: logo, error: imageError } = await saveImage(form.get("logo"), saveAvatar, user.id);
  if (imageError) return { error: t(imageError) };

  const base = slugify(values.name) || "organisatie";
  const slug = await db.transaction(async (tx) => {
    const insert = (slug: string) =>
      tx
        .insert(organisation)
        .values({ ...values, logo, slug, proof, createdById: user.id })
        .onConflictDoNothing()
        .returning();
    // "nieuw" is the page with this form.
    let [created] = base === "nieuw" ? [] : await insert(base);
    if (!created) [created] = await insert(`${base}-${randomBytes(3).toString("hex")}`);
    await tx.insert(member).values({ organisationId: created.id, userId: user.id, role: "admin" });
    return created.slug;
  });
  after(async () => {
    const moderators = await db
      .select({ email: userTable.email, locale: userTable.locale })
      .from(userTable)
      .where(eq(userTable.isModerator, true));
    for (const { email, locale } of moderators) {
      const mail = await getTranslations({ locale, namespace: "mail" });
      await sendMail(
        email,
        mail("waitingSubject", { organisation: values.name }),
        mail("waitingBody", {
          organisation: values.name,
          url: process.env.BETTER_AUTH_URL + localePath(locale, "/moderatie"),
        }),
      ).catch((error) => console.error("Sending mail failed", error));
    }
  });
  return localeRedirect(`/organisaties/${slug}/beheer`);
}
