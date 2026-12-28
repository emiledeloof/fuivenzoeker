import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { EventSocial } from "@/components/event-social";
import { EventTickets } from "@/components/event-tickets";
import { Link } from "@/components/link";
import { PracticalDetails } from "@/components/practical-details";
import { ReportButton } from "@/components/report-button";
import { languageTags, localePath } from "@/i18n/locales";
import { googleCalendarLink } from "@/lib/calendar";
import { formatDate, formatDateTime, formatTime } from "@/lib/dates";
import { findEvent } from "./find-event";
import { ShareButton } from "./share-button";

export async function generateMetadata({ params }: PageProps<"/[locale]/fuiven/[slug]">): Promise<Metadata> {
  const [found, locale, t] = await Promise.all([
    params.then(({ slug }) => findEvent(slug)),
    getLocale(),
    getTranslations("event"),
  ]);
  if (!found) return { title: (await getTranslations("site"))("notFound") };
  const { title, status, startsAt, venue, city, poster, slug } = found.event;
  const cancelled = status === "cancelled" ? t("metaCancelled") : "";
  const description =
    cancelled +
    t("metaDescription", {
      date: formatDateTime(startsAt, locale),
      venue,
      city,
      organisation: found.organisation.name,
    });
  const address = localePath(locale, `/fuiven/${slug}`);
  return {
    title,
    description,
    metadataBase: new URL(process.env.BETTER_AUTH_URL!),
    alternates: { canonical: address },
    robots: status === "draft" ? { index: false } : undefined,
    openGraph: {
      title: cancelled + title,
      description,
      url: address,
      siteName: "Fuivenzoeker",
      locale: languageTags[locale].replace("-", "_"),
      type: "website",
      images: poster ? `/uploads/${poster}` : undefined,
    },
    twitter: { card: poster ? "summary_large_image" : "summary" },
  };
}

export default async function EventPage({ params }: PageProps<"/[locale]/fuiven/[slug]">) {
  const [found, locale, t, provinces] = await Promise.all([
    params.then(({ slug }) => findEvent(slug)),
    getLocale(),
    getTranslations("event"),
    getTranslations("provinces"),
  ]);
  if (!found) notFound();

  const { id, slug, title, status, description, poster, startsAt, endsAt, venue, address, city, province, minimumAge } =
    found.event;
  const over = endsAt <= new Date();
  const notice = status === "draft" ? t("draft") : status === "cancelled" ? t("cancelled") : over ? t("over") : null;
  // A night out ends the next morning; only a longer event needs its end date spelled out.
  const spansDays = endsAt.getTime() - startsAt.getTime() > 24 * 3_600_000;
  const page = localePath(locale, `/fuiven/${slug}`);
  const googleCalendar = googleCalendarLink({
    ...found.event,
    organiser: t("organisedBy", { organisation: found.organisation.name }),
    url: process.env.BETTER_AUTH_URL + page,
  });
  const map = `https://www.google.com/maps/search/?${new URLSearchParams({ api: "1", query: `${venue}, ${address}, ${city}` })}`;

  return (
    <article className={`grid items-start gap-8 ${poster ? "md:grid-cols-2 lg:gap-12" : "mx-auto max-w-3xl"}`}>
      {poster && (
        // Already resized on upload, and its proportions are unknown here.
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={`/uploads/${poster}`}
          alt={t("posterOf", { title })}
          className="mx-auto max-h-[70vh] max-w-full rounded-2xl md:sticky md:top-6 md:max-h-[calc(100dvh-3rem)]"
        />
      )}
      <div className="min-w-0 space-y-6">
        {notice && (
          <p
            className={`rounded-2xl px-5 py-4 text-lg font-bold ${
              status === "cancelled" ? "bg-stamp text-paper" : "bg-flyer"
            }`}
          >
            {notice}
          </p>
        )}
        <header className={poster ? "space-y-3" : "brand grooves space-y-6 rounded-3xl px-6 pt-24 pb-6"}>
          <h1
            className={`break-words hyphens-auto ${poster ? "sm:text-7xl" : "text-6xl sm:text-8xl"} ${
              status === "cancelled" ? "line-through decoration-4" : ""
            }`}
          >
            {title}
          </h1>
          <p className="break-words">
            {t.rich("by", {
              organisation: found.organisation.name,
              link: (text) => (
                <Link href={`/organisaties/${found.organisation.slug}`} className="link inline-block py-2">
                  {text}
                </Link>
              ),
            })}
          </p>
        </header>

        <dl className="grid gap-x-6 gap-y-5 rounded-2xl bg-ink/5 p-5 sm:grid-cols-2 [&_dt]:text-sm [&_dt]:font-semibold">
          <div>
            <dt>{t("when")}</dt>
            <dd className="text-xl font-extrabold">
              {formatDate(startsAt, locale)}
              <br />
              {t("until", {
                start: formatTime(startsAt, locale),
                end: `${spansDays ? `${formatDate(endsAt, locale)}, ` : ""}${formatTime(endsAt, locale)}`,
              })}
            </dd>
          </div>
          <div>
            <dt>{t("where")}</dt>
            <dd className="break-words">
              <span className="block text-xl font-extrabold">{venue}</span>
              {address}, {city} ({provinces(province)})
              <a href={map} target="_blank" rel="noreferrer" className="link flex min-h-11 w-fit items-center">
                {t("map")}
              </a>
            </dd>
          </div>
          {minimumAge !== null && (
            <div>
              <dt>{t("minimumAge")}</dt>
              <dd className="text-xl font-extrabold">{t("age", { age: minimumAge })}</dd>
            </div>
          )}
          <PracticalDetails event={found.event} />
        </dl>

        {status === "published" && !over && (
          <details>
            <summary className="link flex min-h-11 w-fit cursor-pointer items-center">{t("addToCalendar")}</summary>
            <ul>
              <li>
                <a
                  href={googleCalendar}
                  target="_blank"
                  rel="noreferrer"
                  className="link flex min-h-11 w-fit items-center"
                >
                  {t("googleCalendar")}
                </a>
              </li>
              <li>
                <a href={`${page}/agenda.ics`} className="link flex min-h-11 w-fit items-center">
                  {t("otherCalendar")}
                </a>
              </li>
            </ul>
          </details>
        )}

        <Suspense>
          <EventTickets eventId={id} />
        </Suspense>
        <Suspense>
          <EventSocial eventId={id} />
        </Suspense>
        {status !== "draft" && <ShareButton title={title} />}
        {description && <p className="break-words whitespace-pre-line">{description}</p>}
        <Suspense>
          <ReportButton target={{ eventId: id }} />
        </Suspense>
      </div>
    </article>
  );
}
