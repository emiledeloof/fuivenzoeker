import { and, eq, isNull } from "drizzle-orm";
import { union } from "drizzle-orm/pg-core";
import { after } from "next/server";
import { db } from "@/db";
import { attendance, event, notification, organisation, ticket, user } from "@/db/schema";
import { formatDate } from "./dates";
import { sendMail } from "./mail";

/** Cancels a published event and tells everyone involved; false when it was not published. The caller checks permission. */
export async function cancelEvent(eventId: string) {
  const cancelled = await db.transaction(async (tx) => {
    const [updated] = await tx
      .update(event)
      .set({ status: "cancelled" })
      .where(and(eq(event.id, eventId), eq(event.status, "published")))
      .returning();
    if (!updated) return null;

    const validTicket = and(eq(ticket.eventId, eventId), isNull(ticket.cancelledAt));
    const recipients = await union(
      tx.select({ userId: attendance.userId }).from(attendance).where(eq(attendance.eventId, eventId)),
      tx.select({ userId: ticket.userId }).from(ticket).where(validTicket),
    );
    // In parts: one statement holds at most 65535 parameters.
    for (let i = 0; i < recipients.length; i += 1000) {
      const part = recipients.slice(i, i + 1000);
      await tx
        .insert(notification)
        .values(part.map(({ userId }) => ({ userId, type: "event_cancelled" as const, eventId })));
    }

    const holders = await tx
      .selectDistinct({ email: user.email })
      .from(ticket)
      .innerJoin(user, eq(user.id, ticket.userId))
      .where(validTicket);
    const [organiser] = await tx
      .select({ name: organisation.name })
      .from(organisation)
      .where(eq(organisation.id, updated.organisationId));
    return { event: updated, holders, organiser };
  });
  if (!cancelled) return false;

  const { title, slug, startsAt } = cancelled.event;
  // shortcut: mails not sent yet are lost when the server stops, use a queue when events get big
  after(async () => {
    for (const { email } of cancelled.holders) {
      await sendMail(
        email,
        `Geannuleerd: ${title}`,
        `Dag,\n\n${title} van ${cancelled.organiser.name} op ${formatDate(startsAt)} gaat niet door. Je ticket is niet meer geldig.\n\n${process.env.BETTER_AUTH_URL}/fuiven/${slug}`,
      ).catch((error) => console.error("Sending mail failed", error));
    }
  });
  return true;
}
