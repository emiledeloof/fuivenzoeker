"use server";

import { getLocale } from "next-intl/server";
import { requireUser } from "@/lib/auth";
import { formatShortDateTime } from "@/lib/dates";
import { checkIn, getGuests, getManagedEvent, getScanCount } from "@/lib/tickets";
import { isUuid, parseText } from "@/lib/validation";

/** The scanner's user id; null when they may not scan tickets for this event. */
async function scannerFor(eventId: string) {
  const user = await requireUser();
  const managed = await getManagedEvent(eventId, user.id);
  return managed?.event.status === "published" ? user.id : null;
}

export type ScanResult = {
  status: "valid" | "already" | "wrong_event" | "cancelled" | "passed_on" | "unknown" | "no_access";
  name?: string;
  typeName?: string;
  at?: string;
  count?: { scanned: number; total: number };
};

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
    at: result.status === "already" ? formatShortDateTime(result.at, locale) : undefined,
    count: await getScanCount(eventId),
  };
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
    scannedAt: scannedAt && formatShortDateTime(scannedAt, locale),
  }));
}
