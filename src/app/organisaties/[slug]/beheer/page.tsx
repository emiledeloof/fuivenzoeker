import { and, desc, eq, isNull } from "drizzle-orm";
import type { Metadata } from "next";
import Link from "next/link";
import { ActionForm } from "@/components/action-form";
import { Avatar } from "@/components/avatar";
import { db } from "@/db";
import { attendance, event, eventLike, ticket } from "@/db/schema";
import { formatDate, formatTime } from "@/lib/dates";
import { canEdit } from "@/lib/roles";
import { roles, statuses } from "../../labels";
import { OrganisationFields } from "../../organisation-fields";
import { requireMember } from "./access";
import { leaveOrganisation, removeOrganisation, updateOrganisation } from "./actions";
import { Members } from "./members";

export const metadata: Metadata = { title: "Organisatie beheren" };

export default async function ManagePage({ params }: PageProps<"/organisaties/[slug]/beheer">) {
  const { user, organisation, role } = await requireMember((await params).slug);
  const { id, slug, name, description, logo, proof, approvedAt } = organisation;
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
            {roles[role]}{" "}
            <Link href={`/organisaties/${slug}`} className="link ml-2 inline-block py-2">
              Openbare pagina
            </Link>
          </p>
        </div>
      </header>

      {!approvedAt && (
        <section className="space-y-2 rounded-lg border-2 border-ink bg-flyer p-4">
          <h2 className="text-xl font-extrabold">Wacht op goedkeuring</h2>
          <p>
            Een moderator moet deze organisatie nog bekijken. Tot dan zien enkel de leden de openbare pagina en kunnen
            jullie nog geen fuiven publiceren of tickets aanbieden. Wie de organisatie maakte, krijgt een mail na de
            beslissing.
          </p>
          {isEditor && !isAdmin && <p>Intussen kan je wel al fuiven als concept klaarzetten.</p>}
          {isAdmin && (
            <>
              <p>Intussen kan je wel al het logo en de gegevens invullen, leden uitnodigen en fuiven als concept klaarzetten.</p>
              <p className="break-words">
                <strong>Voor de moderator:</strong> {proof}
              </p>
            </>
          )}
        </section>
      )}

      <section className="space-y-4">
        <h2 className="text-2xl font-extrabold">Fuiven</h2>
        {isEditor && (
          <Link href={`/organisaties/${slug}/beheer/fuiven/nieuw`} className="button">
            Nieuwe fuif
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
                  <strong>{statuses[item.status]}</strong>, {formatDate(item.startsAt)} om {formatTime(item.startsAt)}
                </p>
                {isEditor && (
                  <p className="text-sm">
                    {item.going} aanwezig, {item.likes} {item.likes === 1 ? "like" : "likes"}, {item.tickets}{" "}
                    {item.tickets === 1 ? "ticket" : "tickets"}
                  </p>
                )}
                {item.status === "published" && (
                  <Link
                    href={`/organisaties/${slug}/beheer/fuiven/${item.id}/scan`}
                    className="link inline-block py-2"
                  >
                    Tickets scannen<span className="sr-only"> voor {item.title}</span>
                  </Link>
                )}
              </li>
            ))}
          </ul>
        ) : (
          <p>Er zijn nog geen fuiven.</p>
        )}
      </section>

      {isAdmin && (
        <>
          <Members organisationId={id} slug={slug} viewerId={user.id} />
          <section className="max-w-sm space-y-4">
            <h2 className="text-2xl font-extrabold">Gegevens</h2>
            <ActionForm action={updateOrganisation.bind(null, slug)} className="mb-2 space-y-5">
              <OrganisationFields name={name} description={description} />
              <button className="button w-full">Opslaan</button>
            </ActionForm>
          </section>
        </>
      )}

      <ActionForm action={leaveOrganisation.bind(null, slug)} confirm={`Wil je ${name} verlaten?`}>
        <button className="link min-h-11 cursor-pointer text-stamp">Organisatie verlaten</button>
      </ActionForm>
      {isAdmin && (
        <ActionForm
          action={removeOrganisation.bind(null, slug)}
          confirm={`Wil je ${name} definitief verwijderen, met alle fuiven, tickets en gastenlijsten? Je kan dit niet ongedaan maken.`}
        >
          <button className="link min-h-11 cursor-pointer text-stamp">Organisatie verwijderen</button>
        </ActionForm>
      )}
    </div>
  );
}
