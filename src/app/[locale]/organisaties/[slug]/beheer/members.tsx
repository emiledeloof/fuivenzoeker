import { asc, eq } from "drizzle-orm";
import { getLocale, getTranslations } from "next-intl/server";
import { ActionForm } from "@/components/action-form";
import { Avatar } from "@/components/avatar";
import { Field } from "@/components/form";
import { db } from "@/db";
import { member, memberInvitation, memberRole, user } from "@/db/schema";
import { formatShortDate } from "@/lib/dates";
import { visibleProfile } from "@/lib/profile";
import { changeRole, inviteMember, removeMember, withdrawInvitation } from "./actions";
import { RoleSelect } from "./role-select";

type Props = { organisationId: string; slug: string; viewerId: string };

export async function Members({ organisationId, slug, viewerId }: Props) {
  const [members, invitations] = await Promise.all([
    db
      .select({ profile: user, role: member.role })
      .from(member)
      .innerJoin(user, eq(user.id, member.userId))
      .where(eq(member.organisationId, organisationId))
      .orderBy(asc(user.username)),
    db.query.memberInvitation.findMany({
      where: eq(memberInvitation.organisationId, organisationId),
      orderBy: asc(memberInvitation.email),
    }),
  ]);
  const [locale, t, roles] = await Promise.all([getLocale(), getTranslations("members"), getTranslations("roles")]);
  const now = new Date();

  return (
    <section className="space-y-6">
      <h2 className="text-2xl font-extrabold">{t("title")}</h2>
      <ul>
        {memberRole.enumValues.map((role) => (
          <li key={role}>
            <strong>{roles(role)}</strong> {t(`can.${role}`)}
          </li>
        ))}
      </ul>
      <ul className="divide-y-2 divide-ink border-y-2 border-ink">
        {members.map(({ profile, role }) => {
          const { username, name, image } = visibleProfile(profile, viewerId);
          return (
            <li key={profile.id} className="space-y-2 py-4">
              <div className="flex items-center gap-3">
                <Avatar name={name ?? username} image={image} className="size-10 text-lg" />
                <p className="min-w-0 break-words">
                  {name && <strong>{name} </strong>}@{username}
                </p>
              </div>
              <div className="flex flex-wrap items-start gap-x-4">
                <ActionForm action={changeRole.bind(null, slug, profile.id)} className="flex items-center gap-4">
                  <RoleSelect label={t("roleOf", { username })} defaultValue={role} />
                  <button className="link min-h-12 cursor-pointer" aria-label={t("saveRoleOf", { username })}>
                    {t("saveRole")}
                  </button>
                </ActionForm>
                {profile.id !== viewerId && (
                  <ActionForm
                    action={removeMember.bind(null, slug, profile.id)}
                    confirm={t("removeConfirm", { username })}
                  >
                    <button
                      className="link min-h-12 cursor-pointer text-stamp"
                      aria-label={t("removeLabel", { username })}
                    >
                      {t("remove")}
                    </button>
                  </ActionForm>
                )}
              </div>
            </li>
          );
        })}
      </ul>

      {invitations.length > 0 && (
        <div>
          <h3 className="text-lg font-bold">{t("pending")}</h3>
          <ul>
            {invitations.map(({ id, email, role, expiresAt }) => (
              <li key={id} className="flex flex-wrap items-center justify-between gap-x-4 py-2">
                <p className="min-w-0 break-words">
                  {email}
                  <span className="block text-sm">
                    {expiresAt > now
                      ? t("validUntil", { role: roles(role), date: formatShortDate(expiresAt, locale) })
                      : t("expired", { role: roles(role) })}
                  </span>
                </p>
                <ActionForm action={withdrawInvitation.bind(null, slug, id)}>
                  <button className="link min-h-11 cursor-pointer" aria-label={t("withdrawLabel", { email })}>
                    {t("withdraw")}
                  </button>
                </ActionForm>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="max-w-sm space-y-3">
        <h3 className="text-lg font-bold">{t("invite")}</h3>
        <ActionForm action={inviteMember.bind(null, slug)} className="mb-2 space-y-4">
          <Field label={t("email")} name="email" type="email" maxLength={254} required />
          <label className="block space-y-1">
            <span className="font-semibold">{t("role")}</span>
            <RoleSelect label={t("role")} defaultValue="scanner" />
          </label>
          <button className="button w-full">{t("send")}</button>
        </ActionForm>
      </div>
    </section>
  );
}
