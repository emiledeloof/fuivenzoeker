"use server";

import { randomBytes } from "node:crypto";
import { and, eq, ne, notExists } from "drizzle-orm";
import { refresh } from "next/cache";
import { notFound, redirect } from "next/navigation";
import type { ActionState } from "@/components/action-form";
import { db } from "@/db";
import { event, ticket } from "@/db/schema";
import { cancelEvent } from "@/lib/events";
import { withinLimit } from "@/lib/rate-limit";
import { deleteUpload, savePoster } from "@/lib/uploads";
import { parseEvent, slugify } from "@/lib/validation";
import { saveImage } from "../../../form-values";
import { requireEditor, requireEvent } from "../access";

const PAST = "Deze fuif is al voorbij. Pas de datum aan om ze te publiceren.";
const NOT_APPROVED = "Een moderator moet jullie organisatie nog goedkeuren. Bewaar de fuif intussen als concept.";

export async function createEvent(slug: string, form: FormData): Promise<ActionState> {
  const { user, organisation } = await requireEditor(slug);
  const { values, error } = parseEvent(form);
  if (!values) return { error };
  const publish = form.has("publish");
  if (publish && !organisation.approvedAt) return { error: NOT_APPROVED };
  if (publish && values.endsAt <= new Date()) return { error: PAST };
  if (!(await withinLimit(`create-event:${user.id}`, 20, 3600))) {
    return { error: "Je hebt net al veel fuiven gemaakt. Probeer het later opnieuw." };
  }
  const { image: poster, error: imageError } = await saveImage(form.get("poster"), savePoster, user.id);
  if (imageError) return { error: imageError };

  const [created] = await db
    .insert(event)
    .values({
      ...values,
      poster,
      organisationId: organisation.id,
      slug: `${slugify(values.title) || "fuif"}-${randomBytes(4).toString("hex")}`,
      status: publish ? "published" : "draft",
    })
    .returning();
  redirect(`/organisaties/${organisation.slug}/beheer/fuiven/${created.id}`);
}

export async function updateEvent(slug: string, id: string, form: FormData): Promise<ActionState> {
  const { user, organisation, event: current } = await requireEvent(slug, id);
  const { values, error } = parseEvent(form);
  if (!values) return { error };
  const publish = form.has("publish");
  if (publish && !organisation.approvedAt) return { error: NOT_APPROVED };
  if (publish && values.endsAt <= new Date()) return { error: PAST };
  // Its visitors would hear nothing, unlike when it is cancelled.
  if (current.status === "published" && current.endsAt > new Date() && values.endsAt <= new Date()) {
    return {
      error: "Een gepubliceerde fuif kan je niet naar het verleden verplaatsen. Annuleren kan enkel een beheerder.",
    };
  }
  const { image: poster, error: imageError } = await saveImage(form.get("poster"), savePoster, user.id);
  if (imageError) return { error: imageError };

  const [updated] = await db
    .update(event)
    .set({ ...values, poster, status: publish ? "published" : undefined }) // undefined keeps the current value
    .where(and(eq(event.id, id), ne(event.status, "cancelled")))
    .returning();
  refresh();
  if (!updated) {
    if (poster) await deleteUpload(poster);
    return { error: "Deze fuif is geannuleerd en kan niet meer aangepast worden." };
  }
  if (poster && current.poster) await deleteUpload(current.poster);
  return { saved: publish ? "De fuif is gepubliceerd." : "De fuif is opgeslagen." };
}

export async function cancelPublishedEvent(slug: string, id: string): Promise<ActionState> {
  const { user, role, event: current } = await requireEvent(slug, id);
  if (role !== "admin") notFound();
  if (!(await withinLimit(`cancel-event:${user.id}`, 10, 3600))) {
    return { error: "Je hebt net al veel fuiven geannuleerd. Probeer het later opnieuw." };
  }
  const cancelled = current.endsAt > new Date() && (await cancelEvent(id));
  refresh();
  return cancelled ? {} : { error: "Enkel een gepubliceerde fuif die nog niet voorbij is, kan je annuleren." };
}

export async function deleteEvent(slug: string, id: string): Promise<ActionState> {
  const { organisation, role } = await requireEvent(slug, id);
  if (role !== "admin") notFound();
  const [deleted] = await db
    .delete(event)
    .where(
      and(
        eq(event.id, id),
        eq(event.status, "draft"),
        notExists(db.select().from(ticket).where(eq(ticket.eventId, event.id))),
      ),
    )
    .returning();
  if (!deleted) {
    refresh();
    return { error: "Enkel een concept zonder tickets kan je verwijderen." };
  }
  if (deleted.poster) await deleteUpload(deleted.poster);
  redirect(`/organisaties/${organisation.slug}/beheer`);
}
