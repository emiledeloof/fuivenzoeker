import { getLocale, getTranslations } from "next-intl/server";
import { Link } from "@/components/link";
import { pageTitle } from "@/i18n/page-title";
import { requireUser } from "@/lib/auth";
import { formatDateTime } from "@/lib/dates";
import { getMyTickets } from "@/lib/tickets";

export const generateMetadata = pageTitle("tickets");

export default async function TicketsPage() {
  const { id } = await requireUser();
  const fuiven = [...Map.groupBy(await getMyTickets(id), ({ event }) => event.id).values()];
  const [t, title] = await Promise.all([getTranslations("tickets"), getTranslations("titles")]);
  const now = new Date();
  return (
    <div className="space-y-8">
      <h1>{title("tickets")}</h1>
      <Fuiven
        title={t("upcoming")}
        fuiven={fuiven.filter(([{ event }]) => event.endsAt > now)}
        empty={t("noneUpcoming")}
      />
      <Fuiven title={t("past")} fuiven={fuiven.filter(([{ event }]) => event.endsAt <= now).reverse()} />
    </div>
  );
}

type Props = { title: string; fuiven: Awaited<ReturnType<typeof getMyTickets>>[]; empty?: string };

async function Fuiven({ title, fuiven, empty }: Props) {
  const [locale, t] = await Promise.all([getLocale(), getTranslations("tickets")]);
  if (fuiven.length === 0 && !empty) return null;
  return (
    <section className="space-y-4">
      <h2 className="text-2xl font-extrabold">{title}</h2>
      {fuiven.length === 0 && <p>{empty}</p>}
      {fuiven.map((tickets) => {
        const { event } = tickets[0];
        return (
          <article key={event.id} className="rounded-lg border-2 border-ink bg-white p-4">
            {event.status === "cancelled" && <p className="font-extrabold text-stamp">{t("cancelled")}</p>}
            <h3 className="text-xl font-bold break-words">{event.title}</h3>
            <p>{formatDateTime(event.startsAt, locale)}</p>
            <p className="break-words">
              {event.venue}, {event.city}
            </p>
            <ul className="mt-3 divide-y border-t">
              {tickets.map(({ ticket, typeName }, index) => (
                <li key={ticket.id}>
                  <Link href={`/tickets/${ticket.id}`} className="flex min-h-12 items-center justify-between gap-4">
                    <span className="link min-w-0 break-words">
                      {t("item", { number: index + 1, type: typeName })}
                    </span>
                    {ticket.scannedAt && <span className="shrink-0 text-sm">{t("scanned")}</span>}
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
