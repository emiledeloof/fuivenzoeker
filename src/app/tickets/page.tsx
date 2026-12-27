import type { Metadata } from "next";
import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { formatDate, formatTime } from "@/lib/dates";
import { getMyTickets } from "@/lib/tickets";

export const metadata: Metadata = { title: "Mijn tickets" };

export default async function TicketsPage() {
  const { id } = await requireUser();
  const fuiven = [...Map.groupBy(await getMyTickets(id), ({ event }) => event.id).values()];
  const now = new Date();
  return (
    <div className="space-y-8">
      <h1>Mijn tickets</h1>
      <Fuiven
        title="Binnenkort"
        fuiven={fuiven.filter(([{ event }]) => event.endsAt > now)}
        empty="Je hebt geen tickets voor een komende fuif."
      />
      <Fuiven title="Voorbij" fuiven={fuiven.filter(([{ event }]) => event.endsAt <= now).reverse()} />
    </div>
  );
}

type Props = { title: string; fuiven: Awaited<ReturnType<typeof getMyTickets>>[]; empty?: string };

function Fuiven({ title, fuiven, empty }: Props) {
  if (fuiven.length === 0 && !empty) return null;
  return (
    <section className="space-y-4">
      <h2 className="text-2xl font-extrabold">{title}</h2>
      {fuiven.length === 0 && <p>{empty}</p>}
      {fuiven.map((tickets) => {
        const { event } = tickets[0];
        return (
          <article key={event.id} className="rounded-lg border-2 border-ink bg-white p-4">
            {event.status === "cancelled" && <p className="font-extrabold text-stamp">Deze fuif is geannuleerd</p>}
            <h3 className="text-xl font-bold break-words">{event.title}</h3>
            <p>
              {formatDate(event.startsAt)} om {formatTime(event.startsAt)}
            </p>
            <p className="break-words">
              {event.venue}, {event.city}
            </p>
            <ul className="mt-3 divide-y border-t">
              {tickets.map(({ ticket, typeName }, index) => (
                <li key={ticket.id}>
                  <Link href={`/tickets/${ticket.id}`} className="flex min-h-12 items-center justify-between gap-4">
                    <span className="link min-w-0 break-words">
                      Ticket {index + 1}: {typeName}
                    </span>
                    {ticket.scannedAt && <span className="shrink-0 text-sm">Gescand</span>}
                  </Link>
                </li>
              ))}
            </ul>
          </article>
        );
      })}
    </section>
  );
}
