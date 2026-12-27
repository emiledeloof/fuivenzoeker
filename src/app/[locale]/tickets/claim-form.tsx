"use client";

import { useTranslations } from "next-intl";
import { startTransition, useActionState } from "react";
import { Message } from "@/components/form";
import { claim, type ClaimState } from "./actions";

type Props = { typeId: string; name: string; most: number };

export function ClaimForm({ typeId, name, most }: Props) {
  const t = useTranslations("claim");
  const [state, submit, pending] = useActionState<ClaimState, FormData>(claim, {});
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        startTransition(() => submit(form));
      }}
      className="space-y-3"
    >
      <input type="hidden" name="typeId" value={typeId} />
      <div className="flex gap-3">
        <select name="amount" aria-label={t("amount", { name })} className="input max-w-24">
          {Array.from({ length: most }, (_, index) => (
            <option key={index}>{index + 1}</option>
          ))}
        </select>
        <button className="button" disabled={pending}>
          {t("submit")}
        </button>
      </div>
      <p className="text-sm">{t("visible")}</p>
      {state.error && !pending && <Message error>{state.error}</Message>}
    </form>
  );
}
