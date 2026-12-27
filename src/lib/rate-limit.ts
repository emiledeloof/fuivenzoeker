import { lt, sql } from "drizzle-orm";
import { db } from "@/db";
import { actionLimit } from "@/db/schema";
import type { Transaction } from "./friends";

/**
 * Counts one attempt for `key`; false once there were more than `limit` within the window.
 * With a transaction as `client`, an attempt that is rolled back does not count.
 * Throws when the database is unreachable, so an attempt that was not counted never goes through.
 */
export async function withinLimit(
  key: string,
  limit: number,
  windowSeconds: number,
  client: typeof db | Transaction = db,
) {
  const resetsAt = sql`now() + make_interval(secs => ${windowSeconds})`;
  const expired = sql`${actionLimit.resetsAt} <= now()`;
  // One statement, so parallel attempts in any container are counted one by one.
  const [{ count }] = await client
    .insert(actionLimit)
    .values({ key, count: 1, resetsAt })
    .onConflictDoUpdate({
      target: actionLimit.key,
      set: {
        count: sql`case when ${expired} then 1 else ${actionLimit.count} + 1 end`,
        resetsAt: sql`case when ${expired} then ${resetsAt} else ${actionLimit.resetsAt} end`,
      },
    })
    .returning({ count: actionLimit.count });
  // Not in a transaction: two of those could wait for each other's rows.
  if (count === 1 && client === db) await db.delete(actionLimit).where(lt(actionLimit.resetsAt, sql`now()`));
  return count <= limit;
}
