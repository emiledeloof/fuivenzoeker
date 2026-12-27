import { and, asc, count, eq, exists, gt, inArray, isNotNull, isNull, lte, sql, type SQL } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { getTranslations } from "next-intl/server";
import { db } from "@/db";
import { event, organisation, ticket, ticketType, user, waitingList } from "@/db/schema";
import { translator } from "@/i18n/messages";
import { queueMail, siteUrl } from "./mail";
import { getRole } from "./organisations";
import { saleState } from "./ticket-rules";
import { isUuid } from "./validation";
import { changePlaces, taken } from "./waiting-list";

/** The event, for a member of its organisation; null for everyone else. */
export async function getManagedEvent(eventId: unknown, userId: string) {
  if (!isUuid(eventId)) return null;
  const [found] = await db
    .select({ event, organisationSlug: organisation.slug })
    .from(event)
    .innerJoin(organisation, eq(organisation.id, event.organisationId))
    .where(eq(event.id, eventId));
  const role = found && (await getRole(found.event.organisationId, userId));
  return role ? { ...found, role } : null;
}

/**
 * The ticket types of an event with the number of places taken, and how many of those by `userId`.
 * `waiting` is the length of the waiting list and `place` where `userId` is on it, 0 when they are not.
 */
export function getTicketTypes(eventId: string, userId = "") {
  const inLine = eq(waitingList.ticketTypeId, ticketType.id);
  const own = alias(waitingList, "own");
  const ownPosition = db
    .select({ position: own.position })
    .from(own)
    .where(and(eq(own.ticketTypeId, ticketType.id), eq(own.userId, userId)));
  return db
    .select({
      type: ticketType,
      taken: count(ticket.id),
      mine: sql`count(*) filter (where ${ticket.userId} = ${userId})`.mapWith(Number),
      waiting: db.$count(waitingList, inLine),
      place: db.$count(waitingList, and(inLine, lte(waitingList.position, ownPosition))),
    })
    .from(ticketType)
    .leftJoin(ticket, and(eq(ticket.ticketTypeId, ticketType.id), isNull(ticket.cancelledAt)))
    .where(eq(ticketType.eventId, eventId))
    .groupBy(ticketType.id)
    .orderBy(asc(ticketType.createdAt), asc(ticketType.id));
}

type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0];

/** Every change to the number of places locks this row first, so they happen one after the other. */
async function lockType(tx: Transaction, where: SQL | undefined) {
  const [type] = await tx.select().from(ticketType).where(where).for("update");
  return type;
}

/** Several at once, always in the same order, so that two changes never wait for each other. */
export function lockTypes(tx: Transaction, where: SQL | undefined) {
  return tx.select().from(ticketType).where(where).orderBy(asc(ticketType.id)).for("update");
}

/** Returns the title of the event, or the reason why it failed. */
export async function claimTickets(typeId: string, userId: string, amount: number) {
  const t = await getTranslations("errors");
  return changePlaces(async (tx, serve): Promise<{ title: string } | { error: string }> => {
    const type = await lockType(tx, eq(ticketType.id, typeId));
    if (!type) return { error: t("ticketGone") };
    await serve(type); // whoever is in line goes first, also when nobody served them when a place came free

    const now = new Date();
    // Locked, so that cancelEvent waits for this claim and tells its owner too, or this claim sees the cancellation.
    const [fuif] = await tx
      .select({ title: event.title })
      .from(event)
      .where(and(eq(event.id, type.eventId), eq(event.status, "published"), gt(event.endsAt, now)))
      .for("share");
    if (!fuif) return { error: t("claimClosed") };

    const all = await tx.$count(ticket, taken(typeId));
    const state = saleState(type, all, now);
    if (state === "ended") return { error: t("claimEnded") };
    if (state === "not_started") return { error: t("claimNotStarted") };
    if (state === "sold_out") return { error: t("claimSoldOut") };
    if (all + amount > type.capacity) {
      return { error: t("claimTooMany", { left: type.capacity - all }) };
    }
    const mine = await tx.$count(ticket, and(taken(typeId), eq(ticket.userId, userId)));
    if (mine + amount > type.maxPerUser) {
      return { error: t("claimMaximum", { most: type.maxPerUser, mine }) };
    }

    await tx
      .insert(ticket)
      .values(Array.from({ length: amount }, () => ({ ticketTypeId: typeId, eventId: type.eventId, userId })));
    const [holder] = await tx.select().from(user).where(eq(user.id, userId));
    const { title } = fuif;
    const mail = translator(holder.locale, "mail");
    const url = siteUrl(holder.locale, "/tickets");
    await queueMail(tx, [
      {
        to: holder.email,
        subject: mail("ticketsSubject", { title }),
        text: mail("ticketsBody", { name: holder.name, title, url }),
      },
    ]);
    return { title };
  });
}

