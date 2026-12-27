"use server";

import { and, eq, gt, isNotNull, isNull, ne, sql } from "drizzle-orm";
import { getTranslations } from "next-intl/server";
import { refresh } from "next/cache";
import { notFound } from "next/navigation";
import type { ActionState } from "@/components/action-form";
import { db } from "@/db";
import { event, notification, organisation, report, session, user } from "@/db/schema";
import { translator } from "@/i18n/messages";
import { deleteOrganisation } from "@/lib/account";
import { requireUser } from "@/lib/auth";
import { decideMessage } from "@/lib/event-messages";
import { cancelEvent } from "@/lib/events";
import type { Transaction } from "@/lib/friends";
import { queueMail, siteUrl } from "@/lib/mail";
import { mailModerators, recordDecision } from "@/lib/moderators";
import { withinLimit } from "@/lib/rate-limit";
import { isUuid, parseText } from "@/lib/validation";

export type ReportState = { error?: string; done?: boolean };

export async function createReport(target: unknown, form: FormData): Promise<ReportState> {
  const { id: reporterId } = await requireUser();
  const t = await getTranslations("errors");

  const reason = parseText(form.get("reason"), 1000);
  if (!reason) return { error: t("reportReason") };

  const gone = { error: t("reportTargetGone") };
  const [[kind, id] = [], ...rest] = Object.entries(Object(target));
  if (rest.length || typeof id !== "string") return gone;
  if (kind !== "userId" && kind !== "eventId" && kind !== "organisationId") return gone;
  if (kind === "userId" ? !/^\w{1,64}$/.test(id) || id === reporterId : !isUuid(id)) return gone;

  const targets = {
    userId: () => db.$count(user, and(eq(user.id, id), eq(user.emailVerified, true), isNull(user.bannedAt))),
    eventId: () => db.$count(event, and(eq(event.id, id), ne(event.status, "draft"))),
    organisationId: () => db.$count(organisation, and(eq(organisation.id, id), isNotNull(organisation.approvedAt))),
  };
  if (!(await targets[kind]())) return gone;

  if (!(await withinLimit(`report:${reporterId}`, 10, 3600))) {
    return { error: t("tooManyReports") };
  }

  const added = await db.transaction(async (tx) => {
    // One at a time per target, so a double click cannot slip past the check below and only the first one mails.
    await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${`report:${id}`}, 0))`);
    const open = await tx
      .select({ reporterId: report.reporterId })
      .from(report)
      .where(and(eq(report[kind], id), eq(report.automatic, false), isNull(report.resolvedAt)));
    if (open.some((other) => other.reporterId === reporterId)) return false;
    await tx.insert(report).values({ reporterId, [kind]: id, reason });
    // Without a mail the report is still on the moderation page.
    if (open.length === 0 && (await withinLimit(`report-mail:all`, 10, 3600, tx))) {
      await mailModerators(tx, "reported", { path: "/moderatie" });
    }
    return true;
  });
  return added ? { done: true } : { error: t("alreadyReported") };
}

/** Everyone but a moderator gets the same answer as for a page that does not exist. */
async function requireModerator(id: string) {
  const moderator = await requireUser();
  if (!moderator.isModerator || !isUuid(id)) notFound();
  return moderator;
}

async function requireReport(reportId: string) {
  const moderator = await requireModerator(reportId);
  const found = await db.query.report.findFirst({ where: eq(report.id, reportId) });
  return { moderator, found, t: await getTranslations("errors") };
}

async function mailCreator(
  tx: Transaction,
  { createdById, name }: typeof organisation.$inferSelect,
  kind: "approved" | "refused",
  path: string,
  reason = "",
) {
  if (!createdById) return; // the account is deleted
  const [creator] = await tx.select().from(user).where(eq(user.id, createdById));
  if (!creator) return;
  const t = translator(creator.locale, "mail");
  const url = siteUrl(creator.locale, path);
  await queueMail(tx, [
    {
      to: creator.email,
      subject: t(`${kind}Subject`, { organisation: name }),
      text: t(`${kind}Body`, { name: creator.name, organisation: name, reason, url }),
    },
  ]);
}

// The actions below return the error to show, if any.

export async function approveOrganisation(id: string) {
  const { id: moderatorId } = await requireModerator(id);
  const approved = await db.transaction(async (tx) => {
    const [updated] = await tx
      .update(organisation)
      .set({ approvedAt: new Date(), proof: "" }) // nobody needs the text after the check
      .where(and(eq(organisation.id, id), isNull(organisation.approvedAt)))
      .returning();
    if (!updated) return false;
    if (updated.createdById) {
      await tx
        .insert(notification)
        .values({ userId: updated.createdById, type: "organisation_approved", organisationId: id });
    }
    await mailCreator(tx, updated, "approved", `/organisaties/${updated.slug}/beheer`);
    await recordDecision(tx, { moderatorId, decision: "organisation_approved", target: updated.slug });
    return true;
  });
  if (!approved) return (await getTranslations("errors"))("alreadyDecided");
  refresh();
}

export async function refuseOrganisation(id: string, form: FormData): Promise<ActionState> {
  const { id: moderatorId } = await requireModerator(id);
  const t = await getTranslations("errors");
  const reason = parseText(form.get("reason"), 1000);
  if (!reason) return { error: t("refusalReason") };
  const refused = await deleteOrganisation(id, true, async (tx, deleted) => {
    await mailCreator(tx, deleted, "refused", "/organisaties/nieuw", reason);
    await recordDecision(tx, { moderatorId, decision: "organisation_refused", target: deleted.slug });
  });
  if (!refused) return { error: t("alreadyDecided") };
  refresh();
  return {};
}

export async function decideHeldMessage(id: string, state: "sent" | "refused") {
  const { id: moderatorId } = await requireModerator(id);
  if (state !== "sent" && state !== "refused") notFound();
  const error = await decideMessage(id, moderatorId, state);
  if (error) return (await getTranslations("errors"))(error);
  refresh();
}

export async function resolveReport(reportId: string) {
  const { moderator, found, t } = await requireReport(reportId);
  if (!found) return t("reportGone");
  await db.transaction(async (tx) => {
    await tx.update(report).set({ resolvedAt: new Date() }).where(eq(report.id, found.id));
    await recordDecision(tx, { moderatorId: moderator.id, decision: "report_resolved", target: found.id });
  });
  refresh();
}

export async function cancelReportedEvent(reportId: string) {
  const { moderator, found, t } = await requireReport(reportId);
  if (!found?.eventId) return t("reportGone");
  // Nothing happens when someone else was first: the refreshed page shows it.
  await cancelEvent(found.eventId, (tx, { slug }) =>
    recordDecision(tx, { moderatorId: moderator.id, decision: "event_cancelled", target: slug }),
  );
  refresh();
}

export async function deleteReportedOrganisation(reportId: string) {
  const { moderator, found, t } = await requireReport(reportId);
  if (!found?.organisationId) return t("reportGone");
  const { organisationId } = found;
  // Cancelled first: that mails everyone with a ticket, while deleting makes the party vanish without a word.
  const upcoming = and(eq(event.organisationId, organisationId), gt(event.endsAt, new Date()));
  for (const { id } of await db.select({ id: event.id }).from(event).where(upcoming)) await cancelEvent(id);
  await deleteOrganisation(organisationId, false, (tx, { slug }) =>
    recordDecision(tx, { moderatorId: moderator.id, decision: "organisation_deleted", target: slug }),
  );
  refresh();
}

/** The account stays, so that its address cannot be used for a new one. */
export async function blockReportedUser(reportId: string) {
  const { moderator, found, t } = await requireReport(reportId);
  if (!found?.userId) return t("reportGone");
  const target = await db.query.user.findFirst({ where: eq(user.id, found.userId) });
  if (!target) return t("reportGone");
  if (target.id === moderator.id || target.isModerator) return t("cannotBlockModerator");
  await db.transaction(async (tx) => {
    const { rowCount } = await tx
      .update(user)
      .set({ bannedAt: new Date() })
      .where(and(eq(user.id, target.id), isNull(user.bannedAt)));
    if (!rowCount) return;
    await tx.delete(session).where(eq(session.userId, target.id));
    await recordDecision(tx, { moderatorId: moderator.id, decision: "user_blocked", target: target.id });
  });
  refresh();
}
