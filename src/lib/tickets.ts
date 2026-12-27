import { and, asc, count, eq, exists, gt, isNull, sql, type SQL } from "drizzle-orm";
import { getTranslations } from "next-intl/server";
import { db } from "@/db";
import { event, organisation, ticket, ticketType, user } from "@/db/schema";
import { getRole } from "./organisations";
import { saleState } from "./ticket-rules";
import { isUuid } from "./validation";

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

/** The ticket types of an event with the number of places taken, and how many of those by `userId`. */
export function getTicketTypes(eventId: string, userId = "") {
  return db
    .select({
      type: ticketType,
      taken: count(ticket.id),
      mine: sql`count(*) filter (where ${ticket.userId} = ${userId})`.mapWith(Number),
    })
    .from(ticketType)
    .leftJoin(ticket, and(eq(ticket.ticketTypeId, ticketType.id), isNull(ticket.cancelledAt)))
    .where(eq(ticketType.eventId, eventId))
    .groupBy(ticketType.id)
    .orderBy(asc(ticketType.createdAt), asc(ticketType.id));
}

type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0];

/** Every change to the number of places locks this row first, so they happen one after the other. */
export async function lockType(tx: Transaction, where: SQL | undefined) {
  const [type] = await tx.select().from(ticketType).where(where).for("update");
  return type;
}

export const taken = (typeId: string) => and(eq(ticket.ticketTypeId, typeId), isNull(ticket.cancelledAt));

/** Returns the title of the event, or the reason why it failed. */
export async function claimTickets(typeId: string, userId: string, amount: number) {
  const t = await getTranslations("errors");
  return db.transaction(async (tx): Promise<{ title: string } | { error: string }> => {
    const type = await lockType(tx, eq(ticketType.id, typeId));
    if (!type) return { error: t("ticketGone") };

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
    return { title: fuif.title };
  });
}

type TypeValues = Pick<
  typeof ticketType.$inferInsert,
  "name" | "capacity" | "maxPerUser" | "salesStartAt" | "salesEndAt"
>;

/** Returns the reason why it failed, if it did. */
export async function updateTicketType(eventId: string, typeId: string, values: TypeValues) {
  const t = await getTranslations("errors");
  return db.transaction(async (tx) => {
    const type = await lockType(tx, and(eq(ticketType.id, typeId), eq(ticketType.eventId, eventId)));
    if (!type) return t("typeGone");
    const all = await tx.$count(ticket, taken(typeId));
    if (values.capacity < all) return t("capacityTooLow", { taken: all });
    await tx.update(ticketType).set(values).where(eq(ticketType.id, typeId));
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
  const { rowCount } = await db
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
  return rowCount === 1;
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

export async function getScanCount(eventId: string) {
  const [counts] = await db
    .select({ total: count(), scanned: count(ticket.scannedAt) })
    .from(ticket)
    .where(and(eq(ticket.eventId, eventId), isNull(ticket.cancelledAt)));
  return counts;
}

/**
 * Checks a ticket in, by its secret code or by id (picked from the guest list).
 * One conditional update: when two phones scan the same ticket, only one of them gets the row.
 */
export async function checkIn(eventId: string, by: { code: string } | { ticketId: string }, scannerId: string) {
  const isTicket = "code" in by ? eq(ticket.code, by.code) : eq(ticket.id, by.ticketId);
  const { rowCount } = await db
    .update(ticket)
    .set({ scannedAt: new Date(), scannedById: scannerId })
    .where(and(isTicket, eq(ticket.eventId, eventId), isNull(ticket.cancelledAt), isNull(ticket.scannedAt)));

  const [found] = await db
    .select({ ticket, typeName: ticketType.name, name: user.name })
    .from(ticket)
    .innerJoin(ticketType, eq(ticketType.id, ticket.ticketTypeId))
    .innerJoin(user, eq(user.id, ticket.userId))
    .where(isTicket);
  if (!found) return { status: "unknown" } as const;
  // No name: the guest of another organisation is none of this scanner's business.
  if (found.ticket.eventId !== eventId) return { status: "wrong_event" } as const;
  const { name, typeName } = found;
  if (rowCount === 1) return { status: "valid", name, typeName } as const;
  if (found.ticket.scannedAt) return { status: "already", name, typeName, at: found.ticket.scannedAt } as const;
  // No name: the organisation only sees who holds the ticket now.
  if (found.ticket.passedOn) return { status: "passed_on", typeName } as const;
  return { status: "cancelled", name, typeName } as const;
}
