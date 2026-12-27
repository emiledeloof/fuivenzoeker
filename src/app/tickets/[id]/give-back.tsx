"use client";

import { useState, useTransition } from "react";
import { Message } from "@/components/form";
import { giveBack } from "../actions";

export function GiveBack({ ticketId }: { ticketId: string }) {
  const [error, setError] = useState<string>();
  const [pending, startTransition] = useTransition();
  return (
    <div>
      <button
        className="link min-h-11 cursor-pointer"
        disabled={pending}
        onClick={() => {
          if (!confirm("Je ticket teruggeven? Je plaats komt dan vrij voor iemand anders.")) return;
          startTransition(async () => setError((await giveBack(ticketId))?.error));
        }}
      >
        Ticket teruggeven
      </button>
      {error && <Message error>{error}</Message>}
    </div>
  );
}
