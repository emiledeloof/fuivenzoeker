import { and, eq, isNull } from "drizzle-orm";
import { report, type event } from "@/db/schema";
import { findListed } from "./check-text";
import type { Transaction } from "./friends";

type Target = { userId: string } | { eventId: string } | { organisationId: string };

/** What visitors read about a party. */
export const eventTexts = (values: typeof event.$inferSelect) => [
  values.title,
  values.description,
  values.venue,
  values.address,
  values.city,
  values.cloakroom,
  values.transport,
];

/**
 * Shows a moderator texts with a word of the word list, and changes nothing else. `before` holds the same texts as they
 * were, so what a moderator found fine does not come back until it changes.
 * Call it in the transaction that made or locked the target: that leaves one open flag per target.
 */
export async function flagTexts(tx: Transaction, target: Target, texts: string[], before: string[] = []) {
  if (!texts.some((text, i) => text !== before[i] && findListed(text))) return;
  const [[kind, id]] = Object.entries(target) as ["userId" | "eventId" | "organisationId", string][];
  // A new row, so a moderator who still sees the old text cannot close this one. It keeps its place in the queue.
  const [open] = await tx
    .delete(report)
    .where(and(eq(report[kind], id), eq(report.automatic, true), isNull(report.resolvedAt)))
    .returning();
  const reason = texts.map(findListed).filter(Boolean).join("\n");
  await tx.insert(report).values({ ...target, automatic: true, reason, createdAt: open?.createdAt });
}
