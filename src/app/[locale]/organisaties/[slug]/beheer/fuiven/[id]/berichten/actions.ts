"use server";

import { getTranslations } from "next-intl/server";
import { refresh } from "next/cache";
import { notFound } from "next/navigation";
import type { ActionState } from "@/components/action-form";
import { sendMessage } from "@/lib/event-messages";
import { isUuid, parseText } from "@/lib/validation";
import { requireEvent } from "../../../access";

export async function sendEventMessage(slug: string, eventId: string, form: FormData): Promise<ActionState> {
  const { user } = await requireEvent(slug, eventId);
  const t = await getTranslations("errors");
  const id = form.get("id");
  if (!isUuid(id)) notFound();
  // A browser sends each line break as two characters, but counts one.
  const text = parseText(String(form.get("text") ?? "").replaceAll("\r\n", "\n"), 1000);
  if (!text) return { error: t("messageText") };
  const { error, state } = await sendMessage({ id, eventId, senderId: user.id, text });
  if (error) return { error: t(error) };
  refresh();
  return { saved: (await getTranslations("eventMessages"))(state === "sent" ? "done" : "held") };
}
