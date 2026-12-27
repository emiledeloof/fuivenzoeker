import { asc, eq } from "drizzle-orm";
import { ActionForm } from "@/components/action-form";
import { Avatar } from "@/components/avatar";
import { Field } from "@/components/form";
import { db } from "@/db";
import { member, memberInvitation, memberRole, user } from "@/db/schema";
import { formatShortDate } from "@/lib/dates";
import { visibleProfile } from "@/lib/profile";
import { roleDescriptions, roles } from "../../labels";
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
  const now = new Date();

  return (
    <section className="space-y-6">
      <h2 className="text-2xl font-extrabold">Leden</h2>
      <ul>
        {memberRole.enumValues.map((role) => (
          <li key={role}>
            <strong>{roles[role]}</strong> {roleDescriptions[role]}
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
                  <RoleSelect label={`Rol van ${username}`} defaultValue={role} />
                  <button className="link min-h-12 cursor-pointer" aria-label={`Rol van ${username} opslaan`}>
                    Opslaan
                  </button>
                </ActionForm>
                {profile.id !== viewerId && (
                  <ActionForm
                    action={removeMember.bind(null, slug, profile.id)}
                    confirm={`Wil je @${username} verwijderen uit de organisatie?`}
                  >
                    <button className="link min-h-12 cursor-pointer text-stamp" aria-label={`${username} verwijderen`}>
                      Verwijderen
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
          <h3 className="text-lg font-bold">Openstaande uitnodigingen</h3>
          <ul>
            {invitations.map(({ id, email, role, expiresAt }) => (
              <li key={id} className="flex flex-wrap items-center justify-between gap-x-4 py-2">
                <p className="min-w-0 break-words">
                  {email}
                  <span className="block text-sm">
                    {roles[role]}, {expiresAt > now ? `geldig tot ${formatShortDate(expiresAt)}` : "verlopen"}
                  </span>
                </p>
                <ActionForm action={withdrawInvitation.bind(null, slug, id)}>
                  <button className="link min-h-11 cursor-pointer" aria-label={`Uitnodiging voor ${email} intrekken`}>
                    Intrekken
                  </button>
                </ActionForm>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="max-w-sm space-y-3">
        <h3 className="text-lg font-bold">Iemand uitnodigen</h3>
        <ActionForm action={inviteMember.bind(null, slug)} className="mb-2 space-y-4">
          <Field label="E-mailadres" name="email" type="email" maxLength={254} required />
          <label className="block space-y-1">
            <span className="font-semibold">Rol</span>
            <RoleSelect label="Rol" defaultValue="scanner" />
          </label>
          <button className="button w-full">Uitnodiging versturen</button>
        </ActionForm>
      </div>
    </section>
  );
}
