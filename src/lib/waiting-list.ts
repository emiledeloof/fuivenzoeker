import { and, asc, count, eq, gt, gte, inArray, isNull } from "drizzle-orm";
import { getTranslations } from "next-intl/server";
import { after } from "next/server";
import { db } from "@/db";
import { event, notification, ticket, ticketType, user, waitingList } from "@/db/schema";
import { localePath } from "@/i18n/locales";
import type { Transaction } from "./friends";
import { sendMail } from "./mail";
import { saleState } from "./ticket-rules";

/** The tickets that take a place. */
export const taken = (typeId: string) => and(eq(ticket.ticketTypeId, typeId), isNull(ticket.cancelledAt));

type Served = { userIds: string[]; title: string };

/**
 * Runs a change that can free places of a ticket type. The change calls `serve` with every type it locked, so that
 * the places go to the people in line before anyone else can see them.
 * Lock order everywhere: ticket types (by id), events, users.
 */
export async function changePlaces<T>(
  change: (tx: Transaction, serve: (type: typeof ticketType.$inferSelect) => Promise<void>) => Promise<T>,
) {
  const served: Served[] = [];
  const result = await db.transaction((tx) =>
    change(tx, async (type) => {
      served.push(...(await serveLine(tx, type)));
    }),
  );
  if (served.length) after(() => mailServed(served));
  return result;
}

/** Gives the free places to the first in line, until the availability of the type or the event ends. */
async function serveLine(tx: Transaction, type: typeof ticketType.$inferSelect) {
  const served: Served[] = [];
  const now = new Date();
  // A type that is not available yet still serves: whoever is in line joined when it was, and goes before the rest.
  if (saleState(type, 0, now) === "ended") return served;
  const [fuif] = await tx
    .select({ title: event.title })
    .from(event)
    .where(and(eq(event.id, type.eventId), eq(event.status, "published"), gt(event.endsAt, now)))
    .for("share");
  if (!fuif) return served;

  let free = type.capacity - (await tx.$count(ticket, taken(type.id)));
  if (free <= 0) return served;
  const inLine = eq(waitingList.ticketTypeId, type.id);
  const atMaximum = tx
    .select({ userId: ticket.userId })
    .from(ticket)
    .where(taken(type.id))
    .groupBy(ticket.userId)
    .having(gte(count(), type.maxPerUser));
  await tx.delete(waitingList).where(and(inLine, inArray(waitingList.userId, atMaximum)));

  // In parts: one statement holds at most 65535 parameters.
  while (free > 0) {
    const first = tx
      .select({ position: waitingList.position })
      .from(waitingList)
      .where(inLine)
      .orderBy(asc(waitingList.position))
      .limit(Math.min(free, 1000));
    const next = await tx
      .delete(waitingList)
      .where(inArray(waitingList.position, first))
      .returning({ userId: waitingList.userId });
    if (next.length === 0) break;
    const { id: ticketTypeId, eventId } = type;
    await tx.insert(ticket).values(next.map(({ userId }) => ({ ticketTypeId, eventId, userId })));
    await tx
      .insert(notification)
      .values(next.map(({ userId }) => ({ userId, type: "waiting_list_ticket" as const, eventId })));
    served.push({ userIds: next.map(({ userId }) => userId), title: fuif.title });
    free -= next.length;
  }
  return served;
}

// shortcut: mails not sent yet are lost when the server stops, use a queue when events get big
async function mailServed(served: Served[]) {
  for (const { userIds, title } of served) {
    const people = await db
      .select({ email: user.email, name: user.name, locale: user.locale })
      .from(user)
      .where(inArray(user.id, userIds));
    for (const { email, name, locale } of people) {
      const t = await getTranslations({ locale, namespace: "mail" });
      const url = process.env.BETTER_AUTH_URL + localePath(locale, "/tickets");
      await sendMail(email, t("waitingListSubject", { title }), t("waitingListBody", { name, title, url })).catch(
        (error) => console.error("Sending mail failed", error),
      );
    }
  }
}
