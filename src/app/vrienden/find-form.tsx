"use client";

import { useActionState } from "react";
import { Field, Message } from "@/components/form";
import { findUser } from "./actions";

export function FindForm() {
  const [error, find, pending] = useActionState(findUser, undefined);
  return (
    <form action={find} className="max-w-sm space-y-4">
      <Field
        label="Zoek op gebruikersnaam"
        hint="Vul de volledige gebruikersnaam in."
        name="username"
        maxLength={31}
        autoCapitalize="none"
        autoComplete="off"
        spellCheck={false}
        required
      />
      {error && <Message error>{error}</Message>}
      <button className="button" disabled={pending}>
        Zoeken
      </button>
    </form>
  );
}
