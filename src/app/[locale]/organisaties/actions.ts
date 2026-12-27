"use server";

import { randomBytes } from "node:crypto";
import { and, eq, isNotNull } from "drizzle-orm";
import { getTranslations } from "next-intl/server";
import { refresh } from "next/cache";
import { notFound } from "next/navigation";
import type { ActionState } from "@/components/action-form";
import { db } from "@/db";
import { follower, member, organisation } from "@/db/schema";
import { localeRedirect } from "@/i18n/redirect";
import { requireUser } from "@/lib/auth";
import { flagTexts } from "@/lib/flags";
import type { Transaction } from "@/lib/friends";
import { mailModerators } from "@/lib/moderators";
import { isUuid, parseText, slugify } from "@/lib/validation";
import { withinLimit } from "@/lib/rate-limit";
import { saveAvatar } from "@/lib/uploads";
import { parseOrganisation, saveImage, storeImage } from "./form-values";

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
  const { image: logo, error: imageError } = await saveImage(form, "logo", saveAvatar, user.id);
  if (imageError) return { error: t(imageError) };

  const base = slugify(values.name) || "organisatie";
  const create = async (tx: Transaction) => {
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
    await flagTexts(tx, { organisationId: created.id }, [created.name, created.description]);
    await mailModerators(tx, "waiting", { organisation: values.name, path: "/moderatie" });
    return created.slug;
  };
  const slug = await storeImage(logo, () => db.transaction(create));
  return localeRedirect(`/organisaties/${slug}/beheer`);
}

/** Sets a state instead of flipping it, so a double click ends where the first one did. */
export async function setFollow(organisationId: string, on: boolean): Promise<undefined> {
  const { id: userId } = await requireUser();
  if (!isUuid(organisationId)) notFound();
  if (on) {
    // Outsiders must not learn that an organisation waits for approval.
    const approved = and(eq(organisation.id, organisationId), isNotNull(organisation.approvedAt));
    if (!(await db.$count(organisation, approved))) notFound();
    await db.insert(follower).values({ organisationId, userId }).onConflictDoNothing();
  } else {
    await db.delete(follower).where(and(eq(follower.organisationId, organisationId), eq(follower.userId, userId)));
  }
  refresh();
}
