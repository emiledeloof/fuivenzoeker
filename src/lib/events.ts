import { and, eq } from "drizzle-orm";
import { getTranslations } from "next-intl/server";
import { after } from "next/server";
import { db } from "@/db";
import { event, organisation } from "@/db/schema";
import { localePath } from "@/i18n/locales";
import { formatDate } from "./dates";
import { mailHolders, notifyVisitors } from "./visitors";

/** Cancels a published event and tells everyone involved; false when it was not published. The caller checks permission. */
export async function cancelEvent(eventId: string) {
  const cancelled = await db.transaction(async (tx) => {
    const [updated] = await tx
      .update(event)
      .set({ status: "cancelled" })
      .where(and(eq(event.id, eventId), eq(event.status, "published")))
      .returning();
    if (!updated) return null;

    const holders = await notifyVisitors(tx, eventId, { type: "event_cancelled" });
    const [organiser] = await tx
      .select({ name: organisation.name })
      .from(organisation)
      .where(eq(organisation.id, updated.organisationId));
    return { event: updated, holders, organiser };
  });
  if (!cancelled) return false;

  const { title, slug, startsAt } = cancelled.event;
  // shortcut: mails not sent yet are lost when the server stops, use a queue when events get big
  after(() =>
    mailHolders(cancelled.holders, async (locale) => {
      const t = await getTranslations({ locale, namespace: "mail" });
      return {
        subject: t("cancelledSubject", { title }),
        text: t("cancelledBody", {
          title,
          organisation: cancelled.organiser.name,
          date: formatDate(startsAt, locale),
          url: process.env.BETTER_AUTH_URL + localePath(locale, `/fuiven/${slug}`),
        }),
      };
    }),
  );
  return true;
}
