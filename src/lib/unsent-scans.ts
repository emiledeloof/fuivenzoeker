/** What a scan found once it reached the server too late. Times are ISO dates. */
type Conflict = { status: string; at?: string; otherAt?: string };

/**
 * What the phone still has to send, and the check-ins that turned out wrong until someone has seen them.
 * Never holds a name or the code of a ticket. `at` is the clock of the phone.
 */
export type Entry =
  | { kind: "scan"; id: string; ticketId: string; hash: string; typeName: string; at: number; conflict?: Conflict }
  | { kind: "cancel"; id: string } // a scan that nobody came in with, though the server may have got it
  | { kind: "walkIn"; id: string; change: 1 | -1 };

const PREFIX = "scan:";

/** Without the check-ins that were sent and turned out wrong. */
export const toSend = (entries: Entry[]) => entries.filter((entry) => entry.kind !== "scan" || !entry.conflict);
/** Everyone who came in without the server knowing. */
export const unsent = (entries: Entry[]) => toSend(entries).filter(({ kind }) => kind !== "cancel");

// localStorage is read each time, so that two tabs on one phone share what was scanned.
export const readRaw = (eventId: string) => localStorage.getItem(PREFIX + eventId) ?? "[]";
export const readEntries = (eventId: string): Entry[] => JSON.parse(readRaw(eventId));

export function writeEntries(eventId: string, entries: Entry[]) {
  if (entries.length) localStorage.setItem(PREFIX + eventId, JSON.stringify(entries));
  else localStorage.removeItem(PREFIX + eventId);
  // The browser itself only tells the other tabs.
  window.dispatchEvent(new Event("storage"));
}

export function subscribe(onChange: () => void) {
  window.addEventListener("storage", onChange);
  return () => window.removeEventListener("storage", onChange);
}

const eventIds = () =>
  Object.keys(localStorage)
    .filter((key) => key.startsWith(PREFIX))
    .map((key) => key.slice(PREFIX.length));

/** For every party that was scanned on this phone. */
export const countUnsent = () => eventIds().reduce((sum, id) => sum + unsent(readEntries(id)).length, 0);
export const forgetScans = () => eventIds().forEach((id) => writeEntries(id, []));
