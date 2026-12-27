import { eq } from "drizzle-orm";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Avatar } from "@/components/avatar";
import { db } from "@/db";
import { user } from "@/db/schema";
import { getSession } from "@/lib/auth";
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

  const profile = visibleProfile(found, session?.user.id);
  return (
    <div className="flex flex-wrap items-center gap-6">
      <Avatar name={profile.name ?? profile.username} image={profile.image} className="size-28 text-5xl" />
      <div className="min-w-0 space-y-2">
        <h1 className="break-words">{profile.name ?? `@${profile.username}`}</h1>
        {profile.isPrivate ? <p>Dit profiel is privé.</p> : <p>@{profile.username}</p>}
        {session?.user.id === found.id && (
          <Link href="/instellingen" className="link inline-block py-2">
            Profiel bewerken
          </Link>
        )}
      </div>
    </div>
  );
}
