import { saleState } from "../../../src/lib/ticket-rules.ts";

export const CAPACITY = 3;
export const MAX_PER_USER = 2;

export type Holder = "you" | "other";
export type Ticket = { number: number; holder: Holder; givenBack: boolean; scannedAt: string | null };
export type Sim = { tickets: Ticket[]; cancelled: boolean };

export const start = (): Sim => ({ tickets: [], cancelled: false });

const taken = (sim: Sim) => sim.tickets.filter((ticket) => !ticket.givenBack);

export const left = (sim: Sim) => CAPACITY - taken(sim).length;
export const scanned = (sim: Sim) => taken(sim).filter((ticket) => ticket.scannedAt).length;
export const total = (sim: Sim) => taken(sim).length;

/** The checks of claimTickets in the app, in the same order. */
export function claim(sim: Sim, holder: Holder): "closed" | "sold_out" | "maximum" | "claimed" {
  if (sim.cancelled) return "closed";
  const type = { capacity: CAPACITY, salesStartAt: null, salesEndAt: null };
  if (saleState(type, taken(sim).length, new Date()) === "sold_out") return "sold_out";
  if (taken(sim).filter((ticket) => ticket.holder === holder).length >= MAX_PER_USER) return "maximum";
  sim.tickets.push({ number: sim.tickets.length + 1, holder, givenBack: false, scannedAt: null });
  return "claimed";
}

export function giveBack(sim: Sim, number: number) {
  const ticket = sim.tickets.find((ticket) => ticket.number === number);
  if (!ticket || ticket.givenBack || ticket.scannedAt || sim.cancelled) return false;
  ticket.givenBack = true;
  return true;
}

export type ScanResult = "valid" | "already" | "cancelled" | "wrong_event" | "unknown" | "no_access";

/** `code` is a ticket number, or a QR code that is not a ticket for this party. */
export function scan(sim: Sim, code: number | "wrong_event" | "unknown", now: string): ScanResult {
  if (sim.cancelled) return "no_access";
  if (typeof code === "string") return code;
  const ticket = sim.tickets.find((ticket) => ticket.number === code);
  if (!ticket) return "unknown";
  if (ticket.scannedAt) return "already";
  if (ticket.givenBack) return "cancelled";
  ticket.scannedAt = now;
  return "valid";
}
