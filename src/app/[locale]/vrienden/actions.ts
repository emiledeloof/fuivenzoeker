"use server";

import { and, eq, inArray, ne, or } from "drizzle-orm";
import { getTranslations } from "next-intl/server";
import { refresh } from "next/cache";
import { db } from "@/db";
import { block, eventInvite, friendship, notification, user } from "@/db/schema";
import { localeRedirect } from "@/i18n/redirect";
import { requireUser } from "@/lib/auth";
import { betweenFriends, changePair, getRelation, lockUsers, type Transaction } from "@/lib/friends";
import { withinLimit } from "@/lib/rate-limit";
import { parseText } from "@/lib/validation";

const betweenNotifications = (a: string, b: string) =>
  or(
    and(eq(notification.userId, a), eq(notification.actorId, b)),
    and(eq(notification.userId, b), eq(notification.actorId, a)),
  );

/** Only an exact username works: a partial search would let strangers browse through minors. */
export async function findUser(_previous: string | undefined, form: FormData) {
  const currentUser = await requireUser();
  const t = await getTranslations("errors");
  const input = parseText(form.get("username"), 40);
  if (!input) return t("userNotFound");
  if (!(await withinLimit(`find-user:${currentUser.id}`, 60, 3600))) return t("tooManySearches");
  const username = input.replace(/^@/, "").toLowerCase();
  const found = await db.query.user.findFirst({ where: eq(user.username, username) });
  if (!found?.emailVerified || found.bannedAt || (await getRelation(currentUser.id, found.id)) === "blocked_by") {
    return t("userNotFound");
  }
  return localeRedirect(`/u/${found.username}`);
}

async function acceptIn(tx: Transaction, userId: string, requesterId: string) {
  await tx
    .update(friendship)
    .set({ acceptedAt: new Date() })
    .where(and(eq(friendship.requesterId, requesterId), eq(friendship.addresseeId, userId)));
  await tx
    .delete(notification)
    .where(and(betweenNotifications(userId, requesterId), eq(notification.type, "friend_request")));
  await tx.insert(notification).values({ userId: requesterId, actorId: userId, type: "friend_accepted" });
}

export async function requestFriend(otherId: string) {
  const { id } = await requireUser();
  const t = await getTranslations("errors");
  if (typeof otherId !== "string") return t("userNotFound");
  if (!(await withinLimit(`friend:${id}`, 30, 3600))) {
    return t("tooManyRequests");
  }
  const error = await changePair(id, otherId, async (tx) => {
    const other = (await lockUsers(tx, [id, otherId])).find((found) => found.id === otherId);
    const relation = await getRelation(id, otherId, tx);
    if (!other?.emailVerified || other.bannedAt || ["self", "blocked", "blocked_by"].includes(relation)) {
      return t("cannotRequest");
    }
    // They asked first: both want it, so there is nothing left to confirm.
    if (relation === "received") await acceptIn(tx, id, otherId);
    if (relation === "none") {
      await tx.insert(friendship).values({ requesterId: id, addresseeId: otherId });
      await tx.insert(notification).values({ userId: otherId, actorId: id, type: "friend_request" });
    }
  });
  refresh();
  return error;
}

export async function acceptFriend(otherId: string) {
  const { id } = await requireUser();
  const t = await getTranslations("errors");
  if (typeof otherId !== "string") return t("userNotFound");
  const error = await changePair(id, otherId, async (tx) => {
    await lockUsers(tx, [id, otherId]);
    const relation = await getRelation(id, otherId, tx);
    if (relation === "received") await acceptIn(tx, id, otherId);
    else if (relation !== "friends") return t("requestGone");
  });
  refresh();
  return error;
}

/** Declines or withdraws a request, or ends a friendship. */
export async function removeFriend(otherId: string) {
  const { id } = await requireUser();
  const t = await getTranslations("errors");
  if (typeof otherId !== "string") return t("userNotFound");
  await changePair(id, otherId, async (tx) => {
    await lockUsers(tx, [id, otherId]);
    await tx.delete(friendship).where(betweenFriends(id, otherId));
    await tx
      .delete(notification)
      .where(and(betweenNotifications(id, otherId), inArray(notification.type, ["friend_request", "friend_accepted"])));
  });
  refresh();
}

export async function blockUser(otherId: string) {
  const { id } = await requireUser();
  const t = await getTranslations("errors");
  if (typeof otherId !== "string" || otherId === id) return t("userNotFound");
  const error = await changePair(id, otherId, async (tx) => {
    const other = (await lockUsers(tx, [id, otherId])).find((found) => found.id === otherId);
    if (!other) return t("userNotFound");
    // First the friendship: inviting locks that row, so no invitation can slip in after the deletes below.
    await tx.delete(friendship).where(betweenFriends(id, otherId));
    await tx
      .delete(eventInvite)
      .where(
        or(
          and(eq(eventInvite.senderId, id), eq(eventInvite.recipientId, otherId)),
          and(eq(eventInvite.senderId, otherId), eq(eventInvite.recipientId, id)),
        ),
      );
    // A cancelled event is news about the event, whoever cancelled it.
    await tx
      .delete(notification)
      .where(and(betweenNotifications(id, otherId), ne(notification.type, "event_cancelled")));
    await tx.insert(block).values({ blockerId: id, blockedId: otherId }).onConflictDoNothing();
  });
  refresh();
  return error;
}

export async function unblockUser(otherId: string) {
  const { id } = await requireUser();
  const t = await getTranslations("errors");
  if (typeof otherId !== "string") return t("userNotFound");
  await db.delete(block).where(and(eq(block.blockerId, id), eq(block.blockedId, otherId)));
  refresh();
}
