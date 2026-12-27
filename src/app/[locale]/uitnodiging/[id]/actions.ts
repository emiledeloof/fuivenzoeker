"use server";

import { and, eq, gt, sql } from "drizzle-orm";
import { getTranslations } from "next-intl/server";
import type { ActionState } from "@/components/action-form";
import { db } from "@/db";
import { member, memberInvitation, organisation } from "@/db/schema";
import { localeRedirect } from "@/i18n/redirect";
import { requireUser } from "@/lib/auth";
import { isUuid } from "@/lib/validation";

export async function acceptInvitation(id: string): Promise<ActionState> {
  const user = await requireUser();
  const slug =
    isUuid(id) &&
    (await db.transaction(async (tx) => {
      const [invitation] = await tx
        .delete(memberInvitation)
        .where(
          and(
            eq(memberInvitation.id, id),
            eq(memberInvitation.email, user.email),
            gt(memberInvitation.expiresAt, sql`now()`),
          ),
        )
        .returning();
      if (!invitation) return null;
      const { organisationId, role } = invitation;
      await tx
        .insert(member)
        .values({ organisationId, userId: user.id, role })
        .onConflictDoUpdate({
          target: [member.organisationId, member.userId],
          set: { role },
          setWhere: sql`excluded.role < ${member.role}`, // an invitation never takes access away
        });
      const [found] = await tx.select().from(organisation).where(eq(organisation.id, organisationId));
      return found.slug;
    }));
  if (!slug) return { error: (await getTranslations("errors"))("invitationGone") };
  return localeRedirect(`/organisaties/${slug}/beheer`);
}
