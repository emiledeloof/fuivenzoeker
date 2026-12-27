import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import QRCode from "qrcode";
import { requireUser } from "@/lib/auth";
import { formatDate, formatShortDate, formatTime } from "@/lib/dates";
import { getMyTickets } from "@/lib/tickets";
import { GiveBack } from "./give-back";

export const metadata: Metadata = { title: "Ticket" };

export default async function TicketPage({ params }: PageProps<"/tickets/[id]">) {
  const { id } = await params;
  const user = await requireUser();
  const found = (await getMyTickets(user.id)).find(({ ticket }) => ticket.id === id);
  if (!found) notFound();

  const { ticket, typeName, event } = found;
  const qrCode = await QRCode.toString(ticket.code, { type: "svg", margin: 4 });
  const cancelled = event.status === "cancelled";
  const ended = event.endsAt <= new Date();
  return (
    <div className="mx-auto max-w-sm space-y-6">
      <div className="space-y-2">
        <h1 className="break-words">{event.title}</h1>
        <p>
          {formatDate(event.startsAt)} om {formatTime(event.startsAt)}
        </p>
        <p className="break-words">
          {event.venue}
          <br />
          {event.address}, {event.city}
        </p>
      </div>
      {cancelled ? (
        <p className="rounded-lg bg-stamp p-4 text-lg font-bold text-white">
          Deze fuif is geannuleerd. Je ticket is niet meer geldig.
        </p>
      ) : (
        <div
          role="img"
          aria-label="QR-code van je ticket"
          className="rounded-lg border-2 border-ink bg-white"
          dangerouslySetInnerHTML={{ __html: qrCode }}
        />
      )}
      <div>
        <p className="text-xl font-bold break-words">{typeName}</p>
        <p className="break-words">{user.name}</p>
        {ticket.scannedAt && (
          <p className="font-semibold">
            Gescand op {formatShortDate(ticket.scannedAt)} om {formatTime(ticket.scannedAt)}
          </p>
        )}
        {ended && !cancelled && <p className="font-semibold">Deze fuif is voorbij.</p>}
      </div>
      {!ticket.scannedAt && !ended && !cancelled && <GiveBack ticketId={ticket.id} />}
      <Link href="/tickets" className="link flex min-h-11 items-center">
        Al mijn tickets
      </Link>
    </div>
  );
}
