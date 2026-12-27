import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { event, organisation, waitingList } from "@/db/schema";
import { translator } from "@/i18n/messages";
import { formatDate } from "./dates";
import type { Transaction } from "./friends";
import { queueMail, siteUrl } from "./mail";
import { inLine, notifyVisitors } from "./visitors";

/**
 * Cancels a published event and tells everyone involved; false when it was not published. The caller checks permission.
 * `also` runs in the same transaction, only when the event is cancelled.
 */
export function cancelEvent(
  eventId: string,
  also?: (tx: Transaction, cancelled: typeof event.$inferSelect) => Promise<void>,
) {
  return db.transaction(async (tx) => {
    const [cancelled] = await tx
      .update(event)
      .set({ status: "cancelled" })
      .where(and(eq(event.id, eventId), eq(event.status, "published")))
      .returning();
    if (!cancelled) return false;

    const people = await notifyVisitors(tx, eventId, { type: "event_cancelled" });
    await tx.delete(waitingList).where(inLine(tx, eventId));
    const [organiser] = await tx
      .select({ name: organisation.name })
      .from(organisation)
      .where(eq(organisation.id, cancelled.organisationId));
    const { title, slug, startsAt } = cancelled;
    await queueMail(
      tx,
      people.map(({ email, locale, hasTicket }) => {
        const t = translator(locale, "mail");
        return {
          to: email,
          subject: t("cancelledSubject", { title }),
          text: t(hasTicket ? "cancelledBody" : "cancelledWaitingBody", {
            title,
            organisation: organiser.name,
            date: formatDate(startsAt, locale),
            url: siteUrl(locale, `/fuiven/${slug}`),
          }),
        };
      }),
    );
    await also?.(tx, cancelled);
    return true;
  });
}
