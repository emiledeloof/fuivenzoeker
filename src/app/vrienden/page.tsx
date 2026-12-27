import { eq } from "drizzle-orm";
import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { ActionButton } from "@/components/action-button";
import { Avatar } from "@/components/avatar";
import { db } from "@/db";
import { block, friendship, user } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { otherPerson } from "@/lib/friends";
import { visibleProfile } from "@/lib/profile";
import { acceptFriend, removeFriend, unblockUser } from "./actions";
import { FindForm } from "./find-form";

export const metadata: Metadata = { title: "Vrienden" };

export default async function FriendsPage() {
  const { id } = await requireUser();
  const [connections, blocked] = await Promise.all([
    db
      .select({ other: user, requesterId: friendship.requesterId, acceptedAt: friendship.acceptedAt })
      .from(friendship)
      .innerJoin(user, otherPerson(id))
      .orderBy(user.username),
    db
      .select({ id: user.id, username: user.username })
      .from(block)
      .innerJoin(user, eq(user.id, block.blockedId))
      .where(eq(block.blockerId, id))
      .orderBy(user.username),
  ]);
  const people = connections.map(({ other, requesterId, acceptedAt }) => ({
    ...visibleProfile(other, id, acceptedAt !== null),
    id: other.id,
    state: acceptedAt ? "friend" : requesterId === id ? "outgoing" : "incoming",
  }));
  const friends = people.filter((p) => p.state === "friend");
  const incoming = people.filter((p) => p.state === "incoming");
  const outgoing = people.filter((p) => p.state === "outgoing");

  return (
    <div className="max-w-xl space-y-10">
      <h1>Vrienden</h1>
      {incoming.length > 0 && (
        <Section title="Nieuwe verzoeken">
          {incoming.map((p) => (
            <Person key={p.id} {...p}>
              <ActionButton action={acceptFriend.bind(null, p.id)} aria-label={`Verzoek van ${p.username} aanvaarden`}>
                Aanvaarden
              </ActionButton>
              <ActionButton
                action={removeFriend.bind(null, p.id)}
                className={quiet}
                aria-label={`Verzoek van ${p.username} weigeren`}
              >
                Weigeren
              </ActionButton>
            </Person>
          ))}
        </Section>
      )}
      <Section title="Je vrienden">
        {friends.map((p) => (
          <Person key={p.id} {...p}>
            <ActionButton
              action={removeFriend.bind(null, p.id)}
              className={quiet}
              confirm={`Wil je ${p.name} verwijderen als vriend?`}
              aria-label={`${p.name} verwijderen als vriend`}
            >
              Verwijderen
            </ActionButton>
          </Person>
        ))}
        {friends.length === 0 && <li>Je hebt nog geen vrienden. Zoek iemand via zijn of haar gebruikersnaam.</li>}
      </Section>
      <FindForm />
      {outgoing.length > 0 && (
        <Section title="Verstuurde verzoeken">
          {outgoing.map((p) => (
            <Person key={p.id} {...p}>
              <ActionButton
                action={removeFriend.bind(null, p.id)}
                className={quiet}
                aria-label={`Verzoek aan ${p.username} intrekken`}
              >
                Intrekken
              </ActionButton>
            </Person>
          ))}
        </Section>
      )}
      {blocked.length > 0 && (
        <Section title="Geblokkeerd">
          {blocked.map((p) => (
            <Person key={p.id} username={p.username} name={null} image={null}>
              <ActionButton
                action={unblockUser.bind(null, p.id)}
                className={quiet}
                aria-label={`${p.username} deblokkeren`}
              >
                Deblokkeren
              </ActionButton>
            </Person>
          ))}
        </Section>
      )}
    </div>
  );
}

const quiet = "link min-h-11 cursor-pointer";

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-3">
      <h2 className="text-2xl font-extrabold">{title}</h2>
      <ul className="space-y-4">{children}</ul>
    </section>
  );
}

type PersonProps = { username: string; name: string | null; image: string | null; children: ReactNode };

function Person({ username, name, image, children }: PersonProps) {
  return (
    <li className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
      <Link href={`/u/${username}`} className="flex min-h-11 min-w-0 items-center gap-3">
        <Avatar name={name ?? username} image={image} className="size-11 text-lg" />
        <span className="min-w-0">
          {name && <span className="block truncate font-semibold">{name}</span>}
          <span className="block truncate">@{username}</span>
        </span>
      </Link>
      <div className="flex items-center gap-4">{children}</div>
    </li>
  );
}
