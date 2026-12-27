"use client";

import { useTranslations } from "next-intl";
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
  const t = useTranslations("manageTickets");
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
      <Field label={t("name")} name="name" defaultValue={type?.name} maxLength={80} required />
      <div className="grid grid-cols-2 items-end gap-4">
        <Field
          label={t("capacity")}
          name="capacity"
          type="number"
          min={1}
          max={100000}
          defaultValue={type?.capacity}
          required
        />
        <Field
          label={t("maxPerUser")}
          name="maxPerUser"
          type="number"
          min={1}
          max={100}
          defaultValue={type?.maxPerUser ?? 4}
          required
        />
      </div>
      <Field
        label={t("from")}
        name="salesStartAt"
        type="datetime-local"
        defaultValue={type?.salesStartAt}
        hint={t("fromHint")}
      />
      <Field
        label={t("until")}
        name="salesEndAt"
        type="datetime-local"
        defaultValue={type?.salesEndAt}
        hint={t("untilHint")}
      />
      {state.error && !pending && <Message error>{state.error}</Message>}
      {state.saved && !pending && <Message>{t("saved")}</Message>}
      <button className="button" disabled={pending}>
        {type ? t("save") : t("add")}
      </button>
    </form>
  );
}

export function RemoveType({ eventId, typeId, name }: { eventId: string; typeId: string; name: string }) {
  const t = useTranslations("manageTickets");
  const [error, setError] = useState<string>();
  const [pending, startRemoval] = useTransition();
  return (
    <div>
      <button
        className="link min-h-11 cursor-pointer text-stamp"
        aria-label={t("removeLabel", { name })}
        disabled={pending}
        onClick={() => {
          if (!confirm(t("removeConfirm", { name }))) return;
          startRemoval(async () => setError((await removeType(eventId, typeId)).error));
        }}
      >
        {t("remove")}
      </button>
      {error && <Message error>{error}</Message>}
    </div>
  );
}
