"use server";

import { and, eq, isNull, ne } from "drizzle-orm";
import { refresh } from "next/cache";
import { notFound } from "next/navigation";
import { db } from "@/db";
import { event, organisation, report, user } from "@/db/schema";
import { deleteOrganisation, deleteUser } from "@/lib/account";
import { requireUser } from "@/lib/auth";
import { cancelEvent } from "@/lib/events";
import { withinLimit } from "@/lib/rate-limit";
import { isUuid, parseText } from "@/lib/validation";

export type ReportState = { error?: string; done?: boolean };

export async function createReport(target: unknown, form: FormData): Promise<ReportState> {
  const { id: reporterId } = await requireUser();

  const reason = parseText(form.get("reason"), 1000);
  if (!reason) return { error: "Vertel in maximaal 1000 tekens wat er mis is." };

  const gone = { error: "Dit bestaat niet meer." };
  const [[kind, id] = [], ...rest] = Object.entries(Object(target));
  if (rest.length || typeof id !== "string") return gone;
  if (kind !== "userId" && kind !== "eventId" && kind !== "organisationId") return gone;
  if (kind === "userId" ? !/^\w{1,64}$/.test(id) || id === reporterId : !isUuid(id)) return gone;

  const targets = {
    userId: () => db.$count(user, and(eq(user.id, id), eq(user.emailVerified, true))),
    eventId: () => db.$count(event, and(eq(event.id, id), ne(event.status, "draft"))),
    organisationId: () => db.$count(organisation, eq(organisation.id, id)),
  };
  if (!(await targets[kind]())) return gone;

  if (!(await withinLimit(`report:${reporterId}`, 10, 3600))) {
    return { error: "Je hebt veel meldingen verstuurd. Probeer het later opnieuw." };
  }

  const added = await db.transaction(async (tx) => {
    // One at a time per reporter, so a double click cannot slip past the check below.
    await tx.select({ id: user.id }).from(user).where(eq(user.id, reporterId)).for("no key update");
    const open = and(eq(report.reporterId, reporterId), eq(report[kind], id), isNull(report.resolvedAt));
    if (await tx.$count(report, open)) return false;
    await tx.insert(report).values({ reporterId, [kind]: id, reason });
    return true;
  });
  return added ? { done: true } : { error: "Je hebt dit al gemeld. Een moderator bekijkt je melding nog." };
}

/** Everyone but a moderator gets the same answer as for a page that does not exist. */
async function requireReport(reportId: string) {
  const moderator = await requireUser();
  if (!moderator.isModerator || !isUuid(reportId)) notFound();
  const found = await db.query.report.findFirst({ where: eq(report.id, reportId) });
  return { moderator, found };
}

const ALREADY_GONE = "Deze melding bestaat niet meer. Herlaad de pagina.";

// The actions below return the error to show, if any.

export async function resolveReport(reportId: string) {
  const { found } = await requireReport(reportId);
  if (!found) return ALREADY_GONE;
  await db.update(report).set({ resolvedAt: new Date() }).where(eq(report.id, found.id));
  refresh();
}

export async function cancelReportedEvent(reportId: string) {
  const { found } = await requireReport(reportId);
  if (!found?.eventId) return ALREADY_GONE;
  await cancelEvent(found.eventId); // false: someone else was first, the refreshed page shows it
  refresh();
}

export async function deleteReportedOrganisation(reportId: string) {
  const { found } = await requireReport(reportId);
  if (!found?.organisationId) return ALREADY_GONE;
  await deleteOrganisation(found.organisationId);
  refresh();
}

export async function deleteReportedUser(reportId: string) {
  const { moderator, found } = await requireReport(reportId);
  if (!found?.userId) return ALREADY_GONE;
  const target = await db.query.user.findFirst({ where: eq(user.id, found.userId) });
  if (!target) return ALREADY_GONE;
  if (target.id === moderator.id || target.isModerator) return "Je kunt hier geen moderator verwijderen.";
  const orphaned = await deleteUser(target.id);
  if (orphaned.length) {
    return `Enige beheerder van ${orphaned.join(", ")}. Regel eerst een andere beheerder of verwijder de organisatie.`;
  }
  refresh();
}
