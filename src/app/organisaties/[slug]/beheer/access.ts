import { and, eq } from "drizzle-orm";
import { notFound } from "next/navigation";
import { db } from "@/db";
import { event, organisation } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { isUuid } from "@/lib/validation";
import { getRole } from "@/lib/organisations";

/** For pages and actions: everyone else gets a 404. */
export async function requireMember(slug: string) {
  const user = await requireUser();
  const found = await db.query.organisation.findFirst({ where: eq(organisation.slug, slug) });
  const role = found && (await getRole(found.id, user.id));
  if (!role) notFound();
  return { user, organisation: found, role };
}

export async function requireAdmin(slug: string) {
  const access = await requireMember(slug);
  if (access.role !== "admin") notFound();
  return access;
}

/** An event of this organisation, for its admins. */
export async function requireEvent(slug: string, id: string) {
  const access = await requireAdmin(slug);
  const found = isUuid(id)
    ? await db.query.event.findFirst({
        where: and(eq(event.id, id), eq(event.organisationId, access.organisation.id)),
      })
    : undefined;
  if (!found) notFound();
  return { ...access, event: found };
}
