"use client";

import { startTransition, useActionState, useId, useRef } from "react";
import { Message } from "@/components/form";
import type { ActionState } from "./actions";

type Props = { label: string; warning?: string; action: () => Promise<ActionState> };

/** Runs the action, after a confirmation when there is a warning. */
export function ConfirmButton({ label, warning, action }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const warningId = useId();
  const [state, run, pending] = useActionState(() => action(), {} as ActionState);

  const start = () => startTransition(run);
  const error = state.error && <Message error>{state.error}</Message>;
  if (!warning) {
    return (
      <>
        <button className="button" disabled={pending} onClick={start}>
          {label}
        </button>
        {error}
      </>
    );
  }
  return (
    <>
      <button className="link min-h-11 cursor-pointer text-stamp" onClick={() => dialog.current?.showModal()}>
        {label}
      </button>
      <dialog
        ref={dialog}
        aria-labelledby={warningId}
        className="m-auto w-[calc(100%-2rem)] max-w-md space-y-4 rounded-lg border-2 border-ink bg-paper p-5 text-ink backdrop:bg-ink/60"
      >
        <p id={warningId} className="font-semibold break-words">
          {warning}
        </p>
        {error}
        <div className="flex flex-wrap items-center gap-4">
          <button className="button bg-stamp hover:bg-stamp/85" disabled={pending} onClick={start}>
            {label}
          </button>
          <button className="link min-h-11 cursor-pointer" onClick={() => dialog.current?.close()}>
            Terug
          </button>
        </div>
      </dialog>
    </>
  );
}
