import { and, eq, gt } from "drizzle-orm";
import { io } from "next/cache";
import Link from "next/link";
import { ClaimForm } from "@/app/tickets/claim-form";
import { db } from "@/db";
import { event } from "@/db/schema";
import { getSession } from "@/lib/auth";
import { formatShortDate, formatTime } from "@/lib/dates";
import { saleState } from "@/lib/ticket-rules";
import { getTicketTypes } from "@/lib/tickets";

export async function EventTickets({ eventId }: { eventId: string }) {
  const session = await getSession();
  await io(); // the time below must not end up in a prerendered page
  const now = new Date();
  const [fuif, types] = await Promise.all([
    db.query.event.findFirst({
      where: and(eq(event.id, eventId), eq(event.status, "published"), gt(event.endsAt, now)),
    }),
    getTicketTypes(eventId, session?.user.id),
  ]);
  if (!fuif || types.length === 0) return null;

  return (
    <section className="space-y-4">
      <h2 className="text-2xl font-extrabold">Tickets</h2>
      <ul className="divide-y-2 divide-ink rounded-lg border-2 border-ink bg-white">
        {types.map(({ type, taken, mine }) => {
          const state = saleState(type, taken, now);
          const left = type.capacity - taken;
          const most = Math.min(left, type.maxPerUser - mine);
          return (
            <li key={type.id} className="space-y-3 p-4">
              <div>
                <h3 className="text-lg font-bold break-words">{type.name}</h3>
                <p>
                  {state === "ended" && "Niet meer beschikbaar"}
                  {state === "not_started" &&
                    `Beschikbaar vanaf ${formatShortDate(type.salesStartAt!)} om ${formatTime(type.salesStartAt!)}`}
                  {state === "sold_out" && "Uitverkocht"}
                  {state === "open" && `Nog ${left} beschikbaar`}
                </p>
                {mine > 0 && (
                  <p>
                    Je hebt er {mine}.{" "}
                    <Link href="/tickets" className="link inline-flex min-h-11 items-center">
                      Bekijk je tickets
                    </Link>
                  </p>
                )}
              </div>
              {state === "open" && session && most > 0 && <ClaimForm typeId={type.id} name={type.name} most={most} />}
              {state === "open" && session && most <= 0 && <p>Je hebt het maximum per persoon.</p>}
            </li>
          );
        })}
      </ul>
      {!session && (
        <p>
          <Link href="/aanmelden" className="link inline-flex min-h-11 items-center">
            Meld je aan
          </Link>{" "}
          om tickets te nemen.
        </p>
      )}
    </section>
  );
}
