"use server";

import { and, eq, gt } from "drizzle-orm";
import { getLocale, getTranslations } from "next-intl/server";
import { refresh } from "next/cache";
import { notFound } from "next/navigation";
import type { ActionState } from "@/components/action-form";
import { db } from "@/db";
import { event, member, memberInvitation, organisation, user as userTable, type memberRole } from "@/db/schema";
import { localePath } from "@/i18n/locales";
import { localeRedirect } from "@/i18n/redirect";
import { deleteOrganisation } from "@/lib/account";
import { isUuid, parseText } from "@/lib/validation";
import { sendMail } from "@/lib/mail";
import { withinLimit } from "@/lib/rate-limit";
import { deleteUpload, saveAvatar } from "@/lib/uploads";
import { parseOrganisation, saveImage } from "../../form-values";
import { requireAdmin, requireMember } from "./access";

type Role = (typeof memberRole.enumValues)[number];

function parseRole(form: FormData): Role {
  const role = form.get("role");
  if (role !== "admin" && role !== "scanner") notFound();
  return role;
}

export async function updateOrganisation(slug: string, form: FormData): Promise<ActionState> {
  const { organisation: current } = await requireAdmin(slug);
  const t = await getTranslations("errors");
  const { values, error } = parseOrganisation(form);
  if (!values) return { error: t(error) };
  const logo = await saveImage(form.get("logo"), saveAvatar);
  if (logo === null) return { error: t("image") };

  await db
    .update(organisation)
    .set({ ...values, logo }) // undefined keeps the current logo
    .where(eq(organisation.id, current.id));
  if (logo && current.logo) await deleteUpload(current.logo);
  refresh();
  return { saved: (await getTranslations("manage"))("detailsSaved") };
}

export async function inviteMember(slug: string, form: FormData): Promise<ActionState> {
  const { user, organisation: current } = await requireAdmin(slug);
  const role = parseRole(form);
  const [currentLocale, t] = await Promise.all([getLocale(), getTranslations("errors")]);
  const email = parseText(form.get("email"), 254)?.toLowerCase();
  // Stricter than the standard: no characters that could turn it into several recipients.
  if (!email || !/^[^\s@,;:<>"()]+@[^\s@,;:<>"()]+\.[^\s@,;:<>"()]+$/.test(email)) {
    return { error: t("email") };
  }
  if (!withinLimit(`invite-member:${user.id}`, 20, 3600)) {
    return { error: t("tooManyMemberInvites") };
  }

  const expiresAt = new Date(Date.now() + 7 * 24 * 3_600_000);
  const [invitation] = await db
    .insert(memberInvitation)
    .values({ organisationId: current.id, email, role, expiresAt })
    .onConflictDoUpdate({
      target: [memberInvitation.organisationId, memberInvitation.email],
      set: { role, expiresAt },
    })
    .returning();
  refresh();
  try {
    // Someone without an account gets the language of the inviter.
    const recipient = await db.query.user.findFirst({ where: eq(userTable.email, email) });
    const locale = recipient?.locale ?? currentLocale;
    const mail = await getTranslations({ locale, namespace: "mail" });
    const roles = await getTranslations({ locale, namespace: "roles" });
    await sendMail(
      email,
      mail("invitationSubject", { organisation: current.name }),
      mail("invitationBody", {
        organisation: current.name,
        role: roles(role).toLowerCase(),
        url: process.env.BETTER_AUTH_URL + localePath(locale, `/uitnodiging/${invitation.id}`),
      }),
    );
  } catch (error) {
    console.error("Sending mail failed", error);
    return { error: t("mailFailed") };
  }
  return { saved: (await getTranslations("members"))("sent", { email }) };
}

export async function withdrawInvitation(slug: string, id: string): Promise<ActionState> {
  const { organisation: current } = await requireAdmin(slug);
  if (!isUuid(id)) notFound();
  await db
    .delete(memberInvitation)
    .where(and(eq(memberInvitation.id, id), eq(memberInvitation.organisationId, current.id)));
  refresh();
  return {};
}

/** A null role removes the member. */
function setRole(organisationId: string, actorId: string, userId: string, role: Role | null) {
  return db.transaction(async (tx): Promise<ActionState> => {
    // One change at a time per organisation: two admins removing each other must not both succeed.
    await tx
      .select({ id: organisation.id })
      .from(organisation)
      .where(eq(organisation.id, organisationId))
      .for("update");
    const admins = await tx
      .select({ userId: member.userId })
      .from(member)
      .where(and(eq(member.organisationId, organisationId), eq(member.role, "admin")));
    const isAdmin = (id: string) => admins.some((admin) => admin.userId === id);

    const isLeaving = userId === actorId && role === null;
    if (!isLeaving && !isAdmin(actorId)) notFound();
    if (role !== "admin" && isAdmin(userId) && admins.length === 1) {
      return { error: (await getTranslations("errors"))("lastAdmin") };
    }

    const target = and(eq(member.organisationId, organisationId), eq(member.userId, userId));
    if (role) await tx.update(member).set({ role }).where(target);
    else await tx.delete(member).where(target);
    return {};
  });
}

export async function changeRole(slug: string, userId: string, form: FormData): Promise<ActionState> {
  const { user, organisation: current } = await requireAdmin(slug);
  const result = await setRole(current.id, user.id, userId, parseRole(form));
  if (result.error) return result;
  refresh();
  return { saved: (await getTranslations("members"))("roleSaved") };
}

export async function removeMember(slug: string, userId: string): Promise<ActionState> {
  const { user, organisation: current } = await requireAdmin(slug);
  const result = await setRole(current.id, user.id, userId, null);
  refresh();
  return result;
}

export async function leaveOrganisation(slug: string): Promise<ActionState> {
  const { user, organisation: current } = await requireMember(slug);
  const result = await setRole(current.id, user.id, user.id, null);
  if (result.error) return result;
  return localeRedirect("/organisaties");
}

export async function removeOrganisation(slug: string): Promise<ActionState> {
  const { organisation: current } = await requireAdmin(slug);
  const upcoming = await db.$count(
    event,
    and(eq(event.organisationId, current.id), eq(event.status, "published"), gt(event.endsAt, new Date())),
  );
  // Cancelling tells the visitors; deleting would make the event and their tickets vanish without a word.
  if (upcoming) return { error: (await getTranslations("errors"))("upcomingEvents") };
  await deleteOrganisation(current.id);
  return localeRedirect("/organisaties");
}
