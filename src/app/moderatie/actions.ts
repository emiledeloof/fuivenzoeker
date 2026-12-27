"use server";

import { and, eq, isNull, ne } from "drizzle-orm";
import { refresh } from "next/cache";
import { notFound } from "next/navigation";
import { db } from "@/db";
import { attendance, event, notification, organisation, report, ticket, user } from "@/db/schema";
import { deleteOrganisation, deleteUser } from "@/lib/account";
import { requireUser } from "@/lib/auth";
import { withinLimit } from "@/lib/rate-limit";

export type ActionState = { error?: string; done?: boolean };

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

export async function createReport(target: unknown, form: FormData): Promise<ActionState> {
  const { id: reporterId } = await requireUser();

  const reason = form.get("reason");
  // Postgres cannot store a null character.
  if (typeof reason !== "string" || !reason.trim() || reason.length > 1000 || reason.includes("\0")) {
    return { error: "Vertel in maximaal 1000 tekens wat er mis is." };
  }

  const gone = { error: "Dit bestaat niet meer." };
  const [[kind, id] = [], ...rest] = Object.entries(Object(target));
  if (rest.length || typeof id !== "string") return gone;
  if (kind !== "userId" && kind !== "eventId" && kind !== "organisationId") return gone;
  if (kind === "userId" ? !/^\w{1,64}$/.test(id) || id === reporterId : !UUID.test(id)) return gone;

  const targets = {
    userId: () => db.$count(user, and(eq(user.id, id), eq(user.emailVerified, true))),
    eventId: () => db.$count(event, and(eq(event.id, id), ne(event.status, "draft"))),
    organisationId: () => db.$count(organisation, eq(organisation.id, id)),
  };
  if (!(await targets[kind]())) return gone;

  if (!withinLimit(`report:${reporterId}`, 10, 3600)) {
    return { error: "Je hebt veel meldingen verstuurd. Probeer het later opnieuw." };
  }

  const added = await db.transaction(async (tx) => {
    // One at a time per reporter, so a double click cannot slip past the check below.
    await tx.select({ id: user.id }).from(user).where(eq(user.id, reporterId)).for("no key update");
    const open = and(eq(report.reporterId, reporterId), eq(report[kind], id), isNull(report.resolvedAt));
    if (await tx.$count(report, open)) return false;
    await tx.insert(report).values({ reporterId, [kind]: id, reason: reason.trim() });
    return true;
  });
  return added ? { done: true } : { error: "Je hebt dit al gemeld. Een moderator bekijkt je melding nog." };
}

/** Everyone but a moderator gets the same answer as for a page that does not exist. */
async function requireReport(reportId: string) {
  const moderator = await requireUser();
  if (!moderator.isModerator || typeof reportId !== "string" || !UUID.test(reportId)) notFound();
  const found = await db.query.report.findFirst({ where: eq(report.id, reportId) });
  return { moderator, found };
}

const alreadyGone: ActionState = { error: "Deze melding bestaat niet meer. Herlaad de pagina." };

export async function resolveReport(reportId: string): Promise<ActionState> {
  const { found } = await requireReport(reportId);
  if (!found) return alreadyGone;
  await db.update(report).set({ resolvedAt: new Date() }).where(eq(report.id, found.id));
  refresh();
  return { done: true };
}

export async function cancelReportedEvent(reportId: string): Promise<ActionState> {
  const { found } = await requireReport(reportId);
  const eventId = found?.eventId;
  if (!eventId) return alreadyGone;
  await db.transaction(async (tx) => {
    const cancelled = await tx
      .update(event)
      .set({ status: "cancelled" })
      .where(and(eq(event.id, eventId), eq(event.status, "published")))
      .returning({ id: event.id });
    if (!cancelled.length) return;
    const going = await tx
      .select({ userId: attendance.userId })
      .from(attendance)
      .where(eq(attendance.eventId, eventId))
      .union(
        tx
          .select({ userId: ticket.userId })
          .from(ticket)
          .where(and(eq(ticket.eventId, eventId), isNull(ticket.cancelledAt))),
      );
    if (going.length) {
      await tx
        .insert(notification)
        .values(going.map(({ userId }) => ({ userId, type: "event_cancelled" as const, eventId })));
    }
  });
  refresh();
  return { done: true };
}

export async function deleteReportedOrganisation(reportId: string): Promise<ActionState> {
  const { found } = await requireReport(reportId);
  if (!found?.organisationId) return alreadyGone;
  await deleteOrganisation(found.organisationId);
  refresh();
  return { done: true };
}

export async function deleteReportedUser(reportId: string): Promise<ActionState> {
  const { moderator, found } = await requireReport(reportId);
  if (!found?.userId) return alreadyGone;
  const target = await db.query.user.findFirst({ where: eq(user.id, found.userId) });
  if (!target) return alreadyGone;
  if (target.id === moderator.id || target.isModerator) {
    return { error: "Je kunt hier geen moderator verwijderen." };
  }
  const orphaned = await deleteUser(target.id);
  if (orphaned.length) {
    return { error: `Enige beheerder van ${orphaned.join(", ")}. Regel eerst een andere beheerder of verwijder de organisatie.` };
  }
  refresh();
  return { done: true };
}
