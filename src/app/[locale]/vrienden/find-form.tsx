"use client";

import { useTranslations } from "next-intl";
import { useActionState } from "react";
import { Field, Message } from "@/components/form";
import { findUser } from "./actions";

export function FindForm() {
  const t = useTranslations("friends");
  const [error, find, pending] = useActionState(findUser, undefined);
  return (
    <form action={find} className="max-w-sm space-y-4">
      <Field
        label={t("findLabel")}
        hint={t("findHint")}
        name="username"
        maxLength={31}
        autoCapitalize="none"
        autoComplete="off"
        spellCheck={false}
        required
      />
      {error && <Message error>{error}</Message>}
      <button className="button" disabled={pending}>
        {t("find")}
      </button>
    </form>
  );
}
