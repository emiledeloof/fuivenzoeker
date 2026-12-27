import { and, asc, desc, eq, inArray, isNull, ne, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { ActionButton } from "@/components/action-button";
import { ActionForm } from "@/components/action-form";
import { Avatar } from "@/components/avatar";
import { Link } from "@/components/link";
import { db } from "@/db";
import { event, eventMessage, organisation, report, user } from "@/db/schema";
import { getSession } from "@/lib/auth";
import { formatDate, formatDateTime } from "@/lib/dates";
import {
  approveOrganisation,
  blockReportedUser,
  cancelReportedEvent,
  decideHeldMessage,
  deleteReportedOrganisation,
  refuseOrganisation,
  resolveReport,
} from "./actions";

// No title: that would tell others this page exists.
export const metadata: Metadata = { robots: { index: false } };

const danger = "link min-h-11 cursor-pointer text-stamp";

export default async function ModerationPage() {
  const session = await getSession();
  if (!session?.user.isModerator) notFound();

  const [locale, t] = await Promise.all([getLocale(), getTranslations("moderation")]);
  const reporter = alias(user, "reporter");
  const sender = user.username;
  // Open reports by people about the same target: nobody can have two of those.
  const target = sql`partition by ${report.userId}, ${report.eventId}, ${report.organisationId}`;
  const count = sql<number>`(count(*) filter (where not ${report.automatic}) over (${target}))::int`;
  // shortcut: the first 100 of each, add paging when moderators cannot keep up
  const [held, waiting, reports, messages] = await Promise.all([
    db
      .select({ message: eventMessage, sender, event, organisation })
      .from(eventMessage)
      .innerJoin(event, eq(event.id, eventMessage.eventId))
      .innerJoin(organisation, eq(organisation.id, event.organisationId))
      .leftJoin(user, eq(user.id, eventMessage.senderId))
      .where(eq(eventMessage.state, "waiting"))
      .orderBy(asc(eventMessage.createdAt))
      .limit(100),
    db
      .select({ organisation, creator: user })
      .from(organisation)
      .leftJoin(user, eq(user.id, organisation.createdById))
      .where(isNull(organisation.approvedAt))
      .orderBy(asc(organisation.createdAt))
      .limit(100),
    db
      .select({ report, reporter: reporter.username, count, user, event, organisation })
      .from(report)
      .leftJoin(reporter, eq(reporter.id, report.reporterId))
      .leftJoin(user, eq(user.id, report.userId))
      .leftJoin(event, eq(event.id, report.eventId))
      .leftJoin(organisation, eq(organisation.id, report.organisationId))
      .where(isNull(report.resolvedAt))
      .orderBy(
        desc(sql`greatest(${count}, 1)`),
        sql`min(${report.createdAt}) over (${target})`, // keeps the reports about one target together
        asc(report.createdAt),
      )
      .limit(100),
    db
      .select({ message: eventMessage, sender })
      .from(eventMessage)
      .leftJoin(user, eq(user.id, eventMessage.senderId))
      .where(
        and(
          ne(eventMessage.state, "waiting"), // those are in a list of their own
          inArray(
            eventMessage.eventId,
            db.select({ id: report.eventId }).from(report).where(isNull(report.resolvedAt)),
          ),
        ),
      )
      .orderBy(asc(eventMessage.createdAt)),
  ]);

  return (
    <div className="space-y-6">
      <h1>{t("title")}</h1>
      {held.length > 0 && (
        <>
          <h2 className="text-2xl font-extrabold">{t("held")}</h2>
          <p>{t("heldHint")}</p>
          <ul className="space-y-5">
            {held.map(({ message: { id, text, createdAt }, sender, event, organisation }) => (
              <li key={id} className="space-y-3 rounded-lg border-2 border-ink bg-white p-4">
                <h3 className="text-xl font-extrabold break-words">
                  <Link className="link inline-flex min-h-11 items-center" href={`/fuiven/${event.slug}`}>
                    {t("event", { title: event.title })}
                  </Link>
                </h3>
                <p className="break-words">
                  <Link className="link inline-flex min-h-11 items-center" href={`/organisaties/${organisation.slug}`}>
                    {t("organisation", { name: organisation.name })}
                  </Link>
                </p>
                <p className="text-sm">
                  {t("reported", {
                    date: formatDateTime(createdAt, locale),
                    reporter: sender ? `@${sender}` : t("deletedAccount"),
                  })}
                </p>
                <p className="break-words whitespace-pre-wrap">{text}</p>
                <div className="flex flex-wrap items-center gap-4">
                  <ActionButton
                    action={decideHeldMessage.bind(null, id, "sent")}
                    confirm={t("sendHeldConfirm", { title: event.title })}
                  >
                    {t("sendHeld")}
                  </ActionButton>
                  <ActionButton
                    action={decideHeldMessage.bind(null, id, "refused")}
                    confirm={t("refuseHeldConfirm")}
                    className={danger}
                  >
                    {t("refuseHeld")}
                  </ActionButton>
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
      <h2 className="text-2xl font-extrabold">{t("reports")}</h2>
      {reports.length === 0 && <p>{t("none")}</p>}
      <ul className="space-y-5">
        {reports.map(({ report: { id, reason, automatic, createdAt }, reporter, count, user, event, organisation }) => (
          <li key={id} className="space-y-3 rounded-lg border-2 border-ink bg-white p-4">
            <h3 className="text-xl font-extrabold break-words">
              {user && (
                <Link className="link" href={`/u/${user.username}`}>
                  {t("user", { username: user.username })}
                </Link>
              )}
              {event && (
                <Link className="link" href={`/fuiven/${event.slug}`}>
                  {t("event", { title: event.title })}
                </Link>
              )}
              {organisation && (
                <Link
                  className="link"
                  href={
                    organisation.approvedAt ? `/organisaties/${organisation.slug}` : `/moderatie#${organisation.id}`
                  }
                >
                  {t("organisation", { name: organisation.name })}
                </Link>
              )}
            </h3>
            <p className="text-sm">
              {t("reported", {
                date: formatDateTime(createdAt, locale),
                reporter: automatic ? t("wordList") : reporter ? `@${reporter}` : t("deletedAccount"),
              })}
            </p>
            {count > 0 && <p className="font-semibold">{t("reporters", { count })}</p>}
            {automatic && <p>{t("found")}</p>}
            <p className="break-words whitespace-pre-wrap">{reason}</p>
            {messages.some(({ message }) => message.eventId === event?.id) && (
              <div className="space-y-2">
                <h4 className="font-semibold">{t("messages")}</h4>
                <ul className="space-y-2">
                  {messages
                    .filter(({ message }) => message.eventId === event?.id)
                    .map(({ message, sender }) => (
                      <li key={message.id} className="border-l-2 border-ink pl-3">
                        <p className="text-sm">
                          {t("reported", {
                            date: formatDateTime(message.createdAt, locale),
                            reporter: sender ? `@${sender}` : t("deletedAccount"),
                          })}
                        </p>
                        {message.state === "refused" && <p className="font-semibold">{t("messageRefused")}</p>}
                        <p className="break-words whitespace-pre-wrap">{message.text}</p>
                      </li>
                    ))}
                </ul>
              </div>
            )}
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
              {user?.bannedAt && <p className="font-semibold">{t("blocked")}</p>}
              {user && !user.isModerator && !user.bannedAt && (
                <ActionButton
                  action={blockReportedUser.bind(null, id)}
                  confirm={t("blockUserConfirm", { username: user.username })}
                  className={danger}
                >
                  {t("blockUser")}
                </ActionButton>
              )}
            </div>
          </li>
        ))}
      </ul>
      <h2 className="text-2xl font-extrabold">{t("newOrganisations")}</h2>
      {waiting.length === 0 && <p>{t("noneWaiting")}</p>}
      <ul className="space-y-5">
        {waiting.map(({ organisation: { id, name, logo, description, proof, createdAt }, creator }) => (
          <li key={id} id={id} className="space-y-3 rounded-lg border-2 border-ink bg-white p-4">
            <div className="flex items-center gap-3">
              <Avatar name={name} image={logo} className="size-14 text-2xl" />
              <h3 className="min-w-0 text-xl font-extrabold break-words">{name}</h3>
            </div>
            <p className="text-sm">{t("waitingSince", { date: formatDateTime(createdAt, locale) })}</p>
            {description && <p className="break-words whitespace-pre-wrap">{description}</p>}
            <p className="break-words">
              <strong>{t("proof")}</strong> {proof}
            </p>
            <p className="break-words">
              <strong>{t("createdBy")}</strong>{" "}
              {creator
                ? t.rich("creator", {
                    name: creator.name,
                    username: creator.username,
                    email: creator.email,
                    date: formatDate(creator.createdAt, locale),
                    link: (text) => (
                      <Link className="link" href={`/u/${creator.username}`}>
                        {text}
                      </Link>
                    ),
                  })
                : t("deletedAccount")}
            </p>
            <ActionButton action={approveOrganisation.bind(null, id)} aria-label={t("approveLabel", { name })}>
              {t("approve")}
            </ActionButton>
            <details>
              <summary className={`${danger} py-2.5`}>{t("refuse")}</summary>
              <ActionForm
                action={refuseOrganisation.bind(null, id)}
                confirm={t("refuseConfirm", { name })}
                className="space-y-4 pt-2"
              >
                <label className="block space-y-1">
                  <span className="font-semibold">{t("reason")}</span>
                  <textarea name="reason" className="input py-2" rows={3} maxLength={1000} required />
                  <span className="block text-sm">{t("reasonHint")}</span>
                </label>
                <button className="button bg-stamp hover:bg-stamp/85" aria-label={t("refuseSubmitLabel", { name })}>
                  {t("refuseSubmit")}
                </button>
              </ActionForm>
            </details>
          </li>
        ))}
      </ul>
    </div>
  );
}
