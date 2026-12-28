import { getLocale, getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import QRCode from "qrcode";
import { Link } from "@/components/link";
import { pageTitle } from "@/i18n/page-title";
import { requireUser } from "@/lib/auth";
import { formatDateTime, formatShortDateTime } from "@/lib/dates";
import { getMyTickets } from "@/lib/tickets";
import { GiveBack } from "./give-back";
import { PassOn } from "./pass-on";

export const generateMetadata = pageTitle("ticket");

export default async function TicketPage({ params }: PageProps<"/[locale]/tickets/[id]">) {
  const { id } = await params;
  const user = await requireUser();
  const found = (await getMyTickets(user.id)).find(({ ticket }) => ticket.id === id);
  if (!found) notFound();

  const [locale, t, tEvent] = await Promise.all([getLocale(), getTranslations("tickets"), getTranslations("event")]);
  const { ticket, typeName, event } = found;
  const qrCode = await QRCode.toString(ticket.code, { type: "svg", margin: 4 });
  const cancelled = event.status === "cancelled";
  const ended = event.endsAt <= new Date();
  return (
    <div className="mx-auto max-w-sm space-y-6">
      <div className="overflow-hidden rounded-3xl bg-flyer">
        <div className="brand grooves space-y-2 p-6">
          <h1 className="break-words">{event.title}</h1>
          <p>{formatDateTime(event.startsAt, locale)}</p>
          <p className="break-words">
            {event.venue}
            <br />
            {event.address}, {event.city}
          </p>
        </div>
        {/* Where the stub tears off */}
        <div aria-hidden className="relative border-t-2 border-dashed border-ink/50">
          <span className="absolute -top-3.5 -left-3.5 size-7 rounded-full bg-paper" />
          <span className="absolute -top-3.5 -right-3.5 size-7 rounded-full bg-paper" />
        </div>
        <div className="space-y-4 p-6">
          {cancelled ? (
            <p className="rounded-2xl bg-stamp p-4 text-lg font-bold text-white">{t("invalid")}</p>
          ) : (
            <div
              role="img"
              aria-label={t("qrCode")}
              className="overflow-hidden rounded-2xl bg-white"
              dangerouslySetInnerHTML={{ __html: qrCode }}
            />
          )}
          <div>
            <p className="text-3xl leading-none font-extrabold break-words font-stretch-75%">{typeName}</p>
            <p className="break-words">{user.name}</p>
            {ticket.scannedAt && (
              <p className="font-semibold">{t("scannedAt", { date: formatShortDateTime(ticket.scannedAt, locale) })}</p>
            )}
            {ended && !cancelled && <p className="font-semibold">{tEvent("over")}</p>}
          </div>
        </div>
      </div>
      {!ticket.scannedAt && !ended && !cancelled && (
        <div>
          <PassOn ticketId={ticket.id} userId={user.id} />
          <GiveBack ticketId={ticket.id} />
        </div>
      )}
      <Link href="/tickets" className="link flex min-h-11 items-center">
        {t("all")}
      </Link>
    </div>
  );
}
