import type { Metadata } from "next";
import Form from "next/form";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { formatShortDate, formatTime, toLocalInput } from "@/lib/dates";
import { canEdit } from "@/lib/roles";
import { getGuests, getManagedEvent, getScanCount, getTicketTypes } from "@/lib/tickets";
import { parseText } from "@/lib/validation";
import { RemoveType, TypeForm } from "./type-form";

export const metadata: Metadata = { title: "Tickets beheren" };

const MOST_GUESTS = 200;

type Props = PageProps<"/organisaties/[slug]/beheer/fuiven/[id]/tickets">;

export default async function ManageTicketsPage({ params, searchParams }: Props) {
  const [{ slug, id }, { zoek }] = await Promise.all([params, searchParams]);
  const user = await requireUser();
  const managed = await getManagedEvent(id, user.id);
  if (!managed || !canEdit(managed.role) || managed.organisationSlug !== slug) notFound();

  const search = parseText(zoek, 80) ?? "";
  const [types, guests, counts] = await Promise.all([
    getTicketTypes(id),
    managed.role === "admin" ? getGuests(id, search, MOST_GUESTS + 1) : null,
    getScanCount(id),
  ]);
  const base = `/organisaties/${slug}/beheer/fuiven/${id}`;
  return (
    <div className="space-y-10">
      <div className="space-y-2">
        <Link href={base} className="link inline-flex min-h-11 items-center break-words">
          {managed.event.title}
        </Link>
        <h1>Tickets</h1>
      </div>

      <section className="space-y-4">
        <h2 className="text-2xl font-extrabold">Tickettypes</h2>
        {types.map(({ type, taken }) => (
          <article key={type.id} className="rounded-lg border-2 border-ink bg-white p-4">
            <h3 className="text-lg font-bold break-words">{type.name}</h3>
            <p>
              {taken} van {type.capacity} genomen, maximaal {type.maxPerUser} per persoon
            </p>
            <details>
              <summary className="link min-h-11 cursor-pointer py-2.5">Bewerken</summary>
              <div className="space-y-2 pt-2">
                <TypeForm
                  eventId={id}
                  type={{
                    id: type.id,
                    name: type.name,
                    capacity: type.capacity,
                    maxPerUser: type.maxPerUser,
                    salesStartAt: type.salesStartAt ? toLocalInput(type.salesStartAt) : "",
                    salesEndAt: type.salesEndAt ? toLocalInput(type.salesEndAt) : "",
                  }}
                />
                {taken === 0 && <RemoveType eventId={id} typeId={type.id} name={type.name} />}
              </div>
            </details>
          </article>
        ))}
        <details open={types.length === 0} className="rounded-lg border-2 border-dashed border-ink p-4">
          <summary className="link min-h-11 cursor-pointer py-2.5">Tickettype toevoegen</summary>
          <div className="pt-2">
            {/* A new key empties the form after a type was added. */}
            <TypeForm key={types.length} eventId={id} />
          </div>
        </details>
      </section>

      <section className="space-y-4">
        <h2 className="text-2xl font-extrabold">{guests ? "Gastenlijst" : "Aan de deur"}</h2>
        <p>
          {counts.scanned} van {counts.total} gescand
        </p>
        <div className="flex flex-wrap gap-x-6">
          <Link href={`${base}/scan`} className="link flex min-h-11 items-center">
            Tickets scannen
          </Link>
          {guests && (
            <a href={`${base}/tickets/gastenlijst`} download className="link flex min-h-11 items-center">
              Downloaden als CSV
            </a>
          )}
        </div>
        {guests && (
          <>
            <Form action={`${base}/tickets`} className="flex gap-3">
              <input
                type="search"
                name="zoek"
                defaultValue={search}
                maxLength={80}
                aria-label="Zoek een gast op naam"
                placeholder="Naam"
                className="input"
              />
              <button className="button">Zoeken</button>
            </Form>
            {guests.length === 0 && <p>{search ? "Geen gasten gevonden." : "Nog niemand heeft een ticket."}</p>}
            <ul className="divide-y">
              {guests.slice(0, MOST_GUESTS).map((guest) => (
                <li key={guest.ticketId} className="flex items-center justify-between gap-4 py-3">
                  <div className="min-w-0">
                    <p className="font-semibold break-words">{guest.name}</p>
                    <p className="text-sm break-words">
                      @{guest.username}, {guest.typeName}
                    </p>
                  </div>
                  <p className="shrink-0 text-right text-sm">
                    {guest.scannedAt ? (
                      <>
                        Gescand
                        <br />
                        {formatShortDate(guest.scannedAt)} {formatTime(guest.scannedAt)}
                      </>
                    ) : (
                      "Niet gescand"
                    )}
                  </p>
                </li>
              ))}
            </ul>
            {guests.length > MOST_GUESTS && (
              <p>Je ziet de eerste {MOST_GUESTS} tickets. Zoek op naam om de rest te vinden.</p>
            )}
          </>
        )}
      </section>
    </div>
  );
}
