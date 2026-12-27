import { and, asc, eq, gt, isNull, lt, lte, or, sql } from "drizzle-orm";
import { createTranslator } from "next-intl";
import { db } from "@/db";
import { event } from "@/db/schema";
import { localePath, type Locale } from "@/i18n/locales";
import { messages } from "@/i18n/messages";
import { formatDateTime, toLocalInput } from "./dates";
import { changeValues, findChanges } from "./event-changes";
import { mailVisitors, notifyVisitors } from "./visitors";

// Any number of copies of the app run these two. The row lock makes them claim an event one after the other,
// and the claim is stored together with the notifications, so nobody hears the same news twice.
// shortcut: mails not sent yet are lost when the server stops, use a queue when events get big

// getTranslations only works inside the App Router, and these run from instrumentation.ts.
const translator = <Namespace extends "mail" | "eventChange">(locale: Locale, namespace: Namespace) =>
  createTranslator({ locale, messages: messages[locale], namespace });
const siteUrl = (locale: Locale, path: string) => process.env.BETTER_AUTH_URL + localePath(locale, path);

/** Tells the visitors of one event what changed, once pendingNews said it is time; false when there is none. */
export async function announceNextChange(now = new Date()) {
  const claimed = await db.transaction(async (tx) => {
    const [due] = await tx
      .select()
      .from(event)
      .where(and(eq(event.status, "published"), lte(event.announceAt, now)))
      .orderBy(asc(event.announceAt))
      .limit(1)
      .for("no key update");
    if (!due?.knownDetails) return null;
    await tx.update(event).set({ knownDetails: null, announceAt: null }).where(eq(event.id, due.id));
    const changes = findChanges(due.knownDetails, due);
    const people = await notifyVisitors(tx, due.id, { type: "event_changed", changes });
    return { title: due.title, slug: due.slug, changes, people };
  });
  if (!claimed) return false;

  const { title, slug, changes, people } = claimed;
  await mailVisitors(people, async ({ locale, hasTicket }) => {
    const t = translator(locale, "mail");
    const change = translator(locale, "eventChange");
    const lines = changes.map((changed) => change(changed.field, changeValues(changed, locale)));
    return {
      subject: t("changedSubject", { title }),
      text: t(hasTicket ? "changedBody" : "changedWaitingBody", {
        title,
        changes: lines.join("\n"),
        url: siteUrl(locale, hasTicket ? "/tickets" : `/fuiven/${slug}`),
      }),
    };
  });
  return true;
}

/**
 * Reminds the visitors of one event that starts tomorrow, or today when that did not work out; false when there is none.
 * Only between 10:00 and 21:00 in Belgium. A party that moves to a later day after its reminder gets a new one.
 */
export async function remindNextEvent(now = new Date()) {
  const [today, time] = toLocalInput(now).split("T");
  if (time < "10:00" || time >= "21:00") return false;

  const day = sql`(${event.startsAt} at time zone 'Europe/Brussels')::date`;
  const claimed = await db.transaction(async (tx) => {
    const [due] = await tx
      .select()
      .from(event)
      .where(
        and(
          eq(event.status, "published"),
          gt(event.startsAt, now),
          sql`${day} <= ${today}::date + 1`,
          or(isNull(event.remindedFor), lt(event.remindedFor, day)),
          isNull(event.announceAt), // first they hear what changed
        ),
      )
      .orderBy(asc(event.startsAt))
      .limit(1)
      .for("no key update");
    if (!due) return null;
    await tx.update(event).set({ remindedFor: day }).where(eq(event.id, due.id));
    return { ...due, people: await notifyVisitors(tx, due.id, { type: "event_reminder" }) };
  });
  if (!claimed) return false;

  const { title, startsAt, venue, address, city, people } = claimed;
  await mailVisitors(people, async ({ locale }) => {
    const t = translator(locale, "mail");
    return {
      subject: t("reminderSubject", { title }),
      text: t("reminderBody", {
        title,
        date: formatDateTime(startsAt, locale),
        venue,
        address,
        city,
        url: siteUrl(locale, "/tickets"),
      }),
    };
  });
  return true;
}

/** Looks every minute for news to send. Returns at once, and the timers do not keep a stopping server alive. */
export function startEventNews() {
  for (const sendNext of [announceNextChange, remindNextEvent]) {
    const run = async () => {
      try {
        while (await sendNext());
      } catch (error) {
        console.error("Sending event news failed, trying again in a minute", error);
      }
      setTimeout(run, 60_000).unref();
    };
    void run();
  }
}
