import { and, desc, eq, isNull } from "drizzle-orm";
import { getLocale, getTranslations } from "next-intl/server";
import { ActionForm } from "@/components/action-form";
import { Avatar } from "@/components/avatar";
import { Link } from "@/components/link";
import { db } from "@/db";
import { attendance, event, eventLike, ticket } from "@/db/schema";
import { pageTitle } from "@/i18n/page-title";
import { formatDateTime } from "@/lib/dates";
import { canEdit } from "@/lib/roles";
import { OrganisationFields } from "../../organisation-fields";
import { requireMember } from "./access";
import { leaveOrganisation, removeOrganisation, updateOrganisation } from "./actions";
import { Members } from "./members";

export const generateMetadata = pageTitle("manageOrganisation");

export default async function ManagePage({ params }: PageProps<"/[locale]/organisaties/[slug]/beheer">) {
  const { user, organisation, role } = await requireMember((await params).slug);
  const { id, slug, name, description, logo, proof, approvedAt } = organisation;
  const [locale, t, title, roles, statuses] = await Promise.all([
    getLocale(),
    getTranslations("manage"),
    getTranslations("titles"),
    getTranslations("roles"),
    getTranslations("statuses"),
  ]);
  const isAdmin = role === "admin";
  const isEditor = canEdit(role);
  const events = await db
    .select({
      id: event.id,
      title: event.title,
      status: event.status,
      startsAt: event.startsAt,
      going: db.$count(attendance, eq(attendance.eventId, event.id)),
      likes: db.$count(eventLike, eq(eventLike.eventId, event.id)),
      tickets: db.$count(ticket, and(eq(ticket.eventId, event.id), isNull(ticket.cancelledAt))),
    })
    .from(event)
    .where(eq(event.organisationId, id))
    .orderBy(desc(event.startsAt));

  return (
    <div className="mx-auto max-w-2xl space-y-12">
      <header className="flex items-center gap-4">
        <Avatar name={name} image={logo} className="size-16 text-3xl" />
        <div className="min-w-0">
          <h1 className="break-words">{name}</h1>
          <p>
            {roles(role)}{" "}
            <Link href={`/organisaties/${slug}`} className="link ml-2 inline-block py-2">
              {t("publicPage")}
            </Link>
          </p>
        </div>
      </header>

      {!approvedAt && (
        <section className="space-y-2 rounded-lg border-2 border-ink bg-flyer p-4">
          <h2 className="text-xl font-extrabold">{t("waiting")}</h2>
          <p>{t("waitingExplanation")}</p>
          {isEditor && !isAdmin && <p>{t("waitingEditor")}</p>}
          {isAdmin && (
            <>
              <p>{t("waitingAdmin")}</p>
              <p className="break-words">
                <strong>{t("proof")}</strong> {proof}
              </p>
            </>
          )}
        </section>
      )}

      <section className="space-y-4">
        <h2 className="text-2xl font-extrabold">{t("events")}</h2>
        {isEditor && (
          <Link href={`/organisaties/${slug}/beheer/fuiven/nieuw`} className="button">
            {title("newEvent")}
          </Link>
        )}
        {events.length > 0 ? (
          <ul className="divide-y-2 divide-ink border-y-2 border-ink">
            {events.map((item) => (
              <li key={item.id} className="space-y-1 py-4">
                <h3 className="text-lg font-bold break-words">
                  {isEditor ? (
                    <Link href={`/organisaties/${slug}/beheer/fuiven/${item.id}`} className="link inline-block py-2">
                      {item.title}
                    </Link>
                  ) : (
                    item.title
                  )}
                </h3>
                <p>
                  <strong>{statuses(item.status)}</strong>, {formatDateTime(item.startsAt, locale)}
                </p>
                {isEditor && (
                  <p className="text-sm">
                    {t("counts", { going: item.going, likes: item.likes, tickets: item.tickets })}
                  </p>
                )}
                {item.status === "published" && (
                  <Link
                    href={`/organisaties/${slug}/beheer/fuiven/${item.id}/scan`}
                    className="link inline-block py-2"
                  >
                    {t.rich("scan", { title: item.title, sr: (text) => <span className="sr-only">{text}</span> })}
                  </Link>
                )}
              </li>
            ))}
          </ul>
        ) : (
          <p>{t("noEvents")}</p>
        )}
      </section>

      {isAdmin && (
        <>
          <Members organisationId={id} slug={slug} viewerId={user.id} />
          <section className="max-w-sm space-y-4">
            <h2 className="text-2xl font-extrabold">{t("details")}</h2>
            <ActionForm action={updateOrganisation.bind(null, slug)} className="mb-2 space-y-5">
              <OrganisationFields name={name} description={description} />
              <button className="button w-full">{t("save")}</button>
            </ActionForm>
          </section>
        </>
      )}

      <ActionForm action={leaveOrganisation.bind(null, slug)} confirm={t("leaveConfirm", { name })}>
        <button className="link min-h-11 cursor-pointer text-stamp">{t("leave")}</button>
      </ActionForm>
      {isAdmin && (
        <ActionForm
          action={removeOrganisation.bind(null, slug)}
          confirm={t("deleteConfirm", { name })}
        >
          <button className="link min-h-11 cursor-pointer text-stamp">{t("delete")}</button>
        </ActionForm>
      )}
    </div>
  );
}
