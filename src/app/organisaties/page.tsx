import { and, asc, eq, gt, sql } from "drizzle-orm";
import type { Metadata } from "next";
import Link from "next/link";
import { Avatar } from "@/components/avatar";
import { db } from "@/db";
import { member, memberInvitation, organisation } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { roles } from "./labels";

export const metadata: Metadata = { title: "Mijn organisaties" };

export default async function OrganisationsPage() {
  const user = await requireUser();
  const { slug, name, logo } = organisation;
  const [organisations, invitations] = await Promise.all([
    db
      .select({ slug, name, logo, role: member.role })
      .from(member)
      .innerJoin(organisation, eq(organisation.id, member.organisationId))
      .where(eq(member.userId, user.id))
      .orderBy(asc(name)),
    db
      .select({ id: memberInvitation.id, name, role: memberInvitation.role })
      .from(memberInvitation)
      .innerJoin(organisation, eq(organisation.id, memberInvitation.organisationId))
      .where(and(eq(memberInvitation.email, user.email), gt(memberInvitation.expiresAt, sql`now()`)))
      .orderBy(asc(name)),
  ]);

  return (
    <div className="mx-auto max-w-xl space-y-8">
      <h1>Mijn organisaties</h1>
      {invitations.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-2xl font-extrabold">Uitnodigingen</h2>
          <ul className="space-y-2">
            {invitations.map(({ id, name, role }) => (
              <li
                key={id}
                className="flex flex-wrap items-center justify-between gap-x-4 rounded-lg border-2 border-ink bg-flyer px-4 py-2"
              >
                <span className="min-w-0 break-words">
                  <strong>{name}</strong> ({roles[role].toLowerCase()})
                </span>
                <Link href={`/uitnodiging/${id}`} className="link flex min-h-11 items-center">
                  Bekijken<span className="sr-only">: uitnodiging van {name}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
      {organisations.length > 0 ? (
        <ul className="divide-y-2 divide-ink border-y-2 border-ink">
          {organisations.map(({ slug, name, logo, role }) => (
            <li key={slug}>
              <Link href={`/organisaties/${slug}/beheer`} className="flex items-center gap-4 py-3">
                <Avatar name={name} image={logo} className="size-12 text-xl" />
                <span className="min-w-0">
                  <span className="link block break-words">{name}</span>
                  <span className="text-sm">{roles[role]}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <p>Je hoort nog bij geen enkele organisatie. Maak er een om jullie fuiven aan te kondigen.</p>
      )}
      <Link href="/organisaties/nieuw" className="button">
        Nieuwe organisatie
      </Link>
    </div>
  );
}
