import { and, eq, inArray, isNotNull, isNull, or, sql } from "drizzle-orm";
import { db } from "@/db";
import { block, friendship, user } from "@/db/schema";

export type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0];

export type Relation = "self" | "none" | "requested" | "received" | "friends" | "blocked" | "blocked_by";

/** How `otherId` relates to the viewer. "blocked_by" wins: that viewer may not even see the profile. */
export async function getRelation(
  viewerId: string,
  otherId: string,
  client: typeof db | Transaction = db,
): Promise<Relation> {
  if (viewerId === otherId) return "self";
  const blocks = await client.select().from(block).where(betweenBlocks(viewerId, otherId));
  if (blocks.some((b) => b.blockerId === otherId)) return "blocked_by";
  if (blocks.length > 0) return "blocked";
  const [found] = await client.select().from(friendship).where(betweenFriends(viewerId, otherId));
  if (!found) return "none";
  if (found.acceptedAt) return "friends";
  return found.requesterId === viewerId ? "requested" : "received";
}

export const betweenFriends = (a: string, b: string) =>
  or(
    and(eq(friendship.requesterId, a), eq(friendship.addresseeId, b)),
    and(eq(friendship.requesterId, b), eq(friendship.addresseeId, a)),
  );

const betweenBlocks = (a: string, b: string) =>
  or(and(eq(block.blockerId, a), eq(block.blockedId, b)), and(eq(block.blockerId, b), eq(block.blockedId, a)));

/** Joins `user` as the other person in each of the user's friendships and requests. */
export const otherPerson = (userId: string) =>
  or(
    and(eq(friendship.requesterId, userId), eq(user.id, friendship.addresseeId)),
    and(eq(friendship.addresseeId, userId), eq(user.id, friendship.requesterId)),
  );

/** Accepted friends. Blocking deletes the friendship, so whoever the user blocked is never among them. */
export async function getFriends(userId: string) {
  return db
    .select({ id: user.id, name: user.name, username: user.username, image: user.image })
    .from(friendship)
    .innerJoin(user, otherPerson(userId))
    .where(and(isNotNull(friendship.acceptedAt), isNull(user.bannedAt)))
    .orderBy(user.name);
}

/** Runs changes between two users one at a time, so mutual requests, accepting and blocking cannot cross. */
export function changePair<T>(a: string, b: string, change: (tx: Transaction) => Promise<T>) {
  return db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${[a, b].sort().join()}, 0))`);
    return change(tx);
  });
}

/**
 * Stops these accounts from being deleted meanwhile. Call it before changing friendships, blocks, invitations or
 * notifications: deleting an account also locks the user first, so the two never wait for each other.
 */
export function lockUsers(tx: Transaction, ids: string[]) {
  return tx.select().from(user).where(inArray(user.id, ids)).orderBy(user.id).for("key share");
}
