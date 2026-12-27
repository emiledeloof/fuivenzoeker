"use client";

import { useTranslations } from "next-intl";
import { unstable_rethrow } from "next/navigation";
import { startTransition, useActionState, type ReactNode } from "react";
import { Message } from "./form";

const MAX_UPLOAD_BYTES = 9 * 1024 * 1024; // just under the server action limit in next.config.ts

export type ActionState = { error?: string; saved?: string };

type Props = {
  action: (form: FormData) => Promise<ActionState>;
  /** Question to ask before the action runs. */
  confirm?: string;
  className?: string;
  /** The fields and at least one submit button. */
  children: ReactNode;
};

export function ActionForm({ action, confirm, className, children }: Props) {
  const t = useTranslations("site");
  const tooLarge = useTranslations("errors")("imageTooLarge");
  const [state, run, pending] = useActionState(
    async (_previous: ActionState, form: FormData): Promise<ActionState> => {
      for (const value of form.values()) {
        if (value instanceof File && value.size > MAX_UPLOAD_BYTES) {
          return { error: tooLarge };
        }
      }
      try {
        return await action(form);
      } catch (error) {
        unstable_rethrow(error); // redirects and 404s
        return { error: t("failed") };
      }
    },
    {},
  );

  return (
    <form
      // onSubmit instead of action: React resets a form after its action, which would undo the input on an error.
      onSubmit={(event) => {
        event.preventDefault();
        if (confirm && !window.confirm(confirm)) return;
        const form = new FormData(event.currentTarget, (event.nativeEvent as SubmitEvent).submitter);
        startTransition(() => run(form));
      }}
    >
      <fieldset disabled={pending} className={className}>
        {children}
      </fieldset>
      {state.error && !pending && <Message error>{state.error}</Message>}
      {state.saved && !pending && <Message>{state.saved}</Message>}
    </form>
  );
}
