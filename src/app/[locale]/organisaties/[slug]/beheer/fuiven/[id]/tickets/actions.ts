"use server";

import { getTranslations } from "next-intl/server";
import { refresh } from "next/cache";
import { db } from "@/db";
import { ticketType } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { fromLocalInput } from "@/lib/dates";
import { canEdit } from "@/lib/roles";
import { parseCount } from "@/lib/ticket-rules";
import { deleteTicketType, getManagedEvent, updateTicketType } from "@/lib/tickets";
import { isUuid, parseText } from "@/lib/validation";

export type TypeState = { error?: string; saved?: boolean };

async function mayEdit(eventId: string) {
  const user = await requireUser();
  return canEdit((await getManagedEvent(eventId, user.id))?.role);
}

/** Without a type id this creates a new type. */
export async function saveType(
  eventId: string,
  typeId: string | null,
  _previous: TypeState,
  form: FormData,
): Promise<TypeState> {
  const t = await getTranslations("errors");
  if (!(await mayEdit(eventId))) return { error: t("noAccess") };
  if (typeId !== null && !isUuid(typeId)) return { error: t("typeGone") };

  const name = parseText(form.get("name"), 80);
  if (!name) return { error: t("typeName") };
  const capacity = parseCount(form.get("capacity"), 100_000);
  if (!capacity) return { error: t("capacity") };
  const maxPerUser = parseCount(form.get("maxPerUser"), 100);
  if (!maxPerUser) return { error: t("maxPerUser") };

  const [start, end] = [form.get("salesStartAt"), form.get("salesEndAt")];
  const salesStartAt = fromLocalInput(start);
  const salesEndAt = fromLocalInput(end);
  if ((start && !salesStartAt) || (end && !salesEndAt)) return { error: t("saleTimes") };
  if (salesStartAt && salesEndAt && salesEndAt <= salesStartAt) {
    return { error: t("saleOrder") };
  }

  const values = { name, capacity, maxPerUser, salesStartAt, salesEndAt };
  if (typeId === null) {
    await db.insert(ticketType).values({ eventId, ...values });
  } else {
    const error = await updateTicketType(eventId, typeId, values);
    if (error) return { error };
  }
  refresh();
  return { saved: true };
}

export async function removeType(eventId: string, typeId: string): Promise<TypeState> {
  const t = await getTranslations("errors");
  if (!(await mayEdit(eventId)) || !isUuid(typeId)) return { error: t("noAccess") };
  const error = await deleteTicketType(eventId, typeId);
  if (error) return { error };
  refresh();
  return {};
}
