import { and, desc, eq, isNull, ne, or } from "drizzle-orm";
import type { Metadata } from "next";
import Link from "next/link";
import { Avatar } from "@/components/avatar";
import { db } from "@/db";
import { event, notification, user } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { formatShortDate, formatTime } from "@/lib/dates";
import { getFriends } from "@/lib/friends";
import { visibleProfile } from "@/lib/profile";
import { MarkRead } from "./mark-read";

export const metadata: Metadata = { title: "Meldingen" };

const TEXT = {
  friend_request: "wil vrienden worden.",
  friend_accepted: "is nu je vriend.",
  event_invite: "nodigt je uit voor",
  event_cancelled: "is geannuleerd.",
};

export default async function NotificationsPage() {
  const { id } = await requireUser();
  const [rows, friends] = await Promise.all([
    db
      .select({ item: notification, actor: user, event: { slug: event.slug, title: event.title } })
      .from(notification)
      .leftJoin(user, eq(user.id, notification.actorId))
      .leftJoin(event, eq(event.id, notification.eventId))
      .where(and(eq(notification.userId, id), or(isNull(event.id), ne(event.status, "draft"))))
      .orderBy(desc(notification.createdAt))
      .limit(50),
    getFriends(id),
  ]);
  const friendIds = new Set(friends.map((f) => f.id));

  return (
    <div className="max-w-xl space-y-6">
      <h1>Meldingen</h1>
      <MarkRead />
      {rows.length === 0 && <p>Je hebt nog geen meldingen.</p>}
      <ul className="divide-y-2 divide-ink/10">
        {rows.map(({ item, actor, event }) => {
          const profile = actor && visibleProfile(actor, id, friendIds.has(actor.id));
          const name = profile && (profile.name ?? `@${profile.username}`);
          const href =
            item.type === "friend_request"
              ? "/vrienden"
              : item.type === "friend_accepted"
                ? `/u/${profile?.username}`
                : `/fuiven/${event?.slug}`;
          return (
            <li key={item.id}>
              <Link href={href} className="flex min-h-11 items-center gap-3 py-3">
                {profile && item.type !== "event_cancelled" && (
                  <Avatar name={profile.name ?? profile.username} image={profile.image} className="size-11 text-lg" />
                )}
                <span className="min-w-0 break-words">
                  <strong>{item.type === "event_cancelled" ? event?.title : name}</strong> {TEXT[item.type]}
                  {item.type === "event_invite" && <strong> {event?.title}</strong>}
                  <span className="block text-sm">
                    {formatShortDate(item.createdAt)} om {formatTime(item.createdAt)}
                  </span>
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
