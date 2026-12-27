import { and, asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { event, ticketType } from "@/db/schema";
import { isUuid } from "./validation";

/** The party to copy and its ticket types, null when this organisation does not have it. The caller checks the role. */
export async function findSource(organisationId: string, id: unknown) {
  if (!isUuid(id)) return null;
  const found = await db.query.event.findFirst({
    where: and(eq(event.id, id), eq(event.organisationId, organisationId)),
  });
  if (!found) return null;
  const types = await db
    .select({
      name: ticketType.name,
      capacity: ticketType.capacity,
      maxPerUser: ticketType.maxPerUser,
      createdAt: ticketType.createdAt, // they are shown in this order
    })
    .from(ticketType)
    .where(eq(ticketType.eventId, id))
    .orderBy(asc(ticketType.createdAt), asc(ticketType.id));
  return { event: found, types };
}
