import { and, eq } from "drizzle-orm";
import { getTranslations } from "next-intl/server";
import { db } from "@/db";
import { attendance, event, eventInvite, eventLike } from "@/db/schema";
import { getSession } from "@/lib/auth";
import { getFriends } from "@/lib/friends";
import { Link } from "./link";
import { ActionButton } from "./action-button";
import { Avatar } from "./avatar";
import { setGoing, setLike } from "./event-social-actions";
import { InviteForm } from "./invite-form";

export async function EventSocial({ eventId }: { eventId: string }) {
  const session = await getSession();
  const userId = session?.user.id;
  const found = await db.query.event.findFirst({ where: eq(event.id, eventId) });
  if (!found || found.status === "draft") return null;
  const isOpen = found.status === "published" && found.endsAt > new Date();

  // Ids stay on the server: strangers only get the counts.
  const [likes, attendees, friends, invites] = await Promise.all([
    db.select({ userId: eventLike.userId }).from(eventLike).where(eq(eventLike.eventId, eventId)),
    db.select({ userId: attendance.userId }).from(attendance).where(eq(attendance.eventId, eventId)),
    userId ? getFriends(userId) : [],
    userId
      ? db
          .select({ id: eventInvite.recipientId })
          .from(eventInvite)
          .where(and(eq(eventInvite.eventId, eventId), eq(eventInvite.senderId, userId)))
      : [],
  ]);
  const t = await getTranslations("social");
  const going = new Set(attendees.map((a) => a.userId));
  const invited = new Set(invites.map((i) => i.id));
  const friendsGoing = friends.filter((f) => going.has(f.id));
  const liked = likes.some((l) => l.userId === userId);
  const isGoing = userId !== undefined && going.has(userId);

  return (
    <section aria-label={t("label")} className="space-y-4">
      <p>{t("counts", { likes: likes.length, going: going.size })}</p>
      {userId ? (
        <div className="flex flex-wrap gap-3">
          <ActionButton action={setLike.bind(null, eventId, !liked)} aria-pressed={liked} className={toggle}>
            <span aria-hidden>{liked ? "♥" : "♡"}</span> {t("like")}
          </ActionButton>
          {isOpen && (
            <ActionButton action={setGoing.bind(null, eventId, !isGoing)} aria-pressed={isGoing} className={toggle}>
              {isGoing && <span aria-hidden>✓</span>} {t("going")}
            </ActionButton>
          )}
        </div>
      ) : (
        <Link href="/aanmelden" className="link inline-flex min-h-11 items-center">
          {t("signIn")}
        </Link>
      )}
      {friendsGoing.length > 0 && (
        <div className="space-y-2">
          <h2 className="text-xl font-extrabold">{t("friendsGoing")}</h2>
          <ul className="flex flex-wrap gap-x-5 gap-y-2">
            {friendsGoing.map((f) => (
              <li key={f.id}>
                <Link href={`/u/${f.username}`} className="flex min-h-11 items-center gap-2 font-semibold">
                  <Avatar name={f.name} image={f.image} className="size-9 text-base" />
                  <span className="max-w-60 truncate">{f.name}</span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}
      {isOpen && friends.length > 0 && (
        <InviteForm
          eventId={eventId}
          friends={friends
            .filter((f) => !going.has(f.id) && !invited.has(f.id))
            .map(({ id, name, image }) => ({ id, name, image }))}
        />
      )}
    </section>
  );
}

export const toggle =
  "inline-flex min-h-12 cursor-pointer items-center gap-2 rounded-lg border-2 border-ink bg-white px-5 font-bold aria-pressed:bg-ink aria-pressed:text-paper disabled:cursor-wait disabled:opacity-60";
