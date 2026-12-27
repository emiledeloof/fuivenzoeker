"use client";

import { useTranslations } from "next-intl";
import { startTransition, useActionState, useId, useRef } from "react";
import { createReport, type ReportState } from "@/app/[locale]/moderatie/actions";
import { Message } from "./form";

type Props = { target: { userId: string } | { eventId: string } | { organisationId: string } };

export function ReportDialog({ target }: Props) {
  const t = useTranslations("report");
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const [state, send, pending] = useActionState(
    (_previous: ReportState, form: FormData) => createReport(target, form),
    {},
  );

  return (
    <>
      <button className="link min-h-11 cursor-pointer text-sm" onClick={() => dialog.current?.showModal()}>
        {t("open")}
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
            {t("open")}
          </h2>
          {state.done ? (
            <Message>{t("done")}</Message>
          ) : (
            <>
              <label className="block space-y-1">
                <span className="font-semibold">{t("reason")}</span>
                <textarea name="reason" className="input py-2" rows={4} maxLength={1000} required />
                <span className="block text-sm">{t("reasonHint")}</span>
              </label>
              {state.error && <Message error>{state.error}</Message>}
              <button className="button w-full" disabled={pending}>
                {t("submit")}
              </button>
            </>
          )}
          <button type="button" className="link min-h-11 cursor-pointer" onClick={() => dialog.current?.close()}>
            {t("close")}
          </button>
        </form>
      </dialog>
    </>
  );
}
