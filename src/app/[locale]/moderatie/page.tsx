import { asc, eq, isNull } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { ActionButton } from "@/components/action-button";
import { Link } from "@/components/link";
import { db } from "@/db";
import { event, organisation, report, user } from "@/db/schema";
import { getSession } from "@/lib/auth";
import { formatDateTime } from "@/lib/dates";
import { cancelReportedEvent, deleteReportedOrganisation, deleteReportedUser, resolveReport } from "./actions";

// No title: that would tell others this page exists.
export const metadata: Metadata = { robots: { index: false } };

const danger = "link min-h-11 cursor-pointer text-stamp";

export default async function ModerationPage() {
  const session = await getSession();
  if (!session?.user.isModerator) notFound();

  const [locale, t] = await Promise.all([getLocale(), getTranslations("moderation")]);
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
      <h1>{t("title")}</h1>
      {reports.length === 0 && <p>{t("none")}</p>}
      <ul className="space-y-5">
        {reports.map(({ report: { id, reason, createdAt }, reporter, user, event, organisation }) => (
          <li key={id} className="space-y-3 rounded-lg border-2 border-ink bg-white p-4">
            <h2 className="text-xl font-extrabold break-words">
              {user && <Link className="link" href={`/u/${user.username}`}>{t("user", { username: user.username })}</Link>}
              {event && <Link className="link" href={`/fuiven/${event.slug}`}>{t("event", { title: event.title })}</Link>}
              {organisation && (
                <Link className="link" href={`/organisaties/${organisation.slug}`}>{t("organisation", { name: organisation.name })}</Link>
              )}
            </h2>
            <p className="text-sm">
              {t("reported", {
                date: formatDateTime(createdAt, locale),
                reporter: reporter ? `@${reporter}` : t("deletedAccount"),
              })}
            </p>
            <p className="break-words whitespace-pre-wrap">{reason}</p>
            <div className="flex flex-wrap items-center gap-4">
              <ActionButton action={resolveReport.bind(null, id)}>{t("resolve")}</ActionButton>
              {event?.status === "cancelled" && <p className="font-semibold">{t("cancelled")}</p>}
              {event?.status === "published" && event.endsAt > new Date() && (
                <ActionButton
                  action={cancelReportedEvent.bind(null, id)}
                  confirm={t("cancelEventConfirm", { title: event.title })}
                  className={danger}
                >
                  {t("cancelEvent")}
                </ActionButton>
              )}
              {organisation && (
                <ActionButton
                  action={deleteReportedOrganisation.bind(null, id)}
                  confirm={t("deleteOrganisationConfirm", { name: organisation.name })}
                  className={danger}
                >
                  {t("deleteOrganisation")}
                </ActionButton>
              )}
              {user && !user.isModerator && (
                <ActionButton
                  action={deleteReportedUser.bind(null, id)}
                  confirm={t("deleteUserConfirm", { username: user.username })}
                  className={danger}
                >
                  {t("deleteUser")}
                </ActionButton>
              )}
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
