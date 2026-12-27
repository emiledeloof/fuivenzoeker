import { eq } from "drizzle-orm";
import { cache } from "react";
import { db } from "@/db";
import { event, organisation } from "@/db/schema";
import { getSession } from "@/lib/auth";
import { getRole } from "@/lib/organisations";

/** The event with its organisation, or null when it does not exist for this visitor. */
export const findEvent = cache(async (slug: string) => {
  // Postgres refuses text with a NUL character.
  if (slug.includes("\0")) return null;
  const [found] = await db
    .select({ event, organisation })
    .from(event)
    .innerJoin(organisation, eq(organisation.id, event.organisationId))
    .where(eq(event.slug, slug));
  if (found?.event.status === "draft") {
    const session = await getSession();
    if (!session || !(await getRole(found.organisation.id, session.user.id))) return null;
  }
  return found ?? null;
});
