import { and, asc, eq, gt, sql } from "drizzle-orm";
import { getTranslations } from "next-intl/server";
import { ActionButton } from "@/components/action-button";
import { Avatar } from "@/components/avatar";
import { Link } from "@/components/link";
import { db } from "@/db";
import { follower, member, memberInvitation, organisation } from "@/db/schema";
import { pageTitle } from "@/i18n/page-title";
import { requireUser } from "@/lib/auth";
import { setFollow } from "./actions";

export const generateMetadata = pageTitle("organisations");

export default async function OrganisationsPage() {
  const user = await requireUser();
  const [t, title, roles] = await Promise.all([
    getTranslations("organisations"),
    getTranslations("titles"),
    getTranslations("roles"),
  ]);
  const { slug, name, logo } = organisation;
  const [organisations, invitations, followed] = await Promise.all([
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
    db
      .select({ id: organisation.id, slug, name, logo })
      .from(follower)
      .innerJoin(organisation, eq(organisation.id, follower.organisationId))
      .where(eq(follower.userId, user.id))
      .orderBy(asc(name)),
  ]);

  return (
    <div className="mx-auto max-w-xl space-y-8">
      <h1>{title("organisations")}</h1>
      {invitations.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-2xl font-extrabold">{t("invitations")}</h2>
          <ul className="space-y-2">
            {invitations.map(({ id, name, role }) => (
              <li
                key={id}
                className="flex flex-wrap items-center justify-between gap-x-4 rounded-lg border-2 border-ink bg-flyer px-4 py-2"
              >
                <span className="min-w-0 break-words">
                  <strong>{name}</strong> ({roles(role).toLowerCase()})
                </span>
                <Link href={`/uitnodiging/${id}`} className="link flex min-h-11 items-center">
                  {t.rich("view", { name, sr: (text) => <span className="sr-only">{text}</span> })}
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
                  <span className="text-sm">{roles(role)}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <p>{t("none")}</p>
      )}
      <Link href="/organisaties/nieuw" className="button">
        {title("newOrganisation")}
      </Link>
      {followed.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-2xl font-extrabold">{t("followed")}</h2>
          <ul className="divide-y-2 divide-ink border-y-2 border-ink">
            {followed.map(({ id, slug, name, logo }) => (
              <li key={id} className="flex flex-wrap items-center justify-between gap-x-4">
                <Link href={`/organisaties/${slug}`} className="flex min-w-0 items-center gap-4 py-3">
                  <Avatar name={name} image={logo} className="size-12 text-xl" />
                  <span className="link min-w-0 break-words">{name}</span>
                </Link>
                <ActionButton
                  action={setFollow.bind(null, id, false)}
                  className="link min-h-11 cursor-pointer"
                  aria-label={t("unfollowLabel", { name })}
                >
                  {t("unfollow")}
                </ActionButton>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
