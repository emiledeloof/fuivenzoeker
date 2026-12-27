import { and, eq, isNull } from "drizzle-orm";
import { union } from "drizzle-orm/pg-core";
import type { db } from "@/db";
import { attendance, notification, ticket, user } from "@/db/schema";
import type { Locale } from "@/i18n/locales";
import { sendMail } from "./mail";

type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0];
type Holder = { email: string; locale: Locale };

/** Notifies everyone who is going or has a valid ticket, and returns the ticket holders, who get a mail too. */
export async function notifyVisitors(
  tx: Transaction,
  eventId: string,
  news: Pick<typeof notification.$inferInsert, "type" | "changes">,
): Promise<Holder[]> {
  const validTicket = and(eq(ticket.eventId, eventId), isNull(ticket.cancelledAt));
  const recipients = await union(
    tx.select({ userId: attendance.userId }).from(attendance).where(eq(attendance.eventId, eventId)),
    tx.select({ userId: ticket.userId }).from(ticket).where(validTicket),
  );
  // In parts: one statement holds at most 65535 parameters.
  for (let i = 0; i < recipients.length; i += 1000) {
    const part = recipients.slice(i, i + 1000);
    await tx.insert(notification).values(part.map(({ userId }) => ({ ...news, userId, eventId })));
  }
  return tx
    .selectDistinct({ email: user.email, locale: user.locale })
    .from(ticket)
    .innerJoin(user, eq(user.id, ticket.userId))
    .where(validTicket);
}

/** One by one, each in the language of the holder. A mail that fails only gets logged. */
export async function mailHolders(
  holders: Holder[],
  write: (locale: Locale) => Promise<{ subject: string; text: string }>,
) {
  for (const { email, locale } of holders) {
    try {
      const { subject, text } = await write(locale);
      await sendMail(email, subject, text);
    } catch (error) {
      console.error("Sending mail failed", error);
    }
  }
}
