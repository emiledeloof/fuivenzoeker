import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { member } from "@/db/schema";

/** The user's role in the organisation, or null. */
export async function getRole(organisationId: string, userId: string, tx: Pick<typeof db, "query"> = db) {
  const found = await tx.query.member.findFirst({
    where: and(eq(member.organisationId, organisationId), eq(member.userId, userId)),
  });
  return found?.role ?? null;
}
