"use server";

import { and, eq, isNotNull, isNull, ne } from "drizzle-orm";
import { getTranslations } from "next-intl/server";
import { refresh } from "next/cache";
import { notFound } from "next/navigation";
import { after } from "next/server";
import type { ActionState } from "@/components/action-form";
import { db } from "@/db";
import { event, notification, organisation, report, user } from "@/db/schema";
import { localePath } from "@/i18n/locales";
import { deleteOrganisation, deleteUser } from "@/lib/account";
import { requireUser } from "@/lib/auth";
import { cancelEvent } from "@/lib/events";
import { sendMail } from "@/lib/mail";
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
    userId: () => db.$count(user, and(eq(user.id, id), eq(user.emailVerified, true))),
    eventId: () => db.$count(event, and(eq(event.id, id), ne(event.status, "draft"))),
    organisationId: () => db.$count(organisation, and(eq(organisation.id, id), isNotNull(organisation.approvedAt))),
  };
  if (!(await targets[kind]())) return gone;

  if (!(await withinLimit(`report:${reporterId}`, 10, 3600))) {
    return { error: t("tooManyReports") };
  }

  const added = await db.transaction(async (tx) => {
    // One at a time per reporter, so a double click cannot slip past the check below.
    await tx.select({ id: user.id }).from(user).where(eq(user.id, reporterId)).for("no key update");
    const open = and(eq(report.reporterId, reporterId), eq(report[kind], id), isNull(report.resolvedAt));
    if (await tx.$count(report, open)) return false;
    await tx.insert(report).values({ reporterId, [kind]: id, reason });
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

/** In the background: a mail that fails never undoes the decision. */
function mailCreator(
  { createdById, name }: typeof organisation.$inferSelect,
  kind: "approved" | "refused",
  path: string,
  reason = "",
) {
  if (!createdById) return; // the account is deleted
  after(async () => {
    const creator = await db.query.user.findFirst({ where: eq(user.id, createdById) });
    if (!creator) return;
    const t = await getTranslations({ locale: creator.locale, namespace: "mail" });
    const url = process.env.BETTER_AUTH_URL + localePath(creator.locale, path);
    await sendMail(
      creator.email,
      t(`${kind}Subject`, { organisation: name }),
      t(`${kind}Body`, { name: creator.name, organisation: name, reason, url }),
    ).catch((error) => console.error("Sending mail failed", error));
  });
}
// The actions below return the error to show, if any.

export async function approveOrganisation(id: string) {
  await requireModerator(id);
  const approved = await db.transaction(async (tx) => {
    const [updated] = await tx
      .update(organisation)
      .set({ approvedAt: new Date(), proof: "" }) // nobody needs the text after the check
      .where(and(eq(organisation.id, id), isNull(organisation.approvedAt)))
      .returning();
    if (updated?.createdById) {
      await tx
        .insert(notification)
        .values({ userId: updated.createdById, type: "organisation_approved", organisationId: id });
    }
    return updated;
  });
  if (!approved) return (await getTranslations("errors"))("alreadyDecided");
  mailCreator(approved, "approved", `/organisaties/${approved.slug}/beheer`);
  refresh();
}

export async function refuseOrganisation(id: string, form: FormData): Promise<ActionState> {
  await requireModerator(id);
  const t = await getTranslations("errors");
  const reason = parseText(form.get("reason"), 1000);
  if (!reason) return { error: t("refusalReason") };
  const found = await db.query.organisation.findFirst({ where: eq(organisation.id, id) });
  if (!found || !(await deleteOrganisation(id, true))) return { error: t("alreadyDecided") };
  mailCreator(found, "refused", "/organisaties/nieuw", reason);
  refresh();
  return {};
}

export async function resolveReport(reportId: string) {
  const { found, t } = await requireReport(reportId);
  if (!found) return t("reportGone");
  await db.update(report).set({ resolvedAt: new Date() }).where(eq(report.id, found.id));
  refresh();
}

export async function cancelReportedEvent(reportId: string) {
  const { found, t } = await requireReport(reportId);
  if (!found?.eventId) return t("reportGone");
  await cancelEvent(found.eventId); // false: someone else was first, the refreshed page shows it
  refresh();
}

export async function deleteReportedOrganisation(reportId: string) {
  const { found, t } = await requireReport(reportId);
  if (!found?.organisationId) return t("reportGone");
  await deleteOrganisation(found.organisationId);
  refresh();
}

export async function deleteReportedUser(reportId: string) {
  const { moderator, found, t } = await requireReport(reportId);
  if (!found?.userId) return t("reportGone");
  const target = await db.query.user.findFirst({ where: eq(user.id, found.userId) });
  if (!target) return t("reportGone");
  if (target.id === moderator.id || target.isModerator) return t("cannotDeleteModerator");
  const orphaned = await deleteUser(target.id);
  if (orphaned.length) {
    return t("onlyAdmin", { names: orphaned.join(", ") });
  }
  refresh();
}
