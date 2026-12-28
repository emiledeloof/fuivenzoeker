"use client";

import { useLocale, useTranslations } from "next-intl";
import { useEffect, useEffectEvent, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { Message } from "@/components/form";
import { formatShortDateTime } from "@/lib/dates";
import { readEntries, readRaw, subscribe, toSend, unsent, writeEntries, type Entry } from "@/lib/unsent-scans";
import { Camera } from "./camera";
import { LostScans } from "./lost-scans";
import {
  applyBuckets,
  decide,
  emptyList,
  mark,
  nextToSend,
  settle,
  toAction,
  type Received,
  type Result,
} from "./phone";
import type { Action, Refusal } from "./stand/route";

/** `id` is the check-in on the phone, if it was made without a connection. */
type Shown = {
  status: Exclude<Result["status"], "counted"> | "busy" | "offline" | "not_listed" | Refusal["refused"];
  offline?: boolean;
  id?: string;
  ticketId?: string;
  scannedAt?: string;
  name?: string;
  typeName?: string;
};

class Refused extends Error {
  constructor(readonly reason: Refusal["refused"]) {
    super(reason);
  }
}

const RESULT_MS = 10_000; // a green result must not still be there for the next guest
const SCAN_TIMEOUT_MS = 3000; // people are queueing
const SYNC_MS = 5000;
const SYNC_TIMEOUT_MS = 8000;

const withoutState = ({ ticketId, hash, typeName }: { ticketId: string; hash: string; typeName: string }) => ({
  ticketId,
  hash,
  typeName,
});

/** crypto.randomUUID and crypto.subtle only work over https; without it there is no camera, but there is the search. */
const newId = () =>
  [8, 4, 4, 4, 12]
    .map((length) => Array.from(crypto.getRandomValues(new Uint8Array(length)), (n) => (n % 16).toString(16)).join(""))
    .join("-");

async function sha256(text: string) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

type Props = { eventId: string; url: string; initialCount: Received["count"] };

export function Scanner({ eventId, url, initialCount }: Props) {
  const t = useTranslations("scan");
  const titles = useTranslations("scanResults");
  const explanations = useTranslations("scanExplanations");
  const conflictTexts = useTranslations("scanConflicts");
  const locale = useLocale();
  const [shown, setShown] = useState<Shown>();
  const [{ count }, setLatest] = useState({ time: 0, count: initialCount });
  const [connection, setConnection] = useState<"online" | "offline" | Refusal["refused"]>("online");
  const [guests, setGuests] = useState<Received["guests"]>();
  const [term, setTerm] = useState("");
  const [names, setNames] = useState<Record<string, string>>({}); // of wrong check-ins, never stored on the phone
  const raw = useSyncExternalStore(
    subscribe,
    () => readRaw(eventId),
    () => "[]",
  );
  const entries = useMemo<Entry[]>(() => JSON.parse(raw), [raw]);
  const list = useRef(emptyList());
  const changed = useRef(new Map<string, boolean>()); // by this phone, while a sync was on its way
  const busy = useRef(false);
  const syncing = useRef(false);
  const again = useRef(false);

  const formatAt = (at: string) => formatShortDateTime(new Date(at), locale);
  const save = (change: (entries: Entry[]) => Entry[]) => writeEntries(eventId, change(readEntries(eventId)));

  /** Throws when there is no answer in time, or not from us. */
  async function ask(body: { actions?: Action[]; known?: object; search?: string }, timeout: number) {
    try {
      const response = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(timeout),
      });
      const answer: Received | Refusal = await response.json();
      if ("refused" in answer) throw new Refused(answer.refused);
      if (answer.results.length !== (body.actions?.length ?? 0)) throw new Error("not our answer");
      setConnection("online");
      setLatest((latest) => (answer.time >= latest.time ? answer : latest));
      return answer;
    } catch (error) {
      if (error instanceof Refused) list.current = emptyList();
      setConnection(error instanceof Refused ? error.reason : "offline");
      throw error;
    }
  }

  function change(ticketId: string, scanned: boolean) {
    changed.current.set(ticketId, scanned);
    mark(list.current, ticketId, scanned);
  }

  /** Sends what waits and fetches which tickets changed. */
  async function sync() {
    if (syncing.current) {
      again.current = true;
      return;
    }
    syncing.current = true;
    const known = { ...names };
    try {
      let more = true;
      while (more) {
        again.current = false;
        changed.current.clear();
        const sent = nextToSend(readEntries(eventId), known);
        const now = Date.now();
        const actions = sent.map((entry) => toAction(entry, now));
        const answer = await ask({ actions, known: list.current.versions }, SYNC_TIMEOUT_MS);
        sent.forEach((entry, i) => {
          const result = answer.results[i];
          if (entry.kind !== "scan" || result.status === "counted") return;
          known[entry.id] = ("name" in result && result.name) || "";
          if (result.status !== "undone") mark(list.current, entry.ticketId, true);
          // What was red stays red: that was someone else with the same ticket.
          setShown((current) =>
            current?.id === entry.id
              ? { ...current, ...result, status: current.status === "valid" ? result.status : current.status }
              : current,
          );
        });
        setNames({ ...known });
        save((current) => settle(current, sent, answer.results));
        if (answer.list) {
          applyBuckets(list.current, answer.list.buckets);
          if (!answer.list.more) list.current.complete = true;
          changed.current.forEach((scanned, ticketId) => mark(list.current, ticketId, scanned));
        } else {
          list.current = emptyList(); // the party is over
        }
        more = again.current || !!answer.list?.more || toSend(readEntries(eventId)).length > 0;
      }
    } catch {
      // ask() already showed it; the next round tries again.
    } finally {
      syncing.current = false;
    }
  }

  /** Runs one at a time, and shows the result; false when it did not run. */
  async function run(action: () => Promise<Shown>) {
    if (busy.current) return false;
    busy.current = true;
    setShown({ status: "busy" });
    // Also when the phone cannot store a check-in: then nobody may come in on it.
    const result = await action().catch((error): Shown => ({
      status: error instanceof Refused ? error.reason : "offline",
    }));
    setShown(result);
    busy.current = false;
    return true;
  }

  const check = (by: { code: string } | { ticketId: string }) =>
    run(async () => {
      const at = Date.now();
      const id = newId();
      const wanted = "code" in by ? { hash: await sha256(by.code) } : by;
      const look = () => decide(list.current, readEntries(eventId), wanted);

      const first = look();
      const asks = !first.entry && (connection !== "offline" || !first.ticket);
      if (asks) {
        try {
          // Earlier attempts that nobody came in with go first: one of them may have checked this ticket in.
          const cancels = readEntries(eventId).filter((entry) => entry.kind === "cancel");
          const actions = [...cancels.slice(-50), { kind: "scan", id, age: Date.now() - at, ...by } as const];
          const result = (await ask({ actions }, SCAN_TIMEOUT_MS)).results.at(-1) as Shown;
          const ticketId = result.ticketId ?? first.ticket?.ticketId;
          if (ticketId) change(ticketId, true); // whatever the answer was, nobody comes in with it any more
          return result;
        } catch (error) {
          if (error instanceof Refused) throw error;
        }
      }

      // Someone who was welcome still is: that the list says otherwise by now may well be this very attempt.
      const { status, ticket, entry } = first.status === "valid" ? first : look();
      if (status === "valid") {
        save((current) => [...current, { kind: "scan", id, at, ...withoutState(ticket) }]);
        return { status, id, typeName: ticket.typeName, offline: true };
      }
      if (asks) save((current) => [...current, { kind: "cancel", id }]);
      if (!entry) return { status, typeName: ticket?.typeName, offline: true };
      return {
        status,
        id: entry.id,
        typeName: entry.typeName,
        scannedAt: new Date(entry.at).toISOString(),
        offline: true,
      };
    });

  async function undo({ id, ticketId, scannedAt, name, typeName = "" }: Omit<Shown, "status">) {
    const question = name ? t("undoConfirm", { name, type: typeName }) : t("undoConfirmType", { type: typeName });
    if (!window.confirm(question)) return;
    const answered = await run(async () => {
      const isWaiting = (entry: Entry) => entry.id === id && entry.kind === "scan" && !entry.conflict;
      if (readEntries(eventId).some(isWaiting)) {
        save((current) => current.map((entry) => (isWaiting(entry) ? { kind: "cancel", id: entry.id } : entry)));
        sync();
        return { status: "undone", typeName };
      }
      if (!ticketId || !scannedAt) return { status: "not_undone" };
      const { results } = await ask({ actions: [{ kind: "undo", ticketId, scannedAt }] }, SCAN_TIMEOUT_MS);
      const { status } = results[0] as Shown;
      if (status === "undone") change(ticketId, false);
      return { status, name, typeName };
    });
    if (answered && guests) await search();
  }

  function tap(by: 1 | -1) {
    try {
      save((current) => [...current, { kind: "walkIn", id: newId(), change: by }]);
      sync();
    } catch {
      setShown({ status: "offline" }); // the phone cannot store it
    }
  }

  useEffect(() => {
    if (!shown || shown.status === "busy") return;
    const timer = setTimeout(() => setShown(undefined), RESULT_MS);
    return () => clearTimeout(timer);
  }, [shown]);

  const beat = useEffectEvent(() => {
    if (!syncing.current) sync();
  });
  const goOffline = useEffectEvent(() => setConnection("offline"));
  useEffect(() => {
    const [onBeat, onOffline] = [() => beat(), () => goOffline()];
    onBeat();
    const timer = setInterval(onBeat, SYNC_MS);
    window.addEventListener("online", onBeat);
    window.addEventListener("offline", onOffline);
    return () => {
      clearInterval(timer);
      window.removeEventListener("online", onBeat);
      window.removeEventListener("offline", onOffline);
    };
  }, []);

  async function search() {
    const answer = await ask({ search: term }, SYNC_TIMEOUT_MS).catch(() => undefined);
    if (answer) setGuests(answer.guests);
  }

  const waiting = unsent(entries);
  const conflicts = entries.flatMap((entry) =>
    entry.kind === "scan" && entry.conflict ? [{ ...entry, conflict: entry.conflict }] : [],
  );
  const waitingScans = waiting.filter(({ kind }) => kind === "scan").length;
  const scanned = count.scanned + waitingScans;
  const walkIns = Math.max(
    0,
    waiting.reduce((sum, entry) => sum + (entry.kind === "walkIn" ? entry.change : 0), count.walkIns),
  );
  // Without a name the account is gone, and then the ticket stays scanned.
  const canUndo =
    shown &&
    (shown.status === "valid" || shown.status === "already") &&
    ((shown.ticketId && shown.scannedAt && shown.name) || waiting.some(({ id }) => id === shown.id));
  const isNeutral = !shown || shown.status === "busy" || shown.status === "undone";
  const colour = isNeutral ? "bg-white" : shown.status === "valid" ? "bg-green-800 text-white" : "bg-stamp text-white";

  return (
    <div className="space-y-6">
      <div className="sticky top-0 z-10 space-y-2 bg-paper py-2">
        <div
          role="alert"
          className={`flex min-h-40 flex-col justify-center rounded-2xl border border-ink/15 p-4 text-center ${colour}`}
        >
          <p className="text-4xl font-extrabold">{shown ? titles(shown.status) : t("ready")}</p>
          {shown?.status === "already" && shown.scannedAt && (
            <p className="text-xl font-bold">{formatAt(shown.scannedAt)}</p>
          )}
          {shown?.name && <p className="text-xl font-bold break-words">{shown.name}</p>}
          {shown?.typeName && <p className="text-lg break-words">{shown.typeName}</p>}
          {shown?.offline && <p className="font-bold">{t("checkedOffline")}</p>}
          {shown && shown.status !== "valid" && shown.status !== "already" && shown.status !== "busy" && (
            <p>{explanations(shown.status)}</p>
          )}
        </div>
        {canUndo && (
          <button className="button w-full" onClick={() => undo(shown)}>
            {t("undo")}
          </button>
        )}
        <div className="flex flex-wrap justify-center gap-x-6 text-lg font-bold">
          <p>{t("count", { scanned, total: count.total })}</p>
          <p>{t("inside", { count: scanned + walkIns })}</p>
        </div>
        <p role="status" className="text-center text-sm font-semibold">
          {t(connection)}
          {waiting.length > 0 && ` · ${t("waiting", { count: waiting.length })}`}
        </p>
      </div>

      {connection === "no_access" && <LostScans eventId={eventId} />}

      {conflicts.length > 0 && (
        <section className="space-y-3 rounded-2xl border-2 border-stamp p-4">
          <h2 className="text-3xl">{t("conflicts")}</h2>
          <p role="alert">{t("conflictsHint", { count: conflicts.length })}</p>
          <ul className="divide-y divide-ink/15">
            {conflicts.map(({ id, typeName, at, conflict }) => (
              <li key={id} className="py-2 break-words">
                <p className="font-semibold">{[names[id], typeName].filter(Boolean).join(", ")}</p>
                <p className="text-sm">
                  {conflictTexts(conflict.status as "already", {
                    at: formatAt(conflict.at ?? new Date(at).toISOString()),
                    other: conflict.otherAt ? formatAt(conflict.otherAt) : "",
                  })}
                </p>
              </li>
            ))}
          </ul>
          <button className="button" onClick={() => save(toSend)}>
            {t("dismiss")}
          </button>
        </section>
      )}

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
      </section>

      <section className="space-y-4">
        <h2 className="text-3xl">{t("search")}</h2>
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
          <button className="button" disabled={connection === "offline"}>
            {t("find")}
          </button>
        </form>
        {connection === "offline" && <Message>{t("searchOffline")}</Message>}
        {guests?.length === 0 && <Message>{t("noneFound")}</Message>}
        <ul className="divide-y divide-ink/15">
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
                    {formatAt(guest.scannedAt)}
                  </p>
                  <button
                    className="link min-h-11 cursor-pointer"
                    aria-label={t("undoLabel", { name: guest.name, type: guest.typeName })}
                    onClick={() => undo({ ...guest, scannedAt: guest.scannedAt! })}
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
