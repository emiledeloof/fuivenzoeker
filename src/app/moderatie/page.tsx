import { asc, eq, isNull } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionButton } from "@/components/action-button";
import { db } from "@/db";
import { event, organisation, report, user } from "@/db/schema";
import { getSession } from "@/lib/auth";
import { formatDate, formatTime } from "@/lib/dates";
import { cancelReportedEvent, deleteReportedOrganisation, deleteReportedUser, resolveReport } from "./actions";

// No title: that would tell others this page exists.
export const metadata: Metadata = { robots: { index: false } };

const danger = "link min-h-11 cursor-pointer text-stamp";

export default async function ModerationPage() {
  const session = await getSession();
  if (!session?.user.isModerator) notFound();

  const reporter = alias(user, "reporter");
  // shortcut: the 100 oldest, add paging when moderators cannot keep up
  const reports = await db
    .select({ report, reporter: reporter.username, user, event, organisation })
    .from(report)
    .leftJoin(reporter, eq(reporter.id, report.reporterId))
    .leftJoin(user, eq(user.id, report.userId))
    .leftJoin(event, eq(event.id, report.eventId))
    .leftJoin(organisation, eq(organisation.id, report.organisationId))
    .where(isNull(report.resolvedAt))
    .orderBy(asc(report.createdAt))
    .limit(100);

  return (
    <div className="space-y-6">
      <h1>Meldingen</h1>
      {reports.length === 0 && <p>Er zijn geen open meldingen.</p>}
      <ul className="space-y-5">
        {reports.map(({ report: { id, reason, createdAt }, reporter, user, event, organisation }) => (
          <li key={id} className="space-y-3 rounded-lg border-2 border-ink bg-white p-4">
            <h2 className="text-xl font-extrabold break-words">
              {user && <Link className="link" href={`/u/${user.username}`}>Profiel @{user.username}</Link>}
              {event && <Link className="link" href={`/fuiven/${event.slug}`}>Fuif {event.title}</Link>}
              {organisation && (
                <Link className="link" href={`/organisaties/${organisation.slug}`}>Organisatie {organisation.name}</Link>
              )}
            </h2>
            <p className="text-sm">
              {formatDate(createdAt)} om {formatTime(createdAt)}, door{" "}
              {reporter ? `@${reporter}` : "een verwijderd account"}
            </p>
            <p className="break-words whitespace-pre-wrap">{reason}</p>
            <div className="flex flex-wrap items-center gap-4">
              <ActionButton action={resolveReport.bind(null, id)}>Afgehandeld</ActionButton>
              {event?.status === "cancelled" && <p className="font-semibold">Deze fuif is geannuleerd.</p>}
              {event?.status === "published" && event.endsAt > new Date() && (
                <ActionButton
                  action={cancelReportedEvent.bind(null, id)}
                  confirm={`${event.title} annuleren? Wie gaat of een ticket heeft, krijgt een melding.`}
                  className={danger}
                >
                  Fuif annuleren
                </ActionButton>
              )}
              {organisation && (
                <ActionButton
                  action={deleteReportedOrganisation.bind(null, id)}
                  confirm={`${organisation.name} definitief verwijderen, met alle fuiven, tickets en foto's?`}
                  className={danger}
                >
                  Organisatie verwijderen
                </ActionButton>
              )}
              {user && !user.isModerator && (
                <ActionButton
                  action={deleteReportedUser.bind(null, id)}
                  confirm={`Het account @${user.username} definitief verwijderen, met foto, vrienden en tickets?`}
                  className={danger}
                >
                  Account verwijderen
                </ActionButton>
              )}
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
