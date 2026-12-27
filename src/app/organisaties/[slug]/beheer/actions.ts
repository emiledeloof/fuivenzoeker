"use server";

import { and, eq, gt } from "drizzle-orm";
import { refresh } from "next/cache";
import { notFound, redirect } from "next/navigation";
import type { ActionState } from "@/components/action-form";
import { db } from "@/db";
import { event, member, memberInvitation, memberRole, organisation } from "@/db/schema";
import { deleteOrganisation } from "@/lib/account";
import { isUuid, parseText } from "@/lib/validation";
import { sendMail } from "@/lib/mail";
import { getRole } from "@/lib/organisations";
import { withinLimit } from "@/lib/rate-limit";
import type { Role } from "@/lib/roles";
import { deleteUpload, saveAvatar } from "@/lib/uploads";
import { BAD_IMAGE, parseOrganisation, saveImage } from "../../form-values";
import { roles } from "../../labels";
import { requireAdmin, requireMember } from "./access";

function parseRole(form: FormData): Role {
  const role = memberRole.enumValues.find((value) => value === form.get("role"));
  if (!role) notFound();
  return role;
}

export async function updateOrganisation(slug: string, form: FormData): Promise<ActionState> {
  const { organisation: current } = await requireAdmin(slug);
  const { values, error } = parseOrganisation(form);
  if (!values) return { error };
  const logo = await saveImage(form.get("logo"), saveAvatar);
  if (logo === null) return { error: BAD_IMAGE };

  // shortcut: a new name after approval is not checked again, ask for a new approval when groups abuse that
  await db
    .update(organisation)
    .set({ ...values, logo }) // undefined keeps the current logo
    .where(eq(organisation.id, current.id));
  if (logo && current.logo) await deleteUpload(current.logo);
  refresh();
  return { saved: "De gegevens zijn opgeslagen." };
}

export async function inviteMember(slug: string, form: FormData): Promise<ActionState> {
  const { user, organisation: current } = await requireAdmin(slug);
  const role = parseRole(form);
  const email = parseText(form.get("email"), 254)?.toLowerCase();
  // Stricter than the standard: no characters that could turn it into several recipients.
  if (!email || !/^[^\s@,;:<>"()]+@[^\s@,;:<>"()]+\.[^\s@,;:<>"()]+$/.test(email)) {
    return { error: "Vul een geldig e-mailadres in." };
  }
  if (!(await withinLimit(`invite-member:${user.id}`, 20, 3600))) {
    return { error: "Je hebt net al veel uitnodigingen verstuurd. Probeer het later opnieuw." };
  }

  const expiresAt = new Date(Date.now() + 7 * 24 * 3_600_000);
  const [invitation] = await db.transaction(async (tx) => {
    // The same lock as setRole: an admin who is removed right now must not leave an invitation behind.
    await tx.select().from(organisation).where(eq(organisation.id, current.id)).for("update");
    if ((await getRole(current.id, user.id, tx)) !== "admin") notFound();
    return tx
      .insert(memberInvitation)
      .values({ organisationId: current.id, email, role, expiresAt, invitedById: user.id })
      .onConflictDoUpdate({
        target: [memberInvitation.organisationId, memberInvitation.email],
        set: { role, expiresAt, invitedById: user.id },
      })
      .returning();
  });
  refresh();
  try {
    await sendMail(
      email,
      `Uitnodiging van ${current.name}`,
      `Dag,\n\n${current.name} nodigt je op Fuivenzoeker uit als ${roles[role].toLowerCase()}. Bekijk de uitnodiging via deze link:\n${process.env.BETTER_AUTH_URL}/uitnodiging/${invitation.id}\n\nDe link blijft 7 dagen geldig. Ken je deze organisatie niet? Dan hoef je niets te doen.`,
    );
  } catch (error) {
    console.error("Sending mail failed", error);
    return { error: "De mail kon niet verstuurd worden. Nodig dit adres later opnieuw uit." };
  }
  return { saved: `De uitnodiging is verstuurd naar ${email}.` };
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
      return { error: "Een organisatie heeft altijd minstens één beheerder nodig." };
    }

    const target = and(eq(member.organisationId, organisationId), eq(member.userId, userId));
    if (role) await tx.update(member).set({ role }).where(target);
    else await tx.delete(member).where(target);
    if (role !== "admin" && isAdmin(userId)) {
      // Whoever is no longer an admin must not bring in anyone either.
      await tx
        .delete(memberInvitation)
        .where(and(eq(memberInvitation.organisationId, organisationId), eq(memberInvitation.invitedById, userId)));
    }
    return {};
  });
}

export async function changeRole(slug: string, userId: string, form: FormData): Promise<ActionState> {
  const { user, organisation: current } = await requireAdmin(slug);
  const result = await setRole(current.id, user.id, userId, parseRole(form));
  if (result.error) return result;
  refresh();
  return { saved: "De rol is aangepast." };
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
  redirect("/organisaties");
}

export async function removeOrganisation(slug: string): Promise<ActionState> {
  const { organisation: current } = await requireAdmin(slug);
  const upcoming = await db.$count(
    event,
    and(eq(event.organisationId, current.id), eq(event.status, "published"), gt(event.endsAt, new Date())),
  );
  // Cancelling tells the visitors; deleting would make the event and their tickets vanish without a word.
  if (upcoming) return { error: "Annuleer eerst de komende fuiven, zodat bezoekers een melding krijgen." };
  await deleteOrganisation(current.id);
  redirect("/organisaties");
}
