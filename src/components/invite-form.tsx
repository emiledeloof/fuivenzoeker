"use client";

import { unstable_rethrow } from "next/navigation";
import { startTransition, useActionState } from "react";
import { Avatar } from "./avatar";
import { inviteFriends, type InviteState } from "./event-social-actions";
import { Message } from "./form";

type Props = { eventId: string; friends: { id: string; name: string; image: string | null }[] };

export function InviteForm({ eventId, friends }: Props) {
  const [state, invite, pending] = useActionState(
    async (_previous: InviteState, form: FormData): Promise<InviteState> => {
      try {
        return await inviteFriends(eventId, form);
      } catch (error) {
        unstable_rethrow(error);
        return { error: "Er ging iets mis. Probeer het opnieuw." };
      }
    },
    {},
  );

  return (
    <details>
      <summary className="link flex min-h-11 w-fit cursor-pointer items-center">Vrienden uitnodigen</summary>
      <form
        // onSubmit instead of action: React resets a form after its action, which would undo the choice on an error.
        onSubmit={(event) => {
          event.preventDefault();
          const form = new FormData(event.currentTarget);
          startTransition(() => invite(form));
        }}
        className="max-w-sm space-y-4 pt-2"
      >
        {friends.length > 0 ? (
          <fieldset className="max-h-72 overflow-y-auto">
            <legend className="sr-only">Wie wil je uitnodigen?</legend>
            {friends.map((friend) => (
              <label key={friend.id} className="flex min-h-12 items-center gap-3">
                <input type="checkbox" name="friend" value={friend.id} className="size-5 shrink-0 accent-ink" />
                <Avatar name={friend.name} image={friend.image} className="size-9 text-base" />
                <span className="min-w-0 truncate">{friend.name}</span>
              </label>
            ))}
          </fieldset>
        ) : (
          <p>Al je vrienden zijn uitgenodigd of gaan al.</p>
        )}
        {state.error && <Message error>{state.error}</Message>}
        {state.sent && !pending && <Message>Je uitnodiging is verstuurd.</Message>}
        {friends.length > 0 && (
          <button className="button" disabled={pending}>
            Uitnodigen
          </button>
        )}
      </form>
    </details>
  );
}
