import { eq } from "drizzle-orm";
import { moderatorDecision, user } from "@/db/schema";
import { translator } from "@/i18n/messages";
import type { Transaction } from "./friends";
import { queueMail, siteUrl } from "./mail";

/** Mails every moderator in their own language. */
export async function mailModerators(
  tx: Transaction,
  kind: "waiting" | "renamed" | "reported" | "held",
  { organisation = "", previous = "", path }: { organisation?: string; previous?: string; path: string },
) {
  const moderators = await tx
    .select({ email: user.email, locale: user.locale })
    .from(user)
    .where(eq(user.isModerator, true));
  await queueMail(
    tx,
    moderators.map(({ email, locale }) => {
      const t = translator(locale, "mail");
      return {
        to: email,
        subject: t(`${kind}Subject`, { organisation }),
        text: t(`${kind}Body`, { organisation, previous, url: siteUrl(locale, path) }),
      };
    }),
  );
}

type Decision = Pick<typeof moderatorDecision.$inferInsert, "moderatorId" | "decision" | "target">;

export async function recordDecision(tx: Transaction, decision: Decision) {
  await tx.insert(moderatorDecision).values(decision);
}
