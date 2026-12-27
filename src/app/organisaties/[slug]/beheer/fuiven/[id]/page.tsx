import type { Metadata } from "next";
import Link from "next/link";
import { ActionForm } from "@/components/action-form";
import { formatDate, formatTime } from "@/lib/dates";
import { statuses } from "../../../../labels";
import { requireEvent } from "../../access";
import { cancelPublishedEvent, deleteEvent, updateEvent } from "../actions";
import { DraftButtons, EventFields } from "../event-fields";

export const metadata: Metadata = { title: "Fuif beheren" };

export default async function ManageEventPage({ params }: PageProps<"/organisaties/[slug]/beheer/fuiven/[id]">) {
  const { slug, id } = await params;
  const { organisation, event, role } = await requireEvent(slug, id);
  const base = `/organisaties/${slug}/beheer`;
  return (
    <div className="mx-auto max-w-xl space-y-6">
      <Link href={base} className="link inline-block py-2">
        Terug naar {organisation.name}
      </Link>
      <h1 className="break-words">{event.title}</h1>
      <p>
        <strong>{statuses[event.status]}</strong>, {formatDate(event.startsAt)} om {formatTime(event.startsAt)}
      </p>
      <nav aria-label="Deze fuif" className="flex flex-wrap gap-x-6">
        <Link href={`/fuiven/${event.slug}`} className="link py-3">
          Bekijken
        </Link>
        <Link href={`${base}/fuiven/${id}/tickets`} className="link py-3">
          Tickets
        </Link>
        <Link href={`${base}/fuiven/${id}/scan`} className="link py-3">
          Scannen
        </Link>
      </nav>

      {event.status === "cancelled" ? (
        <p>Deze fuif is geannuleerd. Bezoekers zien dat op de pagina van de fuif.</p>
      ) : (
        <ActionForm action={updateEvent.bind(null, slug, id)} className="mb-2 space-y-5">
          <EventFields event={event} />
          {event.status === "draft" ? <DraftButtons approved={organisation.approvedAt !== null} /> : <button className="button">Opslaan</button>}
        </ActionForm>
      )}

      {role === "admin" && event.status === "published" && event.endsAt > new Date() && (
        <ActionForm
          action={cancelPublishedEvent.bind(null, slug, id)}
          confirm="Wil je deze fuif annuleren? Iedereen die komt of een ticket heeft, krijgt een melding. Je kan dit niet ongedaan maken."
        >
          <button className="link min-h-11 cursor-pointer text-stamp">Fuif annuleren</button>
        </ActionForm>
      )}
      {role === "admin" && event.status === "draft" && (
        <ActionForm
          action={deleteEvent.bind(null, slug, id)}
          confirm="Wil je dit concept verwijderen? Je kan dit niet ongedaan maken."
        >
          <button className="link min-h-11 cursor-pointer text-stamp">Concept verwijderen</button>
        </ActionForm>
      )}
    </div>
  );
}