type TypeValues = Pick<
  typeof ticketType.$inferInsert,
  "name" | "capacity" | "maxPerUser" | "salesStartAt" | "salesEndAt"
>;

/** Returns the reason why it failed, if it did. */
export async function updateTicketType(eventId: string, typeId: string, values: TypeValues) {
  const t = await getTranslations("errors");
  return changePlaces(async (tx, serve) => {
    const type = await lockType(tx, and(eq(ticketType.id, typeId), eq(ticketType.eventId, eventId)));
    if (!type) return t("typeGone");
    const all = await tx.$count(ticket, taken(typeId));
    if (values.capacity < all) return t("capacityTooLow", { taken: all });
    await tx.update(ticketType).set(values).where(eq(ticketType.id, typeId));
    await serve({ ...type, ...values });
  });
}

/** Returns the reason why it failed, if it did. */
export async function deleteTicketType(eventId: string, typeId: string) {
  const t = await getTranslations("errors");
  return db.transaction(async (tx) => {
    const type = await lockType(tx, and(eq(ticketType.id, typeId), eq(ticketType.eventId, eventId)));
    if (!type) return;
    // Tickets that were given back count too: they still refer to the type.
    if (await tx.$count(ticket, eq(ticket.ticketTypeId, typeId))) {
      return t("typeInUse");
    }
    await tx.delete(ticketType).where(eq(ticketType.id, typeId));
  });
}

/** False when the ticket is not theirs, was scanned or given back, or when the event has ended. */
export async function giveBackTicket(ticketId: string, userId: string) {
  const running = db
    .select()
    .from(event)
    .where(and(eq(event.id, ticket.eventId), gt(event.endsAt, new Date())));
  const typeId = db.select({ id: ticket.ticketTypeId }).from(ticket).where(eq(ticket.id, ticketId));
  return changePlaces(async (tx, serve) => {
    const type = await lockType(tx, inArray(ticketType.id, typeId));
    if (!type) return false;
    const { rowCount } = await tx
      .update(ticket)
      .set({ cancelledAt: new Date() })
      .where(
        and(
          eq(ticket.id, ticketId),
          eq(ticket.userId, userId),
          isNull(ticket.cancelledAt),
          isNull(ticket.scannedAt),
          exists(running),
        ),
      );
    if (rowCount !== 1) return false;
    // Otherwise they could get the same place back.
    await tx.delete(waitingList).where(and(eq(waitingList.ticketTypeId, type.id), eq(waitingList.userId, userId)));
    await serve(type);
    return true;
  });
}

/** Returns the reason why it failed, if it did. */
export async function joinWaitingList(typeId: string, userId: string) {
  const t = await getTranslations("errors");
  return changePlaces(async (tx, serve) => {
    const type = await lockType(tx, eq(ticketType.id, typeId));
    if (!type) return t("ticketGone");
    await serve(type);
    const now = new Date();
    // Locked, so that cancelEvent waits and tells them too, or this sees the cancellation.
    const [fuif] = await tx
      .select({ id: event.id })
      .from(event)
      .where(and(eq(event.id, type.eventId), eq(event.status, "published"), gt(event.endsAt, now)))
      .for("share");
    if (!fuif) return t("claimClosed");
    const state = saleState(type, await tx.$count(ticket, taken(typeId)), now);
    if (state === "ended") return t("claimEnded");
    if (state !== "sold_out") return t("notSoldOut");
    const mine = await tx.$count(ticket, and(taken(typeId), eq(ticket.userId, userId)));
    if (mine >= type.maxPerUser) return t("claimMaximum", { most: type.maxPerUser, mine });
    await tx.insert(waitingList).values({ ticketTypeId: typeId, userId }).onConflictDoNothing();
  });
}

/** Locked, because a free place that finds the first in line just gone would stay empty. */
export async function leaveWaitingList(typeId: string, userId: string) {
  await db.transaction(async (tx) => {
    await lockType(tx, eq(ticketType.id, typeId));
    await tx.delete(waitingList).where(and(eq(waitingList.ticketTypeId, typeId), eq(waitingList.userId, userId)));
  });
}

/** For an event that is open again after it was over: places that came free meanwhile were not given away. */
export async function serveEvent(eventId: string) {
  await changePlaces(async (tx, serve) => {
    const types = await lockTypes(tx, eq(ticketType.eventId, eventId));
    for (const type of types) await serve(type);
  });
}

/** Someone's own tickets, without those they gave back. */
export function getMyTickets(userId: string) {
  return db
    .select({ ticket, typeName: ticketType.name, event })
    .from(ticket)
    .innerJoin(ticketType, eq(ticketType.id, ticket.ticketTypeId))
    .innerJoin(event, eq(event.id, ticket.eventId))
    .where(and(eq(ticket.userId, userId), isNull(ticket.cancelledAt)))
    .orderBy(asc(event.startsAt), asc(ticket.createdAt), asc(ticket.id));
}

