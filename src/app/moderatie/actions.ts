"use server";

import { and, eq, isNotNull, isNull, ne } from "drizzle-orm";
import { refresh } from "next/cache";
import { notFound } from "next/navigation";
import { after } from "next/server";
import type { ActionState } from "@/components/action-form";
import { db } from "@/db";
import { event, notification, organisation, report, user } from "@/db/schema";
import { deleteOrganisation, deleteUser } from "@/lib/account";
import { requireUser } from "@/lib/auth";
import { cancelEvent } from "@/lib/events";
import { sendMail } from "@/lib/mail";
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
    organisationId: () => db.$count(organisation, and(eq(organisation.id, id), isNotNull(organisation.approvedAt))),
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
async function requireModerator(id: string) {
  const moderator = await requireUser();
  if (!moderator.isModerator || !isUuid(id)) notFound();
  return moderator;
}

async function requireReport(reportId: string) {
  const moderator = await requireModerator(reportId);
  const found = await db.query.report.findFirst({ where: eq(report.id, reportId) });
  return { moderator, found };
}

const ALREADY_GONE = "Deze melding bestaat niet meer. Herlaad de pagina.";

const ALREADY_DECIDED = "Over deze organisatie is al beslist. Herlaad de pagina.";

/** In the background: a mail that fails never undoes the decision. */
function mailCreator(userId: string | null, subject: string, text: string) {
  if (!userId) return; // the account is deleted
  after(async () => {
    const creator = await db.query.user.findFirst({ where: eq(user.id, userId) });
    if (!creator) return;
    await sendMail(creator.email, subject, `Dag ${creator.name},\n\n${text}`).catch((error) =>
      console.error("Sending mail failed", error),
    );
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
  if (!approved) return ALREADY_DECIDED;
  mailCreator(
    approved.createdById,
    `Goedgekeurd: ${approved.name}`,
    `Een moderator heeft ${approved.name} goedgekeurd. Jullie kunnen nu fuiven publiceren en tickets aanbieden:\n${process.env.BETTER_AUTH_URL}/organisaties/${approved.slug}/beheer`,
  );
  refresh();
}

export async function refuseOrganisation(id: string, form: FormData): Promise<ActionState> {
  await requireModerator(id);
  const reason = parseText(form.get("reason"), 1000);
  if (!reason) return { error: "Geef in maximaal 1000 tekens een reden op." };
  const found = await db.query.organisation.findFirst({ where: eq(organisation.id, id) });
  if (!found || !(await deleteOrganisation(id, true))) return { error: ALREADY_DECIDED };
  mailCreator(
    found.createdById,
    `Niet goedgekeurd: ${found.name}`,
    `Een moderator heeft ${found.name} niet goedgekeurd. De organisatie is verwijderd.\n\nReden:\n${reason}\n\nJe kan ze opnieuw aanvragen:\n${process.env.BETTER_AUTH_URL}/organisaties/nieuw`,
  );
  refresh();
  return {};
}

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
