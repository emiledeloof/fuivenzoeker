"use client";

import { startTransition, useActionState } from "react";
import { deleteAccount, type DeleteState } from "@/app/instellingen/gegevens/actions";
import { authClient } from "@/lib/auth-client";
import { Field, Message } from "./form";

export function AccountActions() {
  const [state, remove, pending] = useActionState(
    async (previous: DeleteState, form: FormData): Promise<DeleteState> => {
      const result = await deleteAccount(previous, form);
      if (result.deleted) {
        await authClient.signOut().catch(() => {}); // only clears the cookie, the session is already gone
        // A full page load drops everything the router cached for this user.
        // eslint-disable-next-line @next/next/no-location-assign-relative-destination
        window.location.assign("/");
      }
      return result;
    },
    {},
  );

  return (
    <div className="mx-auto mt-10 max-w-sm space-y-8 border-t-2 border-ink pt-8">
      <section className="space-y-2">
        <h2 className="text-xl font-extrabold">Je gegevens</h2>
        <p>Een bestand met de gegevens die we over jou bewaren.</p>
        <a href="/instellingen/gegevens" download className="link inline-flex min-h-11 items-center">
          Download mijn gegevens
        </a>
      </section>
      <section className="space-y-4">
        <h2 className="text-xl font-extrabold">Account verwijderen</h2>
        <p>
          Je profiel, foto, vrienden en tickets worden meteen gewist. Je kunt dit niet ongedaan maken.
        </p>
        <form
          onSubmit={(event) => {
            event.preventDefault();
            const form = new FormData(event.currentTarget);
            startTransition(() => remove(form));
          }}
          className="space-y-4"
        >
          <Field label="Je wachtwoord" name="password" type="password" autoComplete="current-password" maxLength={128} required />
          {state.error && <Message error>{state.error}</Message>}
          <button className="button w-full bg-stamp hover:bg-stamp/85" disabled={pending || state.deleted}>
            Account verwijderen
          </button>
        </form>
      </section>
    </div>
  );
}
