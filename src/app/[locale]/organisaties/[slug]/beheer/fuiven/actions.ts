"use server";

import { randomBytes } from "node:crypto";
import { and, eq, ne, notExists } from "drizzle-orm";
import { getTranslations } from "next-intl/server";
import { refresh } from "next/cache";
import type { ActionState } from "@/components/action-form";
import { db } from "@/db";
import { event, ticket } from "@/db/schema";
import { localeRedirect } from "@/i18n/redirect";
import { cancelEvent } from "@/lib/events";
import { withinLimit } from "@/lib/rate-limit";
import { deleteUpload, savePoster } from "@/lib/uploads";
import { parseEvent, slugify } from "@/lib/validation";
import { saveImage } from "../../../form-values";
import { requireAdmin, requireEvent } from "../access";

export async function createEvent(slug: string, form: FormData): Promise<ActionState> {
  const { organisation } = await requireAdmin(slug);
  const t = await getTranslations("errors");
  const { values, error } = parseEvent(form);
  if (!values) return { error: t(error) };
  const publish = form.has("publish");
  if (publish && values.endsAt <= new Date()) return { error: t("eventPast") };
  const poster = await saveImage(form.get("poster"), savePoster);
  if (poster === null) return { error: t("image") };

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
  return localeRedirect(`/organisaties/${organisation.slug}/beheer/fuiven/${created.id}`);
}

export async function updateEvent(slug: string, id: string, form: FormData): Promise<ActionState> {
  const { event: current } = await requireEvent(slug, id);
  const t = await getTranslations("errors");
  const { values, error } = parseEvent(form);
  if (!values) return { error: t(error) };
  const publish = form.has("publish");
  if (publish && values.endsAt <= new Date()) return { error: t("eventPast") };
  const poster = await saveImage(form.get("poster"), savePoster);
  if (poster === null) return { error: t("image") };

  const [updated] = await db
    .update(event)
    .set({ ...values, poster, status: publish ? "published" : undefined }) // undefined keeps the current value
    .where(and(eq(event.id, id), ne(event.status, "cancelled")))
    .returning();
  refresh();
  if (!updated) {
    if (poster) await deleteUpload(poster);
    return { error: t("eventLocked") };
  }
  if (poster && current.poster) await deleteUpload(current.poster);
  return { saved: (await getTranslations("eventForm"))(publish ? "published" : "saved") };
}

export async function cancelPublishedEvent(slug: string, id: string): Promise<ActionState> {
  const { user, event: current } = await requireEvent(slug, id);
  const t = await getTranslations("errors");
  if (!withinLimit(`cancel-event:${user.id}`, 10, 3600)) {
    return { error: t("tooManyCancelled") };
  }
  const cancelled = current.endsAt > new Date() && (await cancelEvent(id));
  refresh();
  return cancelled ? {} : { error: t("cannotCancel") };
}

export async function deleteEvent(slug: string, id: string): Promise<ActionState> {
  const { organisation } = await requireEvent(slug, id);
  const t = await getTranslations("errors");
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
    return { error: t("cannotDeleteEvent") };
  }
  if (deleted.poster) await deleteUpload(deleted.poster);
  return localeRedirect(`/organisaties/${organisation.slug}/beheer`);
}
