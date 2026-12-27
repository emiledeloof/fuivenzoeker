import { and, eq } from "drizzle-orm";
import { notFound } from "next/navigation";
import { db } from "@/db";
import { event } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { isUuid } from "@/lib/validation";
import { getRole } from "@/lib/organisations";
import { canEdit } from "@/lib/roles";
import { findOrganisation } from "../find-organisation";

/** For pages and actions: everyone else gets a 404. */
export async function requireMember(slug: string) {
  const user = await requireUser();
  const found = await findOrganisation(slug);
  const role = found && (await getRole(found.id, user.id));
  if (!role) notFound();
  return { user, organisation: found, role };
}

export async function requireAdmin(slug: string) {
  const access = await requireMember(slug);
  if (access.role !== "admin") notFound();
  return access;
}

/** Admins and editors. */
export async function requireEditor(slug: string) {
  const access = await requireMember(slug);
  if (!canEdit(access.role)) notFound();
  return access;
}

/** An event of this organisation, for its admins and editors. */
export async function requireEvent(slug: string, id: string) {
  const access = await requireEditor(slug);
  const found = isUuid(id)
    ? await db.query.event.findFirst({
        where: and(eq(event.id, id), eq(event.organisationId, access.organisation.id)),
      })
    : undefined;
  if (!found) notFound();
  return { ...access, event: found };
}
