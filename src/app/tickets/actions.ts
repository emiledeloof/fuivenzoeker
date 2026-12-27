"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { requireUser } from "@/lib/auth";
import { sendMail } from "@/lib/mail";
import { withinLimit } from "@/lib/rate-limit";
import { parseCount } from "@/lib/ticket-rules";
import { claimTickets, giveBackTicket } from "@/lib/tickets";
import { isUuid } from "@/lib/validation";

export type ClaimState = { error?: string };

export async function claim(_previous: ClaimState, form: FormData): Promise<ClaimState> {
  const user = await requireUser();
  const typeId = form.get("typeId");
  const amount = parseCount(form.get("amount"), 100);
  if (!isUuid(typeId) || !amount) return { error: "Kies hoeveel tickets je wil." };
  if (!(await withinLimit(`claim:${user.id}`, 20, 3600))) {
    return { error: "Te veel pogingen. Wacht even en probeer opnieuw." };
  }

  const result = await claimTickets(typeId, user.id, amount);
  if ("error" in result) {
    refresh(); // the availability on the page is out of date
    return result;
  }
  // The tickets are theirs already, so a mail that fails only gets logged.
  after(() =>
    sendMail(
      user.email,
      `Je tickets voor ${result.title}`,
      `Dag ${user.name},\n\nJe tickets voor ${result.title} staan klaar:\n${process.env.BETTER_AUTH_URL}/tickets\n\nToon de QR-code aan de ingang. Kan je niet komen? Geef je ticket dan terug via dezelfde link.`,
    ).catch((error) => console.error("Sending mail failed", error)),
  );
  redirect("/tickets");
}

export async function giveBack(ticketId: string): Promise<ClaimState> {
  const user = await requireUser();
  if (!isUuid(ticketId) || !(await giveBackTicket(ticketId, user.id))) {
    return { error: "Dit ticket kan je niet meer teruggeven." };
  }
  redirect("/tickets");
}
