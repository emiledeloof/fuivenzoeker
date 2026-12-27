import { and, eq, gt, inArray, isNull } from "drizzle-orm";
import { event, notification, ticket, ticketType } from "@/db/schema";
import { translator } from "@/i18n/messages";
import { formatDate } from "./dates";
import { changePair, getRelation, lockUsers } from "./friends";
import { queueMail, siteUrl } from "./mail";
import { lockTypes } from "./tickets";
import { taken } from "./waiting-list";

/**
 * Replaces the giver's ticket by a new one for their friend and tells the friend. Returns the reason why it failed, if it did.
 * The old row stays, so the scanner can tell what happened to its code.
 */
export function passOnTicket(ticketId: string, giverId: string, friendId: string) {
  return changePair(giverId, friendId, async (tx) => {
    const typeId = tx.select({ id: ticket.ticketTypeId }).from(ticket).where(eq(ticket.id, ticketId));
    const [type] = await lockTypes(tx, inArray(ticketType.id, typeId));
    if (!type) return "cannotPassOn";
    // Locked, so that cancelEvent waits and tells the new holder too, or we see the cancellation.
    const [fuif] = await tx
      .select()
      .from(event)
      .where(and(eq(event.id, type.eventId), eq(event.status, "published"), gt(event.endsAt, new Date())))
      .for("share");
    if (!fuif) return "cannotPassOn";
    // Before the ticket: deleting an account locks the user and then their tickets.
    const people = await lockUsers(tx, [giverId, friendId]);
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
    const t = translator(friend.locale, "mail");
    await queueMail(tx, [
      {
        to: friend.email,
        subject: t("ticketReceivedSubject", { title: fuif.title }),
        text: t("ticketReceivedBody", {
          name: friend.name,
          giver: giver.name,
          title: fuif.title,
          date: formatDate(fuif.startsAt, friend.locale),
          url: siteUrl(friend.locale, "/tickets"),
        }),
      },
    ]);
  });
}
