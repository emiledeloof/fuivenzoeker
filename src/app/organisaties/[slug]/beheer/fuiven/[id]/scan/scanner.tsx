"use client";

import { useEffect, useRef, useState } from "react";
import { Message } from "@/components/form";
import { findGuests, scan, type ScanResult } from "./actions";
import { Camera } from "./camera";

type Shown = ScanResult | { status: "busy" | "offline" };

const titles: Record<Shown["status"], string> = {
  valid: "GELDIG",
  already: "AL GESCAND",
  wrong_event: "ANDERE FUIF",
  cancelled: "TERUGGEGEVEN",
  unknown: "ONBEKENDE CODE",
  no_access: "GEEN TOEGANG",
  offline: "GEEN VERBINDING",
  busy: "Controleren…",
};

const explanations: Partial<typeof titles> = {
  wrong_event: "Dit ticket is voor een andere fuif.",
  cancelled: "Dit ticket is niet meer geldig.",
  unknown: "Dit is geen ticket van Fuivenzoeker.",
  no_access: "Je mag voor deze fuif geen tickets scannen, of de fuif is geannuleerd.",
  offline: "Probeer het opnieuw. Zie je dan AL GESCAND met de tijd van nu, dan is deze gast net ingecheckt.",
};

const RESULT_MS = 10_000; // a green result must not still be there for the next guest

type Props = { eventId: string; countUrl: string; initialCount: { scanned: number; total: number } };

export function Scanner({ eventId, countUrl, initialCount }: Props) {
  const [shown, setShown] = useState<Shown>();
  const [count, setCount] = useState(initialCount);
  const [guests, setGuests] = useState<Awaited<ReturnType<typeof findGuests>>>();
  const [term, setTerm] = useState("");
  const [searchFailed, setSearchFailed] = useState(false);
  const busy = useRef(false);

  /** False when the ticket was not checked. */
  async function check(by: Parameters<typeof scan>[1]) {
    if (busy.current) return false;
    busy.current = true;
    setShown({ status: "busy" });
    try {
      const result = await scan(eventId, by);
      setShown(result);
      if (result.count) setCount(result.count);
      return true;
    } catch {
      setShown({ status: "offline" });
      return false;
    } finally {
      busy.current = false;
    }
  }

  useEffect(() => {
    if (!shown || shown.status === "busy") return;
    const timer = setTimeout(() => setShown(undefined), RESULT_MS);
    return () => clearTimeout(timer);
  }, [shown]);

  useEffect(() => {
    // Other phones scan too. Not a server action: those run one by one, so a slow one would hold up a scan.
    const timer = setInterval(async () => {
      const response = await fetch(countUrl).catch(() => null);
      if (response?.ok) setCount(await response.json());
    }, 5000);
    return () => clearInterval(timer);
  }, [countUrl]);

  async function search() {
    const found = await findGuests(eventId, term).catch(() => undefined);
    setGuests(found);
    setSearchFailed(!found);
  }

  const details = shown && "name" in shown ? shown : undefined;
  const isNeutral = !shown || shown.status === "busy";
  const colour = isNeutral ? "bg-white" : shown.status === "valid" ? "bg-green-800 text-white" : "bg-stamp text-white";

  return (
    <div className="space-y-6">
      <div className="sticky top-0 z-10 space-y-2 bg-paper py-2">
        <div
          role="alert"
          className={`flex min-h-40 flex-col justify-center rounded-lg border-2 border-ink p-4 text-center ${colour}`}
        >
          <p className="text-4xl font-extrabold">{shown ? titles[shown.status] : "Klaar om te scannen"}</p>
          {details?.at && <p className="text-xl font-bold">{details.at}</p>}
          {details?.name && <p className="text-xl font-bold break-words">{details.name}</p>}
          {details?.typeName && <p className="text-lg break-words">{details.typeName}</p>}
          {shown && explanations[shown.status] && <p>{explanations[shown.status]}</p>}
        </div>
        <p className="text-center text-lg font-bold">
          {count.scanned} / {count.total} gescand
        </p>
      </div>

      <Camera onCode={(code) => check({ code })} />

      <section className="space-y-4">
        <h2 className="text-2xl font-extrabold">Zoek op naam</h2>
        <form
          onSubmit={(event) => {
            event.preventDefault();
            search();
          }}
          className="flex gap-3"
        >
          <input
            type="search"
            value={term}
            onChange={(event) => setTerm(event.target.value)}
            aria-label="Naam van de gast"
            minLength={2}
            maxLength={80}
            required
            className="input"
          />
          <button className="button">Zoeken</button>
        </form>
        {searchFailed && <Message error>Geen verbinding. Probeer het opnieuw.</Message>}
        {guests?.length === 0 && <Message>Geen gasten gevonden.</Message>}
        <ul className="divide-y">
          {guests?.map((guest) => (
            <li key={guest.ticketId} className="flex items-center justify-between gap-4 py-3">
              <div className="min-w-0">
                <p className="font-semibold break-words">{guest.name}</p>
                <p className="text-sm break-words">
                  @{guest.username}, {guest.typeName}
                </p>
              </div>
              {guest.scannedAt ? (
                <p className="shrink-0 text-right text-sm">
                  Gescand
                  <br />
                  {guest.scannedAt}
                </p>
              ) : (
                <button
                  className="button shrink-0"
                  aria-label={`${guest.name} inchecken, ${guest.typeName}`}
                  onClick={async () => {
                    if (await check({ ticketId: guest.ticketId })) await search();
                  }}
                >
                  Inchecken
                </button>
              )}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
