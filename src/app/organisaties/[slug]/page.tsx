import { and, asc, eq, gt, sql } from "drizzle-orm";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cache } from "react";
import { Avatar } from "@/components/avatar";
import { EventCard } from "@/components/event-card";
import { ReportButton } from "@/components/report-button";
import { db } from "@/db";
import { event, organisation } from "@/db/schema";
import { getSession } from "@/lib/auth";
import { getRole } from "@/lib/organisations";

const findOrganisation = cache((slug: string) =>
  db.query.organisation.findFirst({ where: eq(organisation.slug, slug) }),
);

export async function generateMetadata({ params }: PageProps<"/organisaties/[slug]">): Promise<Metadata> {
  const found = await findOrganisation((await params).slug);
  return { title: found?.name, description: found?.description.slice(0, 160) };
}

export default async function OrganisationPage({ params }: PageProps<"/organisaties/[slug]">) {
  const { slug } = await params;
  const [session, found] = await Promise.all([getSession(), findOrganisation(slug)]);
  if (!found) notFound();

  const [role, events] = await Promise.all([
    session && getRole(found.id, session.user.id),
    db.query.event.findMany({
      where: and(
        eq(event.organisationId, found.id),
        eq(event.status, "published"),
        gt(event.endsAt, sql`now()`),
      ),
      orderBy: asc(event.startsAt),
    }),
  ]);

  return (
    <div className="space-y-10">
      <header className="flex flex-wrap items-center gap-6">
        <Avatar name={found.name} image={found.logo} className="size-28 text-5xl" />
        <div className="min-w-0 space-y-2">
          <h1 className="break-words">{found.name}</h1>
          {role && (
            <Link href={`/organisaties/${slug}/beheer`} className="link inline-block py-2">
              Beheren
            </Link>
          )}
        </div>
      </header>
      {found.description && (
        <p className="max-w-prose break-words whitespace-pre-line">{found.description}</p>
      )}
      <section className="space-y-4">
        <h2 className="text-2xl font-extrabold">Komende fuiven</h2>
        {events.length > 0 ? (
          <ul className="grid gap-6 sm:grid-cols-2">
            {events.map((item) => (
              <li key={item.id} className="min-w-0">
                <EventCard event={item} organisationName={found.name} />
              </li>
            ))}
          </ul>
        ) : (
          <p>Er zijn nog geen fuiven aangekondigd.</p>
        )}
      </section>
      <ReportButton target={{ organisationId: found.id }} />
    </div>
  );
}
