import { getSession } from "@/lib/auth";
import { getNewTickets, cancelScan } from "@/lib/door";
import { checkIn, countWalkIn, getGuests, getManagedEvent, getScanCount, undoCheckIn } from "@/lib/tickets";
import { isUuid, parseText } from "@/lib/validation";

type Context = RouteContext<"/[locale]/organisaties/[slug]/beheer/fuiven/[id]/scan/stand">;

/** What a phone asks for. `age` is how many milliseconds ago it was, because the clock of a phone can be wrong. */
export type Action =
  | { kind: "scan"; id: string; age: number; code?: string; ticketId?: string }
  | { kind: "cancel"; id: string }
  | { kind: "walkIn"; id: string; change: 1 | -1 }
  | { kind: "undo"; ticketId: string; scannedAt: string };

export type Answer = Exclude<Awaited<ReturnType<typeof answer>>, null>;
export type Refusal = { refused: "signed_out" | "no_access" };

const MAX_ACTIONS = 100;

const refuse = (refused: Refusal["refused"], status: number) =>
  Response.json({ refused } satisfies Refusal, { status });

/**
 * Everything the scan page asks after it has loaded. Not server actions: those run one by one and cannot be
 * stopped, so a slow one would hold up the queue at the door.
 */
export async function POST(request: Request, { params }: Context) {
  const [{ id }, session] = await Promise.all([params, getSession()]);
  if (!session) return refuse("signed_out", 401);
  const managed = await getManagedEvent(id, session.user.id);
  // The phone throws away what it still had to send, so it must not mistake any other 404 for this one.
  if (managed?.event.status !== "published") return refuse("no_access", 404);
  const isOver = managed.event.endsAt <= new Date();
  const result = await answer(id, session.user.id, isOver, await request.json().catch(() => null));
  return result ? Response.json(result) : new Response(null, { status: 400 });
}

async function answer(eventId: string, scannerId: string, isOver: boolean, body: Record<string, unknown> | null) {
  const { actions = [], known, search } = body ?? {};
  if (!Array.isArray(actions) || actions.length > MAX_ACTIONS) return null;
  const results = [];
  for (const action of actions) results.push(await perform(eventId, scannerId, action)); // in the order of the taps
  const term = parseText(search, 80);
  const guests = term && term.length >= 2 ? await getGuests(eventId, term, 20) : [];
  return {
    results,
    guests: guests.map(({ ticketId, name, username, typeName, scannedAt }) => ({
      ticketId,
      name,
      username,
      typeName,
      scannedAt,
    })),
    // Null: the party is over, so the phone no longer needs the list.
    list: !isOver && known && typeof known === "object" ? await getNewTickets(eventId, { ...known }) : null,
    count: await getScanCount(eventId),
    time: Date.now(), // tells which of two answers is newer
  };
}

/** Always answers, so that a phone never keeps sending something we cannot read. */
async function perform(eventId: string, scannerId: string, action: Partial<Record<string, unknown>> | null) {
  const { kind, id, ticketId } = action ?? {};
  if (kind === "undo") {
    const scannedAt = new Date(String(action!.scannedAt));
    if (!isUuid(ticketId) || isNaN(scannedAt.getTime())) return { status: "unknown" } as const;
    return { status: (await undoCheckIn(eventId, ticketId, scannedAt)) ? "undone" : "not_undone" } as const;
  }
  if (!isUuid(id)) return { status: "unknown" } as const;
  if (kind === "cancel") {
    await cancelScan(eventId, id);
    return { status: "undone" } as const;
  }
  if (kind === "walkIn") {
    const { change } = action!;
    if (change !== 1 && change !== -1) return { status: "unknown" } as const;
    await countWalkIn(eventId, change, id);
    return { status: "counted" } as const;
  }
  const { code, age } = action!;
  if (kind !== "scan" || typeof age !== "number") return { status: "unknown" } as const;
  const by = isUuid(code) ? { code } : isUuid(ticketId) ? { ticketId } : null;
  if (!by) return { status: "unknown" } as const;
  const now = Date.now();
  const at = new Date(now - Math.min(Math.max(age, 0), now)); // checkIn sets the narrower limits
  return { ...(await checkIn(eventId, by, scannerId, { id, at })), at };
}
