"use client";

import { startTransition, useActionState } from "react";
import { Avatar } from "@/components/avatar";
import { Field, Message } from "@/components/form";
import { authClient } from "@/lib/auth-client";
import { saveProfile, type SaveState } from "./actions";

const MAX_PHOTO_BYTES = 9 * 1024 * 1024; // just under the server action limit in next.config.ts

type Props = { name: string; image?: string | null; isPublic: boolean };

export function SettingsForm({ name, image, isPublic }: Props) {
  const [state, save, pending] = useActionState(
    async (previous: SaveState, form: FormData): Promise<SaveState> => {
      const photo = form.get("photo");
      if (photo instanceof File && photo.size > MAX_PHOTO_BYTES) {
        return { error: "Deze foto is te groot. Kies er een van maximaal 9 MB." };
      }
      return saveProfile(previous, form);
    },
    {},
  );

  return (
    <div className="mx-auto max-w-sm space-y-8">
      <h1>Instellingen</h1>
      <form
        // onSubmit instead of action: React resets a form after its action, which would undo the input on an error.
        onSubmit={(event) => {
          event.preventDefault();
          const form = new FormData(event.currentTarget);
          startTransition(() => save(form));
        }}
        className="space-y-5"
      >
        <div className="flex items-center gap-4">
          <Avatar name={name} image={image} className="size-20 text-3xl" />
          <Field label="Profielfoto" name="photo" type="file" accept="image/jpeg,image/png,image/webp" className="w-full text-sm" />
        </div>
        <Field label="Naam" name="name" defaultValue={name} autoComplete="name" maxLength={80} required />
        <label className="flex items-start gap-3">
          <input type="checkbox" name="isPublic" defaultChecked={isPublic} className="mt-1 size-5 shrink-0 accent-ink" />
          <span>
            <span className="block font-semibold">Openbaar profiel</span>
            <span className="text-sm">
              Iedereen kan je naam en foto zien. Staat dit uit, dan zien anderen enkel je gebruikersnaam.
            </span>
          </span>
        </label>
        {state.error && <Message error>{state.error}</Message>}
        {state.saved && !pending && <Message>Je profiel is opgeslagen.</Message>}
        <button className="button w-full" disabled={pending}>
          Opslaan
        </button>
      </form>
      <button
        className="link min-h-11 cursor-pointer"
        onClick={async () => {
          await authClient.signOut();
          // A full page load drops everything the router cached for this user.
          // eslint-disable-next-line @next/next/no-location-assign-relative-destination
          window.location.assign("/");
        }}
      >
        Afmelden
      </button>
    </div>
  );
}
