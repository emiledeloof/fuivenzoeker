"use client";

import { startTransition, useActionState, useState, useTransition } from "react";
import { Field, Message } from "@/components/form";
import { removeType, saveType, type TypeState } from "./actions";

type Props = {
  eventId: string;
  type?: {
    id: string;
    name: string;
    capacity: number;
    maxPerUser: number;
    salesStartAt: string;
    salesEndAt: string;
  };
};

export function TypeForm({ eventId, type }: Props) {
  const [state, save, pending] = useActionState<TypeState, FormData>(
    saveType.bind(null, eventId, type?.id ?? null),
    {},
  );
  return (
    <form
      // onSubmit instead of action: React resets a form after its action, which would undo the input on an error.
      onSubmit={(event) => {
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        startTransition(() => save(form));
      }}
      className="max-w-lg space-y-4"
    >
      <Field label="Naam" name="name" defaultValue={type?.name} maxLength={80} required />
      <div className="grid grid-cols-2 items-end gap-4">
        <Field
          label="Aantal tickets"
          name="capacity"
          type="number"
          min={1}
          max={100000}
          defaultValue={type?.capacity}
          required
        />
        <Field
          label="Max. per persoon"
          name="maxPerUser"
          type="number"
          min={1}
          max={100}
          defaultValue={type?.maxPerUser ?? 4}
          required
        />
      </div>
      <Field
        label="Beschikbaar vanaf (optioneel)"
        name="salesStartAt"
        type="datetime-local"
        defaultValue={type?.salesStartAt}
        hint="Belgische tijd. Leeg: vanaf de publicatie van de fuif."
      />
      <Field
        label="Beschikbaar tot (optioneel)"
        name="salesEndAt"
        type="datetime-local"
        defaultValue={type?.salesEndAt}
        hint="Belgische tijd. Leeg: tot het einde van de fuif."
      />
      {state.error && !pending && <Message error>{state.error}</Message>}
      {state.saved && !pending && <Message>Opgeslagen.</Message>}
      <button className="button" disabled={pending}>
        {type ? "Opslaan" : "Toevoegen"}
      </button>
    </form>
  );
}

export function RemoveType({ eventId, typeId, name }: { eventId: string; typeId: string; name: string }) {
  const [error, setError] = useState<string>();
  const [pending, startRemoval] = useTransition();
  return (
    <div>
      <button
        className="link min-h-11 cursor-pointer text-stamp"
        aria-label={`${name} verwijderen`}
        disabled={pending}
        onClick={() => {
          if (!confirm(`"${name}" verwijderen?`)) return;
          startRemoval(async () => setError((await removeType(eventId, typeId)).error));
        }}
      >
        Verwijderen
      </button>
      {error && <Message error>{error}</Message>}
    </div>
  );
}
