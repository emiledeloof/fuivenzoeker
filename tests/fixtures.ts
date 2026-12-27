import { randomBytes } from "node:crypto";
import { after } from "node:test";
import { db, pool } from "@/db";
import { event, member, organisation, ticketType, user } from "@/db/schema";
import { POST, type Action } from "@/app/[locale]/organisaties/[slug]/beheer/fuiven/[id]/scan/stand/route";
import type { Role } from "@/lib/roles";

after(() => pool.end()); // an open connection keeps the test process alive

const unique = () => `t${randomBytes(6).toString("hex")}`;

export async function newUser(values: Partial<typeof user.$inferInsert> = {}) {
  const id = unique();
  const [created] = await db
    .insert(user)
    .values({ id, username: id, name: "Test", email: `${id}@example.com`, emailVerified: true, ...values })
    .returning();
  return created;
}

/** An approved organisation with these members. */
export async function newOrganisation(
  members: Record<string, Role>,
  values: Partial<typeof organisation.$inferInsert> = {},
) {
  const [created] = await db
    .insert(organisation)
    .values({ slug: unique(), name: "Chiro", approvedAt: new Date(), ...values })
    .returning();
  await db
    .insert(member)
    .values(Object.entries(members).map(([userId, role]) => ({ userId, role, organisationId: created.id })));
  return created;
}

/** A published event that starts tomorrow. */
export async function newEvent(organisationId: string, values: Partial<typeof event.$inferInsert> = {}) {
  const [created] = await db
    .insert(event)
    .values({
      organisationId,
      slug: unique(),
      status: "published",
      title: "Winterfuif",
      startsAt: new Date(Date.now() + 24 * 3_600_000),
      endsAt: new Date(Date.now() + 30 * 3_600_000),
      venue: "Zaal",
      address: "Kerkstraat 1",
      city: "Gent",
      province: "oost-vlaanderen",
      ...values,
    })
    .returning();
  return created;
}

export async function newType(eventId: string, capacity: number, maxPerUser = capacity) {
  const [created] = await db
    .insert(ticketType)
    .values({ eventId, name: "Standaard", capacity, maxPerUser })
    .returning();
  return created;
}

/** A published event with one ticket type. */
export async function newFuif(capacity: number, maxPerUser?: number) {
  const admin = await newUser();
  const organisation = await newOrganisation({ [admin.id]: "admin" });
  const event = await newEvent(organisation.id);
  return { admin, organisation, event, type: await newType(event.id, capacity, maxPerUser) };
}

/** What the form of an event sends. */
export const eventForm = {
  title: "Winterfuif",
  description: "",
  startsAt: "2099-12-27T21:00",
  endsAt: "2099-12-28T03:00",
  venue: "Zaal",
  address: "Kerkstraat 1",
  city: "Gent",
  province: "oost-vlaanderen",
  minimumAge: "",
  doorPrice: "",
  doorPayment: "",
  cloakroom: "",
  transport: "",
};

export function form(values: Record<string, string>) {
  const data = new FormData();
  for (const [key, value] of Object.entries(values)) data.set(key, value);
  return data;
}

/** What the scan page sends, as the user of `as`; { error } when that user is refused. */
export async function askDoor(eventId: string, ...actions: Action[]) {
  const request = new Request("http://test", { method: "POST", body: JSON.stringify({ actions, known: {} }) });
  const response = await POST(request, { params: Promise.resolve({ locale: "nl", slug: "", id: eventId }) });
  const answer = await response.json();
  return response.ok ? answer : { error: answer.refused as string };
}

export const times = <T>(count: number, run: (index: number) => Promise<T>) =>
  Promise.all(Array.from({ length: count }, (_, index) => run(index)));
