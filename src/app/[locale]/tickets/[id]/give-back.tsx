"use client";

import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import { Message } from "@/components/form";
import { giveBack } from "../actions";

export function GiveBack({ ticketId }: { ticketId: string }) {
  const t = useTranslations("tickets");
  const [error, setError] = useState<string>();
  const [pending, startTransition] = useTransition();
  return (
    <div>
      <button
        className="link min-h-11 cursor-pointer"
        disabled={pending}
        onClick={() => {
          if (!confirm(t("giveBackConfirm"))) return;
          startTransition(async () => setError((await giveBack(ticketId))?.error));
        }}
      >
        {t("giveBack")}
      </button>
      {error && <Message error>{error}</Message>}
    </div>
  );
}
