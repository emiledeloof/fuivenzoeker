import { and, eq, lt } from "drizzle-orm";
import { db } from "@/db";
import { memberInvitation, notification, session, user, verification } from "@/db/schema";

const DAY = 24 * 3_600_000;

/** Deletes what nobody needs any more. The privacy page names these periods. */
export async function cleanUp(now = new Date()) {
  const daysAgo = (days: number) => new Date(now.getTime() - days * DAY);
  await db.delete(user).where(and(eq(user.emailVerified, false), lt(user.createdAt, daysAgo(7))));
  await db.delete(notification).where(lt(notification.createdAt, daysAgo(365)));
  for (const table of [session, verification, memberInvitation]) {
    await db.delete(table).where(lt(table.expiresAt, now));
  }
}
