import { and, eq, inArray, isNull } from "drizzle-orm";
import { attendance, notification, ticket, ticketType, user, waitingList } from "@/db/schema";
import type { Locale } from "@/i18n/locales";
import { lockUsers, type Transaction } from "./friends";
import { sendMail } from "./mail";

/** Someone who gets a mail: they have a ticket, or else they are on the waiting list. */
type Visitor = { email: string; locale: Locale; hasTicket: boolean };

/** The rows of the waiting lists of an event. */
export const inLine = (tx: Transaction, eventId: string) =>
  inArray(
    waitingList.ticketTypeId,
    tx.select({ id: ticketType.id }).from(ticketType).where(eq(ticketType.eventId, eventId)),
  );

/**
 * Notifies everyone who is going, has a valid ticket or is on the waiting list, and returns who gets a mail too.
 * A reminder skips the waiting list: they have no ticket.
 */
export async function notifyVisitors(
  tx: Transaction,
  eventId: string,
  news: Pick<typeof notification.$inferInsert, "type" | "changes">,
): Promise<Visitor[]> {
  const validTicket = and(eq(ticket.eventId, eventId), isNull(ticket.cancelledAt));
  const holders = await tx
    .selectDistinct({ id: user.id, email: user.email, locale: user.locale })
    .from(ticket)
    .innerJoin(user, eq(user.id, ticket.userId))
    .where(validTicket);
  const waiting =
    news.type === "event_reminder"
      ? []
      : await tx
          .selectDistinct({ id: user.id, email: user.email, locale: user.locale })
          .from(waitingList)
          .innerJoin(user, eq(user.id, waitingList.userId))
          .where(inLine(tx, eventId));
  const going = await tx.select({ id: attendance.userId }).from(attendance).where(eq(attendance.eventId, eventId));

  const recipients = [...new Set([...holders, ...waiting, ...going].map(({ id }) => id))];
  // In parts: one statement holds at most 65535 parameters.
  for (let i = 0; i < recipients.length; i += 1000) {
    const users = await lockUsers(tx, recipients.slice(i, i + 1000)); // without accounts deleted just now
    if (users.length) await tx.insert(notification).values(users.map(({ id }) => ({ ...news, userId: id, eventId })));
  }

  // One mail each: whoever also has a ticket is told about that.
  const holding = new Set(holders.map(({ id }) => id));
  return [
    ...holders.map((person) => ({ ...person, hasTicket: true })),
    ...waiting.filter(({ id }) => !holding.has(id)).map((person) => ({ ...person, hasTicket: false })),
  ];
}

/** One by one, each in their own language. A mail that fails only gets logged. */
export async function mailVisitors(
  people: Visitor[],
  write: (person: Visitor) => Promise<{ subject: string; text: string }>,
) {
  for (const person of people) {
    try {
      const { subject, text } = await write(person);
      await sendMail(person.email, subject, text);
    } catch (error) {
      console.error("Sending mail failed", error);
    }
  }
}
