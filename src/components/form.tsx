"use client";

import { useTranslations } from "next-intl";
import { useState, type ComponentProps, type ReactNode } from "react";

export function Field({ label, hint, ...input }: ComponentProps<"input"> & { label: string; hint?: string }) {
  return (
    <label className="block space-y-1">
      <span className="font-semibold">{label}</span>
      <input className="input" {...input} />
      {hint && <span className="block text-sm">{hint}</span>}
    </label>
  );
}

/** Goes with the file field `field`: saveImage reads it. */
export function RemoveImage({ field, label }: { field: "photo" | "logo" | "poster"; label: string }) {
  return (
    <label className="flex min-h-11 items-center gap-3">
      <input type="checkbox" name={`remove-${field}`} className="size-5 shrink-0 accent-brand" />
      {label}
    </label>
  );
}

export function Message({ error, children }: { error?: boolean; children: ReactNode }) {
  return (
    <p role={error ? "alert" : "status"} className={`font-semibold ${error ? "text-stamp" : ""}`}>
      {children}
    </p>
  );
}

type AuthFormProps = {
  title: string;
  submit: string;
  /** Returns the error to show, if any. */
  onSubmit: (data: Record<string, string>) => Promise<string | undefined>;
  /** Replaces the form after a successful submit. */
  done?: string;
  children: ReactNode;
  footer?: ReactNode;
};

export function AuthForm({ title, submit, onSubmit, done, children, footer }: AuthFormProps) {
  const offline = useTranslations("site")("offline");
  const [error, setError] = useState<string>();
  const [state, setState] = useState<"idle" | "busy" | "done">("idle");

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = Object.fromEntries(new FormData(event.currentTarget)) as Record<string, string>;
    setState("busy");
    setError(undefined);
    const failure = await onSubmit(data).catch(() => offline);
    setError(failure);
    setState(failure ? "idle" : "done");
  }

  return (
    <div className="mx-auto max-w-sm space-y-6">
      <h1>{title}</h1>
      {state === "done" && done ? (
        <Message>{done}</Message>
      ) : (
        <form method="post" onSubmit={handleSubmit} className="space-y-4">
          {children}
          {error && <Message error>{error}</Message>}
          <button className="button w-full" disabled={state === "busy"}>
            {submit}
          </button>
        </form>
      )}
      {footer}
    </div>
  );
}
