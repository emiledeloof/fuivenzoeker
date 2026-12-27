import { eq } from "drizzle-orm";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { acceptFriend, blockUser, removeFriend, requestFriend, unblockUser } from "@/app/[locale]/vrienden/actions";
import { ActionButton } from "@/components/action-button";
import { Avatar } from "@/components/avatar";
import { Link } from "@/components/link";
import { ReportButton } from "@/components/report-button";
import { db } from "@/db";
import { user } from "@/db/schema";
import { getSession } from "@/lib/auth";
import { getRelation, type Relation } from "@/lib/friends";
import { visibleProfile } from "@/lib/profile";

export async function generateMetadata({ params }: PageProps<"/[locale]/u/[username]">): Promise<Metadata> {
  return { title: `@${(await params).username}`, robots: { index: false } };
}

export default async function ProfilePage({ params }: PageProps<"/[locale]/u/[username]">) {
  const { username } = await params;
  const t = await getTranslations("profile");
  const title = await getTranslations("titles");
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
          {profile.isPrivate && relation !== "blocked" && <p>{t("private")}</p>}
          {relation === "friends" && <p>{t("friends")}</p>}
          {relation === "requested" && <p>{t("requested")}</p>}
          {relation === "received" && <p>{t("received")}</p>}
          {relation === "blocked" && <p>{t("blocked")}</p>}
        </div>
      </div>
      {relation === "self" ? (
        <nav aria-label={t("account")}>
          <ul>
            {[
              ["/instellingen", t("edit")],
              ["/vrienden", title("friends")],
              ["/tickets", title("tickets")],
              ["/organisaties", title("organisations")],
            ].map(([href, label]) => (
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
              {t("signIn")}
            </Link>
          )}
          <ReportButton target={{ userId: found.id }} />
        </>
      )}
    </div>
  );
}

async function Actions({ userId, relation }: { userId: string; relation: Relation }) {
  const t = await getTranslations("profile");
  const tFriends = await getTranslations("friends");
  const quiet = "link min-h-11 cursor-pointer";
  const remove = removeFriend.bind(null, userId);
  return (
    <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
      {relation === "none" && (
        <ActionButton action={requestFriend.bind(null, userId)}>
          {t("request")}
        </ActionButton>
      )}
      {relation === "requested" && (
        <ActionButton action={remove} className={quiet}>
          {t("withdraw")}
        </ActionButton>
      )}
      {relation === "received" && (
        <>
          <ActionButton action={acceptFriend.bind(null, userId)}>
            {tFriends("accept")}
          </ActionButton>
          <ActionButton action={remove} className={quiet}>
            {tFriends("decline")}
          </ActionButton>
        </>
      )}
      {relation === "friends" && (
        <ActionButton action={remove} className={quiet} confirm={t("removeConfirm")}>
          {t("remove")}
        </ActionButton>
      )}
      {relation === "blocked" ? (
        <ActionButton action={unblockUser.bind(null, userId)}>
          {tFriends("unblock")}
        </ActionButton>
      ) : (
        <ActionButton
          action={blockUser.bind(null, userId)}
          className={quiet}
          confirm={t("blockConfirm")}
        >
          {t("block")}
        </ActionButton>
      )}
    </div>
  );
}
