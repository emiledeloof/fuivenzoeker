"use client";

import { startTransition, useActionState, useId, useRef } from "react";
import { createReport, type ActionState } from "@/app/moderatie/actions";
import { Message } from "./form";

type Props = { target: { userId: string } | { eventId: string } | { organisationId: string } };

export function ReportDialog({ target }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const [state, send, pending] = useActionState(
    (_previous: ActionState, form: FormData) => createReport(target, form),
    {},
  );

  return (
    <>
      <button className="link min-h-11 cursor-pointer text-sm" onClick={() => dialog.current?.showModal()}>
        Melden
      </button>
      <dialog
        ref={dialog}
        aria-labelledby={titleId}
        className="m-auto w-[calc(100%-2rem)] max-w-md rounded-lg border-2 border-ink bg-paper p-5 text-ink backdrop:bg-ink/60"
      >
        <form
          onSubmit={(event) => {
            event.preventDefault();
            const form = new FormData(event.currentTarget);
            startTransition(() => send(form));
          }}
          className="space-y-4"
        >
          <h2 id={titleId} className="text-2xl font-extrabold">
            Melden
          </h2>
          {state.done ? (
            <Message>Bedankt voor je melding. Een moderator bekijkt ze.</Message>
          ) : (
            <>
              <label className="block space-y-1">
                <span className="font-semibold">Wat is er mis?</span>
                <textarea name="reason" className="input py-2" rows={4} maxLength={1000} required />
                <span className="block text-sm">Enkel moderatoren lezen dit.</span>
              </label>
              {state.error && <Message error>{state.error}</Message>}
              <button className="button w-full" disabled={pending}>
                Melding versturen
              </button>
            </>
          )}
          <button type="button" className="link min-h-11 cursor-pointer" onClick={() => dialog.current?.close()}>
            Sluiten
          </button>
        </form>
      </dialog>
    </>
  );
}
