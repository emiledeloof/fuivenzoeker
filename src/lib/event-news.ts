import { and, asc, eq, gt, isNull, lt, lte, or, sql } from "drizzle-orm";
import { db } from "@/db";
import { event } from "@/db/schema";
import { translator } from "@/i18n/messages";
import { formatDateTime, toLocalInput } from "./dates";
import { changeValues, findChanges } from "./event-changes";
import { queueMail, siteUrl } from "./mail";
import { notifyVisitors } from "./visitors";

// Any number of copies of the app run these two. The row lock makes them claim an event one after the other,
// and the claim is stored together with the notifications and mails, so nobody hears the same news twice.

/** Tells the visitors of one event what changed, once pendingNews said it is time; false when there is none. */
export function announceNextChange(now = new Date()) {
  return db.transaction(async (tx) => {
    const [due] = await tx
      .select()
      .from(event)
      .where(and(eq(event.status, "published"), lte(event.announceAt, now)))
      .orderBy(asc(event.announceAt))
      .limit(1)
      .for("no key update");
    if (!due?.knownDetails) return false;
    await tx.update(event).set({ knownDetails: null, announceAt: null }).where(eq(event.id, due.id));
    const changes = findChanges(due.knownDetails, due);
    const people = await notifyVisitors(tx, due.id, { type: "event_changed", changes });
    const { title, slug } = due;
    await queueMail(
      tx,
      people.map(({ email, locale, hasTicket }) => {
        const t = translator(locale, "mail");
        const change = translator(locale, "eventChange");
        const lines = changes.map((changed) => change(changed.field, changeValues(changed, locale)));
        return {
          to: email,
          subject: t("changedSubject", { title }),
          text: t(hasTicket ? "changedBody" : "changedWaitingBody", {
            title,
            changes: lines.join("\n"),
            url: siteUrl(locale, hasTicket ? "/tickets" : `/fuiven/${slug}`),
          }),
        };
      }),
    );
    return true;
  });
}

/**
 * Reminds the visitors of one event that starts tomorrow, or today when that did not work out; false when there is none.
 * Only between 10:00 and 21:00 in Belgium. A party that moves to a later day after its reminder gets a new one.
 */
export async function remindNextEvent(now = new Date()) {
  const [today, time] = toLocalInput(now).split("T");
  if (time < "10:00" || time >= "21:00") return false;

  const day = sql`(${event.startsAt} at time zone 'Europe/Brussels')::date`;
  return db.transaction(async (tx) => {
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
    if (!due) return false;
    await tx.update(event).set({ remindedFor: day }).where(eq(event.id, due.id));
    const { title, startsAt, venue, address, city } = due;
    const people = await notifyVisitors(tx, due.id, { type: "event_reminder" });
    await queueMail(
      tx,
      people.map(({ email, locale }) => {
        const t = translator(locale, "mail");
        const date = formatDateTime(startsAt, locale);
        const url = siteUrl(locale, "/tickets");
        return {
          to: email,
          subject: t("reminderSubject", { title }),
          text: t("reminderBody", { title, date, venue, address, city, url }),
        };
      }),
      true,
    );
    return true;
  });
}
