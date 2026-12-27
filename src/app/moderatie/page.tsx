import { asc, eq, isNull } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionButton } from "@/components/action-button";
import { ActionForm } from "@/components/action-form";
import { Avatar } from "@/components/avatar";
import { db } from "@/db";
import { event, organisation, report, user } from "@/db/schema";
import { getSession } from "@/lib/auth";
import { formatDate, formatTime } from "@/lib/dates";
import {
  approveOrganisation,
  cancelReportedEvent,
  deleteReportedOrganisation,
  deleteReportedUser,
  refuseOrganisation,
  resolveReport,
} from "./actions";

// No title: that would tell others this page exists.
export const metadata: Metadata = { robots: { index: false } };

const danger = "link min-h-11 cursor-pointer text-stamp";

export default async function ModerationPage() {
  const session = await getSession();
  if (!session?.user.isModerator) notFound();

  const reporter = alias(user, "reporter");
  // shortcut: the 100 oldest, add paging when moderators cannot keep up
  const [waiting, reports] = await Promise.all([
    db
      .select({ organisation, creator: user })
      .from(organisation)
      .leftJoin(user, eq(user.id, organisation.createdById))
      .where(isNull(organisation.approvedAt))
      .orderBy(asc(organisation.createdAt))
      .limit(100),
    db
      .select({ report, reporter: reporter.username, user, event, organisation })
      .from(report)
      .leftJoin(reporter, eq(reporter.id, report.reporterId))
      .leftJoin(user, eq(user.id, report.userId))
      .leftJoin(event, eq(event.id, report.eventId))
      .leftJoin(organisation, eq(organisation.id, report.organisationId))
      .where(isNull(report.resolvedAt))
      .orderBy(asc(report.createdAt))
      .limit(100),
  ]);

  return (
    <div className="space-y-6">
      <h1>Moderatie</h1>
      <h2 className="text-2xl font-extrabold">Nieuwe organisaties</h2>
      {waiting.length === 0 && <p>Er wachten geen organisaties op goedkeuring.</p>}
      <ul className="space-y-5">
        {waiting.map(({ organisation: { id, name, logo, description, proof, createdAt }, creator }) => (
          <li key={id} className="space-y-3 rounded-lg border-2 border-ink bg-white p-4">
            <div className="flex items-center gap-3">
              <Avatar name={name} image={logo} className="size-14 text-2xl" />
              <h3 className="min-w-0 text-xl font-extrabold break-words">{name}</h3>
            </div>
            <p className="text-sm">
              Wacht sinds {formatDate(createdAt)} om {formatTime(createdAt)}
            </p>
            {description && <p className="break-words whitespace-pre-wrap">{description}</p>}
            <p className="break-words">
              <strong>Wie zijn ze?</strong> {proof}
            </p>
            <p className="break-words">
              <strong>Gemaakt door:</strong>{" "}
              {creator ? (
                <>
                  {creator.name},{" "}
                  <Link className="link" href={`/u/${creator.username}`}>
                    @{creator.username}
                  </Link>
                  , {creator.email}, account sinds {formatDate(creator.createdAt)}
                </>
              ) : (
                "een verwijderd account"
              )}
            </p>
            <ActionButton action={approveOrganisation.bind(null, id)} aria-label={`${name} goedkeuren`}>
              Goedkeuren
            </ActionButton>
            <details>
              <summary className={`${danger} py-2.5`}>Weigeren</summary>
              <ActionForm
                action={refuseOrganisation.bind(null, id)}
                confirm={`${name} weigeren? De organisatie wordt definitief verwijderd.`}
                className="space-y-4 pt-2"
              >
                <label className="block space-y-1">
                  <span className="font-semibold">Reden</span>
                  <textarea name="reason" className="input py-2" rows={3} maxLength={1000} required />
                  <span className="block text-sm">Wie de organisatie maakte, krijgt deze tekst in een mail.</span>
                </label>
                <button className="button bg-stamp hover:bg-stamp/85" aria-label={`${name} weigeren en verwijderen`}>
                  Weigeren en verwijderen
                </button>
              </ActionForm>
            </details>
          </li>
        ))}
      </ul>
      <h2 className="text-2xl font-extrabold">Meldingen</h2>
      {reports.length === 0 && <p>Er zijn geen open meldingen.</p>}
      <ul className="space-y-5">
        {reports.map(({ report: { id, reason, createdAt }, reporter, user, event, organisation }) => (
          <li key={id} className="space-y-3 rounded-lg border-2 border-ink bg-white p-4">
            <h3 className="text-xl font-extrabold break-words">
              {user && <Link className="link" href={`/u/${user.username}`}>Profiel @{user.username}</Link>}
              {event && <Link className="link" href={`/fuiven/${event.slug}`}>Fuif {event.title}</Link>}
              {organisation && (
                <Link className="link" href={`/organisaties/${organisation.slug}`}>Organisatie {organisation.name}</Link>
              )}
            </h3>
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
