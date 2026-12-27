"use server";

import { getLocale } from "next-intl/server";
import { requireUser } from "@/lib/auth";
import { formatShortDateTime } from "@/lib/dates";
import { checkIn, countWalkIn, getGuests, getManagedEvent, getScanCount, undoCheckIn } from "@/lib/tickets";
import { isUuid, parseText } from "@/lib/validation";

/** The scanner's user id; null when they may not scan tickets for this event. */
async function scannerFor(eventId: string) {
  const user = await requireUser();
  const managed = await getManagedEvent(eventId, user.id);
  return managed?.event.status === "published" ? user.id : null;
}

export type ScanResult = {
  status:
    "valid" | "already" | "wrong_event" | "cancelled" | "passed_on" | "unknown" | "no_access" | "undone" | "not_undone";
  name?: string;
  typeName?: string;
  ticketId?: string;
  scannedAt?: Date;
  at?: string;
  count?: ScanCount;
};

export type ScanCount = Awaited<ReturnType<typeof getScanCount>>;

/** `by` is what the QR code says, or a ticket picked from the search results. */
export async function scan(eventId: string, by: { code: string } | { ticketId: string }): Promise<ScanResult> {
  const scannerId = await scannerFor(eventId);
  if (!scannerId) return { status: "no_access" };

  if (typeof by !== "object" || !by) return { status: "unknown" };
  const value = "code" in by ? by.code : by.ticketId;
  if (!isUuid(value)) return { status: "unknown" };
  const locale = await getLocale();
  const result = await checkIn(eventId, by, scannerId);
  return {
    ...result,
    at: result.status === "already" ? formatShortDateTime(result.scannedAt, locale) : undefined,
    count: await getScanCount(eventId),
  };
}

/** `scannedAt` says which check-in to undo: the one the scanner sees. */
export async function undo(eventId: string, ticketId: string, scannedAt: Date): Promise<ScanResult> {
  if (!(await scannerFor(eventId))) return { status: "no_access" };
  if (!isUuid(ticketId) || !(scannedAt instanceof Date) || isNaN(scannedAt.getTime())) return { status: "unknown" };
  const undone = await undoCheckIn(eventId, ticketId, scannedAt);
  return { status: undone ? "undone" : "not_undone", count: await getScanCount(eventId) };
}

/** Counts someone without a ticket in (1) or takes one back (-1). Null when they may not. */
export async function walkIn(eventId: string, change: 1 | -1) {
  if (!(await scannerFor(eventId)) || (change !== 1 && change !== -1)) return null;
  await countWalkIn(eventId, change);
  return getScanCount(eventId);
}

export async function findGuests(eventId: string, search: string) {
  if (!(await scannerFor(eventId))) return [];
  const term = parseText(search, 80);
  if (!term || term.length < 2) return [];
  const locale = await getLocale();
  const guests = await getGuests(eventId, term, 20);
  return guests.map(({ ticketId, name, username, typeName, scannedAt }) => ({
    ticketId,
    name,
    username,
    typeName,
    scannedAt,
    at: scannedAt && formatShortDateTime(scannedAt, locale),
  }));
}
