"use server";

import { getTranslations } from "next-intl/server";
import { refresh } from "next/cache";
import { after } from "next/server";
import { localePath } from "@/i18n/locales";
import { localeRedirect } from "@/i18n/redirect";
import { requireUser } from "@/lib/auth";
import { sendMail } from "@/lib/mail";
import { passOnTicket } from "@/lib/pass-on";
import { withinLimit } from "@/lib/rate-limit";
import { parseCount } from "@/lib/ticket-rules";
import { claimTickets, giveBackTicket, joinWaitingList, leaveWaitingList } from "@/lib/tickets";
import { isUuid, parseText } from "@/lib/validation";

export type ClaimState = { error?: string };

export async function claim(_previous: ClaimState, form: FormData): Promise<ClaimState> {
  const user = await requireUser();
  const t = await getTranslations("errors");
  const typeId = form.get("typeId");
  const amount = parseCount(form.get("amount"), 100);
  if (!isUuid(typeId) || !amount) return { error: t("amount") };
  if (!(await withinLimit(`claim:${user.id}`, 20, 3600))) {
    return { error: t("tooManyAttempts") };
  }

  const result = await claimTickets(typeId, user.id, amount);
  if ("error" in result) {
    refresh(); // the availability on the page is out of date
    return result;
  }
  // The tickets are theirs already, so a mail that fails only gets logged.
  const { title } = result;
  const url = process.env.BETTER_AUTH_URL + localePath(user.locale, "/tickets");
  const mail = await getTranslations({ locale: user.locale, namespace: "mail" });
  after(() =>
    sendMail(user.email, mail("ticketsSubject", { title }), mail("ticketsBody", { name: user.name, title, url })).catch(
      (error) => console.error("Sending mail failed", error),
    ),
  );
  return localeRedirect("/tickets");
}

export async function passOn(ticketId: string, form: FormData): Promise<ClaimState> {
  const user = await requireUser();
  const t = await getTranslations("errors");
  if (!isUuid(ticketId)) return { error: t("cannotPassOn") };
  const friendId = parseText(form.get("friend"), 100);
  if (!friendId) return { error: t("chooseFriend") };
  if (!(await withinLimit(`pass-on:${user.id}`, 20, 3600))) return { error: t("tooManyPassedOn") };
  const error = await passOnTicket(ticketId, user.id, friendId);
  return error ? { error: t(error) } : localeRedirect("/tickets");
}

export async function giveBack(ticketId: string): Promise<ClaimState> {
  const user = await requireUser();
  if (!isUuid(ticketId) || !(await giveBackTicket(ticketId, user.id))) {
    return { error: (await getTranslations("errors"))("cannotGiveBack") };
  }
  return localeRedirect("/tickets");
}

/** Returns the error to show, if any. */
export async function joinLine(typeId: string) {
  const user = await requireUser();
  const t = await getTranslations("errors");
  if (!isUuid(typeId)) return t("ticketGone");
  if (!(await withinLimit(`waiting-list:${user.id}`, 20, 3600))) return t("tooManyAttempts");
  const error = await joinWaitingList(typeId, user.id);
  refresh();
  return error;
}

/** The refreshed page also shows it when they just got a ticket instead. */
export async function leaveLine(typeId: string) {
  const user = await requireUser();
  if (isUuid(typeId)) await leaveWaitingList(typeId, user.id);
  refresh();
  return undefined;
}
