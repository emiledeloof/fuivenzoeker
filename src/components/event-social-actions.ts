"use server";

import { and, eq, inArray, isNotNull, notInArray } from "drizzle-orm";
import { getTranslations } from "next-intl/server";
import { refresh } from "next/cache";
import { db } from "@/db";
import { attendance, event, eventInvite, eventLike, friendship, notification, user } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { lockUsers, otherPerson } from "@/lib/friends";
import { withinLimit } from "@/lib/rate-limit";

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;

/** Null for a draft too: outsiders must not learn that it exists. */
async function findEvent(eventId: string) {
  if (typeof eventId !== "string" || !UUID.test(eventId)) return null;
  const found = await db.query.event.findFirst({ where: eq(event.id, eventId) });
  if (!found || found.status === "draft") return null;
  return { isOpen: found.status === "published" && found.endsAt > new Date() };
}

// These set a state instead of flipping it, so a double click ends where the first one did.
export async function setLike(eventId: string, on: boolean) {
  const { id: userId } = await requireUser();
  const t = await getTranslations("errors");
  if (!(await findEvent(eventId))) return t("eventGone");
  if (on) await db.insert(eventLike).values({ eventId, userId }).onConflictDoNothing();
  else await db.delete(eventLike).where(and(eq(eventLike.eventId, eventId), eq(eventLike.userId, userId)));
  refresh();
}

export async function setGoing(eventId: string, on: boolean) {
  const { id: userId } = await requireUser();
  const t = await getTranslations("errors");
  const found = await findEvent(eventId);
  if (!found) return t("eventGone");
  if (!found.isOpen) return t("eventClosed");
  const error = await db.transaction(async (tx) => {
    // The lock makes this and cancelling the event wait for each other, so nobody misses that notification.
    const [open] = await tx
      .select({ id: event.id })
      .from(event)
      .where(and(eq(event.id, eventId), eq(event.status, "published")))
      .for("share");
    if (!open) return t("eventClosed");
    if (on) await tx.insert(attendance).values({ eventId, userId }).onConflictDoNothing();
    else await tx.delete(attendance).where(and(eq(attendance.eventId, eventId), eq(attendance.userId, userId)));
  });
  refresh();
  return error;
}

export type InviteState = { error?: string; sent?: boolean };

export async function inviteFriends(eventId: string, form: FormData): Promise<InviteState> {
  const { id: userId } = await requireUser();
  const t = await getTranslations("errors");
  const chosen = form.getAll("friend").filter((id) => typeof id === "string");
  if (chosen.length === 0) return { error: t("noFriendChosen") };
  if (chosen.length > 200) return { error: t("tooManyFriends") };
  const found = await findEvent(eventId);
  if (!found) return { error: t("eventGone") };
  if (!found.isOpen) return { error: t("eventClosed") };
  if (!(await withinLimit(`invite:${userId}`, 20, 3600))) {
    return { error: t("tooManyInvites") };
  }

  await db.transaction(async (tx) => {
    await lockUsers(tx, [userId, ...chosen]);
    const going = tx.select({ id: attendance.userId }).from(attendance).where(eq(attendance.eventId, eventId));
    // The lock makes blocking wait for this transaction, after which it also removes these invitations.
    const friends = await tx
      .select({ id: user.id })
      .from(friendship)
      .innerJoin(user, otherPerson(userId))
      .where(and(isNotNull(friendship.acceptedAt), inArray(user.id, chosen), notInArray(user.id, going)))
      .for("share", { of: friendship });
    if (friends.length === 0) return;
    const invited = await tx
      .insert(eventInvite)
      .values(friends.map((friend) => ({ eventId, senderId: userId, recipientId: friend.id })))
      .onConflictDoNothing()
      .returning({ userId: eventInvite.recipientId });
    if (invited.length === 0) return;
    await tx
      .insert(notification)
      .values(invited.map((to) => ({ ...to, actorId: userId, eventId, type: "event_invite" as const })));
  });
  refresh();
  return { sent: true };
}
