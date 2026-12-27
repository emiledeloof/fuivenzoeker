import { and, eq, gt, inArray, isNull } from "drizzle-orm";
import { getTranslations } from "next-intl/server";
import { after } from "next/server";
import { event, notification, ticket, ticketType, user } from "@/db/schema";
import { localePath } from "@/i18n/locales";
import { formatDate } from "./dates";
import { changePair, getRelation } from "./friends";
import { sendMail } from "./mail";
import { lockType, taken } from "./tickets";

/**
 * Replaces the giver's ticket by a new one for their friend and tells the friend. Returns the reason why it failed, if it did.
 * The old row stays, so the scanner can tell what happened to its code.
 */
export async function passOnTicket(ticketId: string, giverId: string, friendId: string) {
  const result = await changePair(giverId, friendId, async (tx) => {
    // Before the ticket: deleting an account also locks the user first and the tickets after that.
    const people = await tx
      .select()
      .from(user)
      .where(inArray(user.id, [giverId, friendId]))
      .orderBy(user.id)
      .for("key share");
    const typeId = tx.select({ id: ticket.ticketTypeId }).from(ticket).where(eq(ticket.id, ticketId));
    const type = await lockType(tx, inArray(ticketType.id, typeId));
    if (!type) return "cannotPassOn";
    // Locked, so that cancelEvent waits and tells the new holder too, or we see the cancellation.
    const [fuif] = await tx
      .select()
      .from(event)
      .where(and(eq(event.id, type.eventId), eq(event.status, "published"), gt(event.endsAt, new Date())))
      .for("share");
    if (!fuif) return "cannotPassOn";
    const [valid] = await tx
      .select()
      .from(ticket)
      .where(
        and(eq(ticket.id, ticketId), eq(ticket.userId, giverId), isNull(ticket.cancelledAt), isNull(ticket.scannedAt)),
      )
      .for("update");
    if (!valid) return "cannotPassOn";

    // One answer for every reason: the giver must not learn that a friend has tickets or blocked them.
    const giver = people.find(({ id }) => id === giverId);
    const friend = people.find(({ id }) => id === friendId);
    if (!giver || !friend || (await getRelation(giverId, friendId, tx)) !== "friends") return "cannotPassOnTo";
    const theirs = await tx.$count(ticket, and(taken(type.id), eq(ticket.userId, friendId)));
    if (theirs >= type.maxPerUser) return "cannotPassOnTo";

    await tx.update(ticket).set({ cancelledAt: new Date(), passedOn: true }).where(eq(ticket.id, ticketId));
    await tx.insert(ticket).values({ ticketTypeId: type.id, eventId: fuif.id, userId: friendId });
    await tx
      .insert(notification)
      .values({ userId: friendId, actorId: giverId, eventId: fuif.id, type: "ticket_received" });
    return { giver, friend, fuif };
  });
  if (typeof result === "string") return result;

  const { giver, friend, fuif } = result;
  after(async () => {
    const { locale } = friend;
    const t = await getTranslations({ locale, namespace: "mail" });
    await sendMail(
      friend.email,
      t("ticketReceivedSubject", { title: fuif.title }),
      t("ticketReceivedBody", {
        name: friend.name,
        giver: giver.name,
        title: fuif.title,
        date: formatDate(fuif.startsAt, locale),
        url: process.env.BETTER_AUTH_URL + localePath(locale, "/tickets"),
      }),
    ).catch((error) => console.error("Sending mail failed", error));
  });
}
