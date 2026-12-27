import { getLocale, getTranslations } from "next-intl/server";
import { ActionForm } from "@/components/action-form";
import { Link } from "@/components/link";
import { pageTitle } from "@/i18n/page-title";
import { formatDateTime } from "@/lib/dates";
import { requireEvent } from "../../access";
import { cancelPublishedEvent, deleteEvent, updateEvent } from "../actions";
import { DraftButtons, EventFields } from "../event-fields";

export const generateMetadata = pageTitle("manageEvent");

export default async function ManageEventPage({
  params,
}: PageProps<"/[locale]/organisaties/[slug]/beheer/fuiven/[id]">) {
  const { slug, id } = await params;
  const { organisation, event, role } = await requireEvent(slug, id);
  const [locale, t, statuses] = await Promise.all([
    getLocale(),
    getTranslations("eventForm"),
    getTranslations("statuses"),
  ]);
  const base = `/organisaties/${slug}/beheer`;
  return (
    <div className="mx-auto max-w-xl space-y-6">
      <Link href={base} className="link inline-block py-2">
        {t("back", { name: organisation.name })}
      </Link>
      <h1 className="break-words">{event.title}</h1>
      <p>
        <strong>{statuses(event.status)}</strong>, {formatDateTime(event.startsAt, locale)}
      </p>
      <nav aria-label={t("nav")} className="flex flex-wrap gap-x-6">
        <Link href={`/fuiven/${event.slug}`} className="link py-3">
          {t("view")}
        </Link>
        <Link href={`${base}/fuiven/${id}/tickets`} className="link py-3">
          {t("tickets")}
        </Link>
        <Link href={`${base}/fuiven/${id}/scan`} className="link py-3">
          {t("scan")}
        </Link>
        {event.status !== "draft" && (
          <Link href={`${base}/fuiven/${id}/berichten`} className="link py-3">
            {t("messages")}
          </Link>
        )}
        <Link href={`${base}/fuiven/${id}/statistieken`} className="link py-3">
          {t("statistics")}
        </Link>
        <Link href={`${base}/fuiven/nieuw?kopie=${id}`} className="link py-3">
          {t("copy")}
        </Link>
      </nav>

      {event.status === "cancelled" ? (
        <p>{t("cancelled")}</p>
      ) : (
        <ActionForm action={updateEvent.bind(null, slug, id)} className="mb-2 space-y-5">
          <EventFields event={event} />
          {event.status === "draft" ? (
            <DraftButtons approved={organisation.approvedAt !== null} />
          ) : (
            <button className="button">{t("save")}</button>
          )}
        </ActionForm>
      )}

      {role === "admin" && event.status === "published" && event.endsAt > new Date() && (
        <ActionForm action={cancelPublishedEvent.bind(null, slug, id)} confirm={t("cancelConfirm")}>
          <button className="link min-h-11 cursor-pointer text-stamp">{t("cancel")}</button>
        </ActionForm>
      )}
      {role === "admin" && event.status === "draft" && (
        <ActionForm action={deleteEvent.bind(null, slug, id)} confirm={t("deleteDraftConfirm")}>
          <button className="link min-h-11 cursor-pointer text-stamp">{t("deleteDraft")}</button>
        </ActionForm>
      )}
    </div>
  );
}
