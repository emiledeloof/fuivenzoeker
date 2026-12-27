import { and, asc, eq, gt, sql } from "drizzle-orm";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { cache } from "react";
import { Avatar } from "@/components/avatar";
import { EventCard } from "@/components/event-card";
import { Link } from "@/components/link";
import { ReportButton } from "@/components/report-button";
import { db } from "@/db";
import { event } from "@/db/schema";
import { getSession } from "@/lib/auth";
import { getRole } from "@/lib/organisations";
import { findOrganisation } from "./find-organisation";

/** The organisation with the visitor's role. Until a moderator approved it, it exists only for its members. */
const findPage = cache(async (slug: string) => {
  const [session, found] = await Promise.all([getSession(), findOrganisation(slug)]);
  const role = session && found ? await getRole(found.id, session.user.id) : null;
  return found && (found.approvedAt || role) ? { found, role } : null;
});

export async function generateMetadata({ params }: PageProps<"/[locale]/organisaties/[slug]">): Promise<Metadata> {
  const found = (await findPage((await params).slug))?.found;
  return { title: found?.name, description: found?.description.slice(0, 160) };
}

export default async function OrganisationPage({ params }: PageProps<"/[locale]/organisaties/[slug]">) {
  const { slug } = await params;
  const page = await findPage(slug);
  if (!page) notFound();
  const { found, role } = page;
  const t = await getTranslations("organisations");

  const events = await db.query.event.findMany({
    where: and(eq(event.organisationId, found.id), eq(event.status, "published"), gt(event.endsAt, sql`now()`)),
    orderBy: asc(event.startsAt),
  });

  return (
    <div className="space-y-10">
      <header className="flex flex-wrap items-center gap-6">
        <Avatar name={found.name} image={found.logo} className="size-28 text-5xl" />
        <div className="min-w-0 space-y-2">
          <h1 className="break-words">{found.name}</h1>
          {role && (
            <Link href={`/organisaties/${slug}/beheer`} className="link inline-block py-2">
              {t("manage")}
            </Link>
          )}
        </div>
      </header>
      {found.description && (
        <p className="max-w-prose break-words whitespace-pre-line">{found.description}</p>
      )}
      <section className="space-y-4">
        <h2 className="text-2xl font-extrabold">{t("upcoming")}</h2>
        {events.length > 0 ? (
          <ul className="grid gap-6 sm:grid-cols-2">
            {events.map((item) => (
              <li key={item.id} className="min-w-0">
                <EventCard event={item} organisationName={found.name} />
              </li>
            ))}
          </ul>
        ) : (
          <p>{t("noneUpcoming")}</p>
        )}
      </section>
      {found.approvedAt && <ReportButton target={{ organisationId: found.id }} />}
    </div>
  );
}
