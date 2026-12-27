"use client";

import { unstable_rethrow } from "next/navigation";
import { useActionState, type ComponentProps } from "react";
import { Message } from "./form";

type Props = Pick<ComponentProps<"button">, "children" | "className" | "aria-label" | "aria-pressed"> & {
  /** Returns the error to show, if any. */
  action: () => Promise<string | undefined>;
  /** Question to answer before the action runs. */
  confirm?: string;
};

/** A button for one server action, disabled while it runs. */
export function ActionButton({ action, confirm, className = "button", ...button }: Props) {
  const [error, run, pending] = useActionState(async () => {
    try {
      return await action();
    } catch (error) {
      unstable_rethrow(error);
      return "Er ging iets mis. Probeer het opnieuw.";
    }
  }, undefined);

  return (
    <form
      action={run}
      onSubmit={(event) => {
        if (confirm && !window.confirm(confirm)) event.preventDefault();
      }}
    >
      <button className={className} disabled={pending} {...button} />
      {error && <Message error>{error}</Message>}
    </form>
  );
}
