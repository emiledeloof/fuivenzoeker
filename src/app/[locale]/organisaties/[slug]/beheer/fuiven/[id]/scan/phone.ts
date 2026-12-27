import type { Buckets } from "@/lib/door";
import type { Entry } from "@/lib/unsent-scans";
import type { Action, Answer } from "./stand/route";

/** What is left of a value after it was sent as JSON. */
type Sent<T> = T extends Date ? string : T extends object ? { [K in keyof T]: Sent<T[K]> } : T;
export type Received = Sent<Answer>;
export type Result = Received["results"][number];

type Ticket = { ticketId: string; hash: string; typeName: string; scanned: boolean };

/** The valid tickets, only in memory. `complete` once all of them have come in. */
export type TicketList = { tickets: Map<string, Ticket>; versions: Record<string, string>; complete: boolean };

export const emptyList = (): TicketList => ({ tickets: new Map(), versions: {}, complete: false });

const bucketOf = (ticketId: string) => ticketId.slice(0, 2);

export function applyBuckets(list: TicketList, buckets: Buckets) {
  for (const [name, { version, tickets }] of Object.entries(buckets)) {
    for (const id of list.tickets.keys()) if (bucketOf(id) === name) list.tickets.delete(id);
    for (const [ticketId, hash, typeName, scanned] of tickets) {
      list.tickets.set(ticketId, { ticketId, hash, typeName, scanned });
    }
    list.versions[name] = version;
  }
}

/** Changes a ticket before the server sends it again, and makes sure that it does. */
export function mark(list: TicketList, ticketId: string, scanned: boolean) {
  const ticket = list.tickets.get(ticketId);
  if (!ticket) return;
  ticket.scanned = scanned;
  list.versions[bucketOf(ticketId)] = "changed";
}

/** What the phone can say about a ticket by itself. `entry` is its own check-in that has not been sent. */
export function decide(list: TicketList, entries: Entry[], wanted: { ticketId?: string; hash?: string }) {
  const isWanted = (one: { ticketId: string; hash: string }) =>
    one.ticketId === wanted.ticketId || one.hash === wanted.hash;
  const entry = entries.find((one) => one.kind === "scan" && !one.conflict && isWanted(one));
  if (entry?.kind === "scan") return { status: "already", entry } as const;
  const ticket = [...list.tickets.values()].find(isWanted);
  if (ticket) return { status: ticket.scanned ? "already" : "valid", ticket } as const;
  // Without the whole list, "not on the list" would mean nothing.
  return { status: list.complete ? "not_listed" : "offline" } as const;
}

/** What goes out next, in order. Asks again about a wrong check-in whose name we do not have: names are not kept. */
export const nextToSend = (entries: Entry[], names: Record<string, string>) =>
  entries.filter((entry) => entry.kind !== "scan" || !entry.conflict || !(entry.id in names)).slice(0, 50);

export function toAction(entry: Entry, now: number): Action {
  if (entry.kind !== "scan") return entry;
  return { kind: "scan", id: entry.id, ticketId: entry.ticketId, age: now - entry.at };
}

/** What is left after the server answered `sent`. Something undone meanwhile still has to be cancelled. */
export function settle(entries: Entry[], sent: Entry[], results: Result[]): Entry[] {
  return entries.flatMap((entry) => {
    const index = sent.findIndex(({ id, kind }) => id === entry.id && kind === entry.kind);
    if (index < 0) return [entry];
    if (entry.kind !== "scan") return [];
    if (entry.conflict) return [entry];
    const result = results[index];
    if (result.status === "valid" || result.status === "undone") return [];
    const otherAt = "scannedAt" in result ? result.scannedAt : "cancelledAt" in result ? result.cancelledAt : undefined;
    const at = "at" in result ? result.at : undefined; // by the clock of the server, like the other time
    return [{ ...entry, conflict: { status: result.status, at, otherAt } }];
  });
}
