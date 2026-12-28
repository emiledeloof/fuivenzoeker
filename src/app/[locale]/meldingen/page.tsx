import { and, desc, eq, isNull, ne, or } from "drizzle-orm";
import { getLocale, getTranslations } from "next-intl/server";
import { Avatar } from "@/components/avatar";
import { Link } from "@/components/link";
import { db } from "@/db";
import { event, eventMessage, notification, organisation, user } from "@/db/schema";
import { pageTitle } from "@/i18n/page-title";
import { requireUser } from "@/lib/auth";
import { formatDateTime, formatShortDateTime } from "@/lib/dates";
import { changeValues } from "@/lib/event-changes";
import { getFriends } from "@/lib/friends";
import { visibleProfile } from "@/lib/profile";
import { MarkRead } from "./mark-read";

export const generateMetadata = pageTitle("notifications");

export default async function NotificationsPage() {
  const { id } = await requireUser();
  const [locale, t, title, change] = await Promise.all([
    getLocale(),
    getTranslations("notifications"),
    getTranslations("titles"),
    getTranslations("eventChange"),
  ]);
  const [rows, friends] = await Promise.all([
    db
      .select({
        item: notification,
        actor: user,
        event: { slug: event.slug, title: event.title, startsAt: event.startsAt },
        organisation,
        text: eventMessage.text,
      })
      .from(notification)
      .leftJoin(user, eq(user.id, notification.actorId))
      .leftJoin(event, eq(event.id, notification.eventId))
      .leftJoin(organisation, eq(organisation.id, notification.organisationId))
      .leftJoin(eventMessage, eq(eventMessage.id, notification.messageId))
      .where(and(eq(notification.userId, id), or(isNull(event.id), ne(event.status, "draft"))))
      .orderBy(desc(notification.createdAt))
      .limit(50),
    getFriends(id),
  ]);
  const friendIds = new Set(friends.map((f) => f.id));

  return (
    <div className="mx-auto max-w-xl space-y-6">
      <h1>{title("notifications")}</h1>
      <MarkRead />
      {rows.length === 0 && <p>{t("none")}</p>}
      <ul className="divide-y divide-ink/15">
        {rows.map(({ item, actor, event, organisation, text }) => {
          const profile = actor && visibleProfile(actor, id, friendIds.has(actor.id));
          const name = profile && (profile.name ?? `@${profile.username}`);
          const href =
            item.type === "friend_request"
              ? "/vrienden"
              : item.type === "friend_accepted"
                ? `/u/${profile?.username}`
                : item.type === "organisation_approved"
                  ? `/organisaties/${organisation?.slug}/beheer`
                  : item.type === "waiting_list_ticket" || item.type === "ticket_received"
                    ? "/tickets"
                    : `/fuiven/${event?.slug}`;
          return (
            <li key={item.id}>
              <Link href={href} className="flex min-h-11 items-center gap-3 py-3">
                {profile && item.type !== "event_cancelled" && (
                  <Avatar name={profile.name ?? profile.username} image={profile.image} className="size-11 text-lg" />
                )}
                <span className="min-w-0 break-words">
                  {t.rich(item.type, {
                    name: name ?? "",
                    event: event?.title ?? "",
                    organisation: organisation?.name ?? "",
                    date: event ? formatDateTime(event.startsAt, locale) : "",
                    b: (text) => <strong>{text}</strong>,
                  })}
                  {item.changes?.map((changed) => (
                    <span key={changed.field} className="block">
                      {change(changed.field, changeValues(changed, locale))}
                    </span>
                  ))}
                  {text && <span className="block whitespace-pre-wrap">{text}</span>}
                  <span className="block text-sm">{formatShortDateTime(item.createdAt, locale)}</span>
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
