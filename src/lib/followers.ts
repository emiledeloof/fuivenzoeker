import { sql } from "drizzle-orm";
import { event, follower, notification, user } from "@/db/schema";
import type { Transaction } from "./friends";

/** Call this only in the transaction that publishes the event for the first time. */
export async function notifyFollowers(tx: Transaction, eventId: string) {
  // One statement that stays in Postgres, however many followers there are.
  // The lock skips an account that is deleted right now, which would otherwise make the publishing fail.
  await tx.execute(sql`
    insert into ${notification} (user_id, type, event_id, organisation_id)
    select ${follower.userId}, 'event_published', ${event.id}, ${event.organisationId}
    from ${event}
    join ${follower} on ${follower.organisationId} = ${event.organisationId}
    join ${user} on ${user.id} = ${follower.userId}
    where ${event.id} = ${eventId}
    for key share of ${user}`);
}
