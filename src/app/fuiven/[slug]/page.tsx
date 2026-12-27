import { eq } from "drizzle-orm";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cache, Suspense } from "react";
import { EventSocial } from "@/components/event-social";
import { EventTickets } from "@/components/event-tickets";
import { ReportButton } from "@/components/report-button";
import { db } from "@/db";
import { event, organisation } from "@/db/schema";
import { getSession } from "@/lib/auth";
import { formatDate, formatTime } from "@/lib/dates";
import { provinces } from "@/lib/provinces";
import { getRole } from "@/lib/organisations";
import { ShareButton } from "./share-button";

/** The event with its organisation, or null when it does not exist for this visitor. */
const findEvent = cache(async (slug: string) => {
  // Postgres refuses text with a NUL character.
  if (slug.includes("\0")) return null;
  const [found] = await db
    .select({ event, organisation })
    .from(event)
    .innerJoin(organisation, eq(organisation.id, event.organisationId))
    .where(eq(event.slug, slug));
  if (found?.event.status === "draft") {
    const session = await getSession();
    if (!session || !(await getRole(found.organisation.id, session.user.id))) return null;
  }
  return found ?? null;
});

export async function generateMetadata({ params }: PageProps<"/fuiven/[slug]">): Promise<Metadata> {
  const found = await findEvent((await params).slug);
  if (!found) return { title: "Deze pagina bestaat niet" };
  const { title, status, startsAt, venue, city, poster, slug } = found.event;
  const cancelled = status === "cancelled" ? "Geannuleerd: " : "";
  const description = `${cancelled}${formatDate(startsAt)} om ${formatTime(startsAt)}, ${venue}, ${city}. Georganiseerd door ${found.organisation.name}.`;
  return {
    title,
    description,
    metadataBase: new URL(process.env.BETTER_AUTH_URL!),
    alternates: { canonical: `/fuiven/${slug}` },
    robots: status === "draft" ? { index: false } : undefined,
    openGraph: {
      title: cancelled + title,
      description,
      url: `/fuiven/${slug}`,
      siteName: "Fuivenzoeker",
      locale: "nl_BE",
      type: "website",
      images: poster ? `/uploads/${poster}` : undefined,
    },
    twitter: { card: poster ? "summary_large_image" : "summary" },
  };
}

export default async function EventPage({ params }: PageProps<"/fuiven/[slug]">) {
  const found = await findEvent((await params).slug);
  if (!found) notFound();

  const { id, title, status, description, poster, startsAt, endsAt, venue, address, city, province, minimumAge } =
    found.event;
  const notice =
    status === "draft"
      ? "Concept: enkel leden van je vereniging zien deze pagina."
      : status === "cancelled"
        ? "Deze fuif is geannuleerd."
        : endsAt <= new Date()
          ? "Deze fuif is voorbij."
          : null;
  // A night out ends the next morning; only a longer event needs its end date spelled out.
  const spansDays = endsAt.getTime() - startsAt.getTime() > 24 * 3_600_000;
  const map = `https://www.google.com/maps/search/?${new URLSearchParams({ api: "1", query: `${venue}, ${address}, ${city}` })}`;

  return (
    <article className={`grid items-start gap-8 ${poster ? "md:grid-cols-2" : ""}`}>
      {poster && (
        // Already resized on upload, and its proportions are unknown here.
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={`/uploads/${poster}`}
          alt={`Affiche van ${title}`}
          className="mx-auto max-h-[70vh] max-w-full border-2 border-ink shadow-[6px_6px_0_var(--color-ink)] md:max-h-none"
        />
      )}
      <div className="min-w-0 space-y-6">
        {notice && (
          <p
            className={`border-2 border-ink px-4 py-3 text-lg font-extrabold ${
              status === "cancelled" ? "bg-stamp text-paper" : "bg-flyer"
            }`}
          >
            {notice}
          </p>
        )}
        <header className={poster ? "space-y-3" : "space-y-6 border-2 border-ink bg-flyer px-5 py-10"}>
          <h1
            className={`break-words hyphens-auto ${poster ? "sm:text-5xl" : "text-5xl sm:text-7xl"} ${
              status === "cancelled" ? "line-through decoration-4" : ""
            }`}
          >
            {title}
          </h1>
          <p className="break-words">
            Door{" "}
            <Link href={`/organisaties/${found.organisation.slug}`} className="link inline-block py-2">
              {found.organisation.name}
            </Link>
          </p>
        </header>

        <dl className="space-y-4 border-y-2 border-ink py-5 [&_dt]:text-sm [&_dt]:font-semibold">
          <div>
            <dt>Wanneer</dt>
            <dd className="text-xl font-extrabold">
              {formatDate(startsAt)}
              <br />
              {formatTime(startsAt)} tot {spansDays && `${formatDate(endsAt)}, `}
              {formatTime(endsAt)}
            </dd>
          </div>
          <div>
            <dt>Waar</dt>
            <dd className="break-words">
              <span className="block text-xl font-extrabold">{venue}</span>
              {address}, {city} ({provinces[province]})
              <a href={map} target="_blank" rel="noreferrer" className="link flex min-h-11 w-fit items-center">
                Bekijk op de kaart
              </a>
            </dd>
          </div>
          {minimumAge !== null && (
            <div>
              <dt>Minimumleeftijd</dt>
              <dd className="text-xl font-extrabold">{minimumAge} jaar</dd>
            </div>
          )}
        </dl>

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
