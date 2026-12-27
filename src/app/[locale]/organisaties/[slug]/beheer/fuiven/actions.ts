"use server";

import { randomBytes } from "node:crypto";
import { and, eq, ne, notExists } from "drizzle-orm";
import { getTranslations } from "next-intl/server";
import { refresh } from "next/cache";
import { notFound } from "next/navigation";
import type { ActionState } from "@/components/action-form";
import { db } from "@/db";
import { event, ticket } from "@/db/schema";
import { localeRedirect } from "@/i18n/redirect";
import { findChanges, pendingNews, storeDetails } from "@/lib/event-changes";
import { cancelEvent } from "@/lib/events";
import { notifyFollowers } from "@/lib/followers";
import { withinLimit } from "@/lib/rate-limit";
import { serveEvent } from "@/lib/tickets";
import { deleteUpload, savePoster } from "@/lib/uploads";
import { parseEvent, slugify } from "@/lib/validation";
import { saveImage } from "../../../form-values";
import { requireEditor, requireEvent } from "../access";

export async function createEvent(slug: string, form: FormData): Promise<ActionState> {
  const { user, organisation } = await requireEditor(slug);
  const t = await getTranslations("errors");
  const { values, error } = parseEvent(form);
  if (!values) return { error: t(error) };
  const publish = form.has("publish");
  if (publish && !organisation.approvedAt) return { error: t("notApproved") };
  if (publish && values.endsAt <= new Date()) return { error: t("eventPast") };
  if (!(await withinLimit(`create-event:${user.id}`, 20, 3600))) {
    return { error: t("tooManyEvents") };
  }
  const { image: poster, error: imageError } = await saveImage(form.get("poster"), savePoster, user.id);
  if (imageError) return { error: t(imageError) };

  const created = await db.transaction(async (tx) => {
    const [created] = await tx
      .insert(event)
      .values({
        ...values,
        poster,
        organisationId: organisation.id,
        slug: `${slugify(values.title) || "fuif"}-${randomBytes(4).toString("hex")}`,
        status: publish ? "published" : "draft",
      })
      .returning();
    if (publish) await notifyFollowers(tx, created.id);
    return created;
  });
  return localeRedirect(`/organisaties/${organisation.slug}/beheer/fuiven/${created.id}`);
}

export async function updateEvent(slug: string, id: string, form: FormData): Promise<ActionState> {
  const { user, organisation, event: current } = await requireEvent(slug, id);
  const t = await getTranslations("errors");
  const { values, error } = parseEvent(form);
  if (!values) return { error: t(error) };
  const publish = form.has("publish");
  if (publish && !organisation.approvedAt) return { error: t("notApproved") };
  if (publish && values.endsAt <= new Date()) return { error: t("eventPast") };
  // Ending a party early is cancelling it: only for admins, and visitors hear that it does not take place.
  if (current.status === "published" && current.endsAt > new Date() && values.endsAt <= new Date()) {
    return { error: t("eventToPast") };
  }
  const isNews = current.status === "published" && findChanges(storeDetails(current), values).length > 0;
  if (isNews && !(await withinLimit(`change-event:${id}`, 10, 86400))) {
    return { error: t("tooManyChanges") };
  }
  if (publish && current.status === "draft" && !(await withinLimit(`publish-event:${user.id}`, 20, 3600))) {
    return { error: t("tooManyPublished") };
  }
  const { image: poster, error: imageError } = await saveImage(form.get("poster"), savePoster, user.id);
  if (imageError) return { error: t(imageError) };

  const updated = await db.transaction(async (tx) => {
    // Locked, so that a second editor, a cancellation and announceNextChange wait and see what this one saved,
    // and of two editors who publish at the same moment only the first tells the followers.
    const [before] = await tx
      .select()
      .from(event)
      .where(and(eq(event.id, id), ne(event.status, "cancelled")))
      .for("no key update");
    if (!before) return;
    const [updated] = await tx
      .update(event)
      .set({ ...values, ...pendingNews(before, values), poster, status: publish ? "published" : undefined }) // undefined keeps the current value
      .where(eq(event.id, id))
      .returning();
    if (publish && before.status === "draft") await notifyFollowers(tx, id);
    return updated;
  });
  refresh();
  if (!updated) {
    if (poster) await deleteUpload(poster);
    return { error: t("eventLocked") };
  }
  await serveEvent(id);
  if (poster && current.poster) await deleteUpload(current.poster);
  const saved = publish ? "published" : updated.announceAt ? "savedChange" : "saved";
  return { saved: (await getTranslations("eventForm"))(saved) };
}

export async function cancelPublishedEvent(slug: string, id: string): Promise<ActionState> {
  const { user, role, event: current } = await requireEvent(slug, id);
  if (role !== "admin") notFound();
  const t = await getTranslations("errors");
  if (!(await withinLimit(`cancel-event:${user.id}`, 10, 3600))) {
    return { error: t("tooManyCancelled") };
  }
  const cancelled = current.endsAt > new Date() && (await cancelEvent(id));
  refresh();
  return cancelled ? {} : { error: t("cannotCancel") };
}

export async function deleteEvent(slug: string, id: string): Promise<ActionState> {
  const { organisation, role } = await requireEvent(slug, id);
  if (role !== "admin") notFound();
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
