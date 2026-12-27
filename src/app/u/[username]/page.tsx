import { eq } from "drizzle-orm";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { acceptFriend, blockUser, removeFriend, requestFriend, unblockUser } from "@/app/vrienden/actions";
import { ActionButton } from "@/components/action-button";
import { Avatar } from "@/components/avatar";
import { ReportButton } from "@/components/report-button";
import { db } from "@/db";
import { user } from "@/db/schema";
import { getSession } from "@/lib/auth";
import { getRelation, type Relation } from "@/lib/friends";
import { visibleProfile } from "@/lib/profile";

export async function generateMetadata({ params }: PageProps<"/u/[username]">): Promise<Metadata> {
  return { title: `@${(await params).username}`, robots: { index: false } };
}

export default async function ProfilePage({ params }: PageProps<"/u/[username]">) {
  const { username } = await params;
  const [session, found] = await Promise.all([
    getSession(),
    db.query.user.findFirst({ where: eq(user.username, username.toLowerCase()) }),
  ]);
  // An unconfirmed address may belong to someone else, so that account is not shown yet.
  if (!found?.emailVerified) notFound();

  const viewerId = session?.user.id;
  const relation = viewerId ? await getRelation(viewerId, found.id) : "none";
  // The same page as for an unknown name, so a blocked person cannot tell the difference.
  if (relation === "blocked_by") notFound();

  const profile = visibleProfile(
    relation === "blocked" ? { ...found, isPublic: false } : found,
    viewerId,
    relation === "friends",
  );
  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center gap-6">
        <Avatar name={profile.name ?? profile.username} image={profile.image} className="size-28 text-5xl" />
        <div className="min-w-0 space-y-2">
          <h1 className="break-words">{profile.name ?? `@${profile.username}`}</h1>
          {profile.name && <p>@{profile.username}</p>}
          {profile.isPrivate && relation !== "blocked" && <p>Dit profiel is privé.</p>}
          {relation === "friends" && <p>Jullie zijn vrienden.</p>}
          {relation === "requested" && <p>Je verzoek is verstuurd.</p>}
          {relation === "received" && <p>Wil vrienden worden met jou.</p>}
          {relation === "blocked" && <p>Je hebt deze persoon geblokkeerd.</p>}
        </div>
      </div>
      {relation === "self" ? (
        <nav aria-label="Je account">
          <ul>
            {OWN_LINKS.map(([href, label]) => (
              <li key={href}>
                <Link href={href} className="link inline-flex min-h-11 items-center">
                  {label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      ) : (
        <>
          {viewerId ? (
            <Actions userId={found.id} relation={relation} />
          ) : (
            <Link href="/aanmelden" className="link inline-flex min-h-11 items-center">
              Meld je aan om vrienden te worden
            </Link>
          )}
          <ReportButton target={{ userId: found.id }} />
        </>
      )}
    </div>
  );
}

const OWN_LINKS = [
  ["/instellingen", "Profiel bewerken"],
  ["/vrienden", "Vrienden"],
  ["/tickets", "Mijn tickets"],
  ["/organisaties", "Mijn organisaties"],
] as const;

function Actions({ userId, relation }: { userId: string; relation: Relation }) {
  const quiet = "link min-h-11 cursor-pointer";
  const remove = removeFriend.bind(null, userId);
  return (
    <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
      {relation === "none" && (
        <ActionButton action={requestFriend.bind(null, userId)}>
          Vriend worden
        </ActionButton>
      )}
      {relation === "requested" && (
        <ActionButton action={remove} className={quiet}>
          Verzoek intrekken
        </ActionButton>
      )}
      {relation === "received" && (
        <>
          <ActionButton action={acceptFriend.bind(null, userId)}>
            Aanvaarden
          </ActionButton>
          <ActionButton action={remove} className={quiet}>
            Weigeren
          </ActionButton>
        </>
      )}
      {relation === "friends" && (
        <ActionButton action={remove} className={quiet} confirm="Wil je deze vriend verwijderen?">
          Vriend verwijderen
        </ActionButton>
      )}
      {relation === "blocked" ? (
        <ActionButton action={unblockUser.bind(null, userId)}>
          Deblokkeren
        </ActionButton>
      ) : (
        <ActionButton
          action={blockUser.bind(null, userId)}
          className={quiet}
          confirm="Wil je deze persoon blokkeren? Jullie kunnen elkaar dan niet meer zien of uitnodigen."
        >
          Blokkeren
        </ActionButton>
      )}
    </div>
  );
}