/** Lets "zoe" find "Zoë". */
const plain = (value: unknown) => sql`regexp_replace(normalize(${value}::text, NFD), ${"[\u0300-\u036f]"}, '', 'g')`;

/** Tickets that are not given back, by name of the holder. */
export function getGuests(eventId: string, search = "", limit?: number) {
  const term = `%${search.replace(/[\\%_]/g, "\\$&")}%`;
  const query = db
    .select({
      ticketId: ticket.id,
      name: user.name,
      username: user.username,
      typeName: ticketType.name,
      createdAt: ticket.createdAt,
      scannedAt: ticket.scannedAt,
    })
    .from(ticket)
    .innerJoin(ticketType, eq(ticketType.id, ticket.ticketTypeId))
    .innerJoin(user, eq(user.id, ticket.userId))
    .where(
      and(
        eq(ticket.eventId, eventId),
        isNull(ticket.cancelledAt),
        search ? sql`${plain(sql`(${user.name} || ' ' || ${user.username})`)} ilike ${plain(term)}` : undefined,
      ),
    )
    .orderBy(asc(user.name), asc(user.username), asc(ticket.createdAt), asc(ticket.id));
  return limit ? query.limit(limit) : query;
}

/** `inside` is everyone who came in, with or without a ticket; nobody counts who leaves. */
export async function getScanCount(eventId: string) {
  const [counts] = await db
    .select({ total: count(ticket.id), scanned: count(ticket.scannedAt), walkIns: event.walkIns })
    .from(event)
    .leftJoin(ticket, and(eq(ticket.eventId, event.id), isNull(ticket.cancelledAt)))
    .where(eq(event.id, eventId))
    .groupBy(event.id);
  return { ...counts, inside: counts.scanned + counts.walkIns };
}

/** Counts someone without a ticket in, or takes one back. Added up in the database, so no tap is lost. */
export async function countWalkIn(eventId: string, change: 1 | -1) {
  await db
    .update(event)
    .set({
      walkIns: sql`greatest(${event.walkIns} + ${change}, 0)`,
      updatedAt: sql`${event.updatedAt}`, // calendars and search engines take this for a change of the party
    })
    .where(eq(event.id, eventId));
}

/**
 * Checks a ticket in, by its secret code or by id (picked from the guest list).
 * One conditional update: when two phones scan the same ticket, only one of them gets the row.
 */
export async function checkIn(eventId: string, by: { code: string } | { ticketId: string }, scannerId: string) {
  const isTicket = "code" in by ? eq(ticket.code, by.code) : eq(ticket.id, by.ticketId);
  const now = new Date();
  const { rowCount } = await db
    .update(ticket)
    .set({ scannedAt: now, scannedById: scannerId })
    .where(and(isTicket, eq(ticket.eventId, eventId), isNull(ticket.cancelledAt), isNull(ticket.scannedAt)));

  const [found] = await db
    .select({ ticket, typeName: ticketType.name, name: user.name })
    .from(ticket)
    .innerJoin(ticketType, eq(ticketType.id, ticket.ticketTypeId))
    .leftJoin(user, eq(user.id, ticket.userId))
    .where(isTicket);
  if (!found) return { status: "unknown" } as const;
  // No name: the guest of another organisation is none of this scanner's business.
  if (found.ticket.eventId !== eventId) return { status: "wrong_event" } as const;
  const { typeName } = found;
  const ticketId = found.ticket.id;
  const name = found.name ?? undefined; // none when the account was deleted after the scan
  if (rowCount === 1) return { status: "valid", name, typeName, ticketId, scannedAt: now } as const;
  const { scannedAt } = found.ticket;
  if (scannedAt) return { status: "already", name, typeName, ticketId, scannedAt } as const;
  // No name: the organisation only sees who holds the ticket now.
  if (found.ticket.passedOn) return { status: "passed_on", typeName } as const;
  if (found.ticket.cancelledAt) return { status: "cancelled", name, typeName } as const;
  return checkIn(eventId, by, scannerId); // another phone undid its check-in between the two queries
}

/**
 * Makes a ticket valid again, but only undoes the check-in of `scannedAt`: a newer one stays.
 * Without an account behind it the ticket stays scanned, because nobody could use it or give it back.
 * True when the ticket is not checked in, also when someone else undid it first.
 */
export async function undoCheckIn(eventId: string, ticketId: string, scannedAt: Date) {
  const isTicket = and(eq(ticket.id, ticketId), eq(ticket.eventId, eventId));
  await db
    .update(ticket)
    .set({ scannedAt: null, scannedById: null })
    .where(and(isTicket, eq(ticket.scannedAt, scannedAt), isNotNull(ticket.userId)));
  return (await db.$count(ticket, and(isTicket, isNull(ticket.scannedAt)))) === 1;
}
