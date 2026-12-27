"use client";

import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import { Message } from "@/components/form";
import { findGuests, scan, undo, walkIn, type ScanCount, type ScanResult } from "./actions";
import { Camera } from "./camera";

type Shown = ScanResult | { status: "busy" | "offline" };

type CheckedIn = { ticketId: string; scannedAt: Date; name: string; typeName: string };

const RESULT_MS = 10_000; // a green result must not still be there for the next guest

type Props = { eventId: string; countUrl: string; initialCount: ScanCount };

export function Scanner({ eventId, countUrl, initialCount }: Props) {
  const t = useTranslations("scan");
  const titles = useTranslations("scanResults");
  const explanations = useTranslations("scanExplanations");
  const offline = useTranslations("site")("offline");
  const [shown, setShown] = useState<Shown>();
  const [count, setCount] = useState(initialCount);
  const [guests, setGuests] = useState<Awaited<ReturnType<typeof findGuests>>>();
  const [term, setTerm] = useState("");
  const [searchFailed, setSearchFailed] = useState(false);
  const [walkInFailed, setWalkInFailed] = useState(false);
  const [tapped, setTapped] = useState(0); // walk-ins that the server has not answered yet
  const busy = useRef(false);
  const changes = useRef({ running: 0, started: 0 });

  /** Every action that changes the count goes through here, so that an older count never replaces its answer. */
  async function change<T>(action: () => Promise<T>) {
    changes.current.running++;
    changes.current.started++;
    try {
      return await action();
    } finally {
      changes.current.running--;
    }
  }

  /** Shows the answer; false when there was none. */
  async function run(action: () => Promise<ScanResult>) {
    if (busy.current) return false;
    busy.current = true;
    setShown({ status: "busy" });
    try {
      const result = await change(action);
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

  const check = (by: Parameters<typeof scan>[1]) => run(() => scan(eventId, by));

  async function undoCheckIn({ ticketId, scannedAt, name, typeName }: CheckedIn) {
    if (!window.confirm(t("undoConfirm", { name, type: typeName }))) return;
    const answered = await run(async () => ({ ...(await undo(eventId, ticketId, scannedAt)), name, typeName }));
    if (answered && guests) await search();
  }

  async function tap(by: 1 | -1) {
    setWalkInFailed(false);
    setTapped((n) => n + by);
    const result = await change(() => walkIn(eventId, by)).catch(() => undefined);
    setTapped((n) => n - by);
    if (result) setCount(result);
    else if (result === null) setShown({ status: "no_access" });
    else setWalkInFailed(true);
  }

  useEffect(() => {
    if (!shown || shown.status === "busy") return;
    const timer = setTimeout(() => setShown(undefined), RESULT_MS);
    return () => clearTimeout(timer);
  }, [shown]);

  useEffect(() => {
    // Other phones scan too. Not a server action: those run one by one, so a slow one would hold up a scan.
    const timer = setInterval(async () => {
      const { running, started } = changes.current;
      if (running) return;
      const response = await fetch(countUrl).catch(() => null);
      const latest = response?.ok && (await response.json().catch(() => null));
      if (latest && started === changes.current.started) setCount(latest);
    }, 5000);
    return () => clearInterval(timer);
  }, [countUrl]);

  async function search() {
    const found = await findGuests(eventId, term).catch(() => undefined);
    setGuests(found);
    setSearchFailed(!found);
  }

  const details = shown && "name" in shown ? shown : undefined;
  const { ticketId, scannedAt, name, typeName } = details ?? {};
  // Without a name the account is gone, and then the ticket stays scanned.
  const checkedIn = ticketId && scannedAt && name && typeName ? { ticketId, scannedAt, name, typeName } : undefined;
  const isNeutral = !shown || shown.status === "busy" || shown.status === "undone";
  const walkIns = Math.max(0, count.walkIns + tapped);
  const colour = isNeutral ? "bg-white" : shown.status === "valid" ? "bg-green-800 text-white" : "bg-stamp text-white";

  return (
    <div className="space-y-6">
      <div className="sticky top-0 z-10 space-y-2 bg-paper py-2">
        <div
          role="alert"
          className={`flex min-h-40 flex-col justify-center rounded-lg border-2 border-ink p-4 text-center ${colour}`}
        >
          <p className="text-4xl font-extrabold">{shown ? titles(shown.status) : t("ready")}</p>
          {details?.at && <p className="text-xl font-bold">{details.at}</p>}
          {details?.name && <p className="text-xl font-bold break-words">{details.name}</p>}
          {details?.typeName && <p className="text-lg break-words">{details.typeName}</p>}
          {shown && shown.status !== "valid" && shown.status !== "already" && shown.status !== "busy" && (
            <p>{explanations(shown.status)}</p>
          )}
        </div>
        {checkedIn && (
          <button className="button w-full" onClick={() => undoCheckIn(checkedIn)}>
            {t("undo")}
          </button>
        )}
        <div className="flex flex-wrap justify-center gap-x-6 text-lg font-bold">
          <p>{t("count", count)}</p>
          <p>{t("inside", { count: count.scanned + walkIns })}</p>
        </div>
      </div>

      <Camera onCode={(code) => check({ code })} />

      <section className="space-y-2">
        <div className="flex items-center gap-3">
          <button
            className="button size-16 text-3xl"
            aria-label={t("walkInLess")}
            disabled={walkIns === 0}
            onClick={() => tap(-1)}
          >
            −1
          </button>
          <p role="status" className="grow text-center">
            <span className="block text-3xl leading-none font-extrabold">{t("number", { count: walkIns })}</span>{" "}
            {t("walkIns")}
          </p>
          <button className="button h-16 w-32 text-3xl" aria-label={t("walkInMore")} onClick={() => tap(1)}>
            +1
          </button>
        </div>
        {walkInFailed && <Message error>{t("walkInFailed")}</Message>}
      </section>

      <section className="space-y-4">
        <h2 className="text-2xl font-extrabold">{t("search")}</h2>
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
            aria-label={t("guestName")}
            minLength={2}
            maxLength={80}
            required
            className="input"
          />
          <button className="button">{t("find")}</button>
        </form>
        {searchFailed && <Message error>{offline}</Message>}
        {guests?.length === 0 && <Message>{t("noneFound")}</Message>}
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
                <div className="shrink-0 text-right text-sm">
                  <p>
                    {t("scanned")}
                    <br />
                    {guest.at}
                  </p>
                  <button
                    className="link min-h-11 cursor-pointer"
                    aria-label={t("undoLabel", { name: guest.name, type: guest.typeName })}
                    onClick={() => undoCheckIn({ ...guest, scannedAt: guest.scannedAt! })}
                  >
                    {t("undo")}
                  </button>
                </div>
              ) : (
                <button
                  className="button shrink-0"
                  aria-label={t("checkInLabel", { name: guest.name, type: guest.typeName })}
                  onClick={async () => {
                    if (await check({ ticketId: guest.ticketId })) await search();
                  }}
                >
                  {t("checkIn")}
                </button>
              )}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
