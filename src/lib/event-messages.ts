import { and, desc, eq, gt, inArray, isNotNull, isNull } from "drizzle-orm";
import { union } from "drizzle-orm/pg-core";
import { db } from "@/db";
import { attendance, event, eventMessage, notification, organisation, ticket, user } from "@/db/schema";
import { translator } from "@/i18n/messages";
import { queueMail, siteUrl } from "./mail";
import { withinLimit } from "./rate-limit";

/** Everyone who is going or has a valid ticket. Not the waiting list, and no unconfirmed or blocked accounts. */
const recipients = (eventId: string) =>
  and(
    eq(user.emailVerified, true),
    isNull(user.bannedAt),
    inArray(
      user.id,
      union(
        db
          .select({ id: ticket.userId })
          .from(ticket)
          .where(and(eq(ticket.eventId, eventId), isNull(ticket.cancelledAt))),
        db.select({ id: attendance.userId }).from(attendance).where(eq(attendance.eventId, eventId)),
      ),
    ),
  );

export const countRecipients = (eventId: string) => db.$count(user, recipients(eventId));

export const getEventMessages = (eventId: string) =>
  db
    .select({ id: eventMessage.id, text: eventMessage.text, createdAt: eventMessage.createdAt })
    .from(eventMessage)
    .where(eq(eventMessage.eventId, eventId))
    .orderBy(desc(eventMessage.createdAt));

/**
 * Sends a message to everyone who is going; returns the error, if any. The caller checks permission.
 * The form chooses the id, so sending the same form twice is one message.
 */
export function sendMessage(message: { id: string; eventId: string; senderId: string; text: string }) {
  const { id, eventId, text } = message;
  return db.transaction(async (tx) => {
    // Locked, so that messages for one event and its cancellation go one after the other.
    const [found] = await tx
      .select({
        title: event.title,
        slug: event.slug,
        organisationId: organisation.id,
        organisation: organisation.name,
      })
      .from(event)
      .innerJoin(organisation, eq(organisation.id, event.organisationId))
      .where(
        and(
          eq(event.id, eventId),
          eq(event.status, "published"),
          gt(event.endsAt, new Date()),
          isNotNull(organisation.approvedAt),
        ),
      )
      .for("no key update", { of: event });
    if (!found) return "eventClosed";
    if (await tx.$count(eventMessage, eq(eventMessage.id, id))) return;

    // The lock skips accounts that are deleted right now.
    const people = await tx
      .select({ id: user.id, email: user.email, locale: user.locale })
      .from(user)
      .where(recipients(eventId))
      .orderBy(user.id)
      .for("key share");
    if (people.length === 0) return "noRecipients";
    // In this transaction, so a message that fails is not counted.
    if (!(await withinLimit(`message-event:${eventId}`, 3, 86400, tx))) return "tooManyMessages";

    await tx.insert(eventMessage).values(message);
    const { title, slug, organisationId, organisation: name } = found;
    const news = { type: "event_message", eventId, organisationId, messageId: id } as const;
    // In parts: one statement holds at most 65535 parameters.
    for (let i = 0; i < people.length; i += 1000) {
      await tx.insert(notification).values(people.slice(i, i + 1000).map((to) => ({ ...news, userId: to.id })));
    }
    await queueMail(
      tx,
      people.map(({ email, locale }) => {
        const t = translator(locale, "mail");
        return {
          to: email,
          subject: t("messageSubject", { organisation: name, title }),
          text: t("messageBody", { organisation: name, title, text, url: siteUrl(locale, `/fuiven/${slug}`) }),
        };
      }),
    );
  });
}
