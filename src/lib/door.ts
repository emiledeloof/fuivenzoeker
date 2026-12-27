import { createHash } from "node:crypto";
import { and, asc, eq, isNotNull, isNull, sql } from "drizzle-orm";
import { db } from "@/db";
import { doorAction, ticket, ticketType } from "@/db/schema";

/** What a phone at the door knows of a valid ticket: id, hash of the code, name of the type and whether it was scanned. */
export type DoorTicket = [id: string, hash: string, typeName: string, scanned: boolean];

/** Tickets whose id starts with the same two characters travel together, with a version that says what is in there. */
export type Buckets = Record<string, { version: string; tickets: DoorTicket[] }>;

const BUCKETS = Array.from({ length: 256 }, (_, i) => i.toString(16).padStart(2, "0"));
const TICKETS_PER_ANSWER = 1000; // so that a slow connection gets the list in pieces

type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0];

/** False when a phone already sent the action with this id: its answer got lost. A repeat waits for the first one. */
export async function actOnce(tx: Transaction, eventId: string, id: string) {
  const { rowCount } = await tx.insert(doorAction).values({ eventId, id }).onConflictDoNothing();
  return rowCount === 1;
}

/** Undoes the scan with this id. When it has not arrived yet, it does nothing once it does. */
export async function cancelScan(eventId: string, id: string) {
  await db.transaction(async (tx) => {
    await actOnce(tx, eventId, id);
    await tx
      .update(ticket)
      .set({ scannedAt: null, scannedById: null, scanId: null })
      .where(and(eq(ticket.eventId, eventId), eq(ticket.scanId, id), isNotNull(ticket.userId)));
  });
}

/**
 * The valid tickets that a phone does not know yet, given the versions it has.
 * Compares contents instead of times: an undone check-in or a deleted account leaves no time behind.
 * shortcut: reads every ticket of the party each time, keep the versions in the database above some 10 000 tickets.
 */
export async function getNewTickets(eventId: string, known: Record<string, unknown>) {
  const rows = await db
    .select({
      id: ticket.id,
      hash: sql<string>`encode(sha256(convert_to(${ticket.code}::text, 'UTF8')), 'hex')`,
      typeName: ticketType.name,
      scanned: sql<boolean>`${ticket.scannedAt} is not null`,
    })
    .from(ticket)
    .innerJoin(ticketType, eq(ticketType.id, ticket.ticketTypeId))
    .where(and(eq(ticket.eventId, eventId), isNull(ticket.cancelledAt)))
    .orderBy(asc(ticket.id));
  const all = new Map<string, DoorTicket[]>(BUCKETS.map((name) => [name, []]));
  for (const { id, hash, typeName, scanned } of rows) all.get(id.slice(0, 2))!.push([id, hash, typeName, scanned]);

  const buckets: Buckets = {};
  let size = 0;
  for (const [name, tickets] of all) {
    const version = tickets.length
      ? createHash("sha256").update(JSON.stringify(tickets)).digest("base64").slice(0, 8)
      : "";
    if ((known[name] ?? "") === version) continue;
    if (size >= TICKETS_PER_ANSWER) return { buckets, more: true };
    buckets[name] = { version, tickets };
    size += tickets.length;
  }
  return { buckets, more: false };
}
