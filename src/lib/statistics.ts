import { and, asc, count, countDistinct, desc, eq, lt, ne, sql } from "drizzle-orm";
import { db } from "@/db";
import { attendance, event, eventLike, ticket, ticketType, waitingList } from "@/db/schema";
import { ZONE } from "./dates";
import { getScanCount } from "./tickets";

type Party = Pick<typeof event.$inferSelect, "id" | "startsAt">;

/** The main numbers of a party. A ticket that was passed on is a cancelled row and a new one, so it is still one taken. */
export async function getTotals(eventId: string) {
  const [types, likes, going, door] = await Promise.all([
    db
      .select({
        id: ticketType.id,
        name: ticketType.name,
        capacity: ticketType.capacity,
        taken: sql`count(${ticket.id}) filter (where ${ticket.cancelledAt} is null)`.mapWith(Number),
        givenBack: sql`count(${ticket.cancelledAt}) filter (where not ${ticket.passedOn})`.mapWith(Number),
        passedOn: sql`count(*) filter (where ${ticket.passedOn})`.mapWith(Number),
      })
      .from(ticketType)
      .leftJoin(ticket, eq(ticket.ticketTypeId, ticketType.id))
      .where(eq(ticketType.eventId, eventId))
      .groupBy(ticketType.id)
      .orderBy(asc(ticketType.createdAt), asc(ticketType.id)),
    db.$count(eventLike, eq(eventLike.eventId, eventId)),
    db.$count(attendance, eq(attendance.eventId, eventId)),
    getScanCount(eventId),
  ]);
  const sum = (key: "capacity" | "taken" | "givenBack" | "passedOn") =>
    types.reduce((total, type) => total + type[key], 0);
  const taken = sum("taken");
  return {
    types,
    taken,
    free: sum("capacity") - taken,
    givenBack: sum("givenBack"),
    passedOn: sum("passedOn"),
    likes,
    going,
    door,
  };
}

/** People, not places in line: someone can wait for several types. */
export async function countWaiting(eventId: string) {
  const [{ people }] = await db
    .select({ people: countDistinct(waitingList.userId) })
    .from(waitingList)
    .innerJoin(ticketType, eq(ticketType.id, waitingList.ticketTypeId))
    .where(eq(ticketType.eventId, eventId));
  return people;
}

/**
 * Tickets taken per Belgian day, also those given back since; for ticketRows.
 * Passing on adds a row on the day it cancels one, so that day gets one less.
 */
export async function getTicketDays(eventId: string) {
  const { rows } = await db.execute<{ day: string; count: number }>(sql`
    select (change.at at time zone ${ZONE})::date::text as day, sum(change.amount)::int as count
    from ${ticket}
    cross join lateral (values
      (${ticket.createdAt}, 1),
      (case when ${ticket.passedOn} then ${ticket.cancelledAt} end, -1)
    ) as change (at, amount)
    where ${ticket.eventId} = ${eventId} and change.at is not null
    group by 1
    order by 1`);
  return rows;
}

/** Check-ins per quarter of an hour, for arrivalRows. */
export function getArrivals(eventId: string) {
  const at = sql`floor(extract(epoch from ${ticket.scannedAt}) / 900) * 900000`.mapWith(Number);
  return db
    .select({ at, count: count() })
    .from(ticket)
    .where(and(eq(ticket.eventId, eventId), sql`${ticket.scannedAt} is not null`))
    .groupBy(sql`1`)
    .orderBy(sql`1`);
}

/** Parties of the same organisation that are over and began before this one, the latest first. */
export function getEarlierParties(party: Party & { organisationId: string }) {
  return db
    .select({ id: event.id, title: event.title, startsAt: event.startsAt })
    .from(event)
    .where(
      and(
        eq(event.organisationId, party.organisationId),
        eq(event.status, "published"),
        ne(event.id, party.id),
        lt(event.startsAt, party.startsAt),
        lt(event.endsAt, new Date()),
      ),
    )
    .orderBy(desc(event.startsAt), asc(event.id));
}

/** The tickets that were valid for `earlier` when it was as far from its start, on the Belgian clock, as `party` is now. */
export function countTakenThen(earlier: Party, party: Party, now: Date) {
  const local = (date: Date) => sql`(${date.toISOString()}::timestamptz at time zone ${ZONE})`;
  const then = sql`((${local(earlier.startsAt)} - (${local(party.startsAt)} - ${local(now)})) at time zone ${ZONE})`;
  return db.$count(
    ticket,
    and(
      eq(ticket.eventId, earlier.id),
      sql`${ticket.createdAt} <= ${then}`,
      sql`(${ticket.cancelledAt} is null or ${ticket.cancelledAt} > ${then})`,
    ),
  );
}
