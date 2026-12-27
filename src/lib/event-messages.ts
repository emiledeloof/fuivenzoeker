import { and, desc, eq, inArray, isNull } from "drizzle-orm";
import { union } from "drizzle-orm/pg-core";
import { db } from "@/db";
import { attendance, event, eventMessage, notification, organisation, ticket, user } from "@/db/schema";
import { translator } from "@/i18n/messages";
import { findListed } from "./check-text";
import type { Transaction } from "./friends";
import { queueMail, siteUrl } from "./mail";
import { mailModerators, recordDecision } from "./moderators";
import { withinLimit } from "./rate-limit";

/** Everyone who is going or has a valid ticket. Not the waiting list, and no unconfirmed or blocked accounts. */
const recipients = (eventId: string) =>
  and(
    eq(user.emailVerified, true),
    isNull(user.bannedAt),
    inArray(
      user.id,
      union(
        db
          .select({ id: ticket.userId })
          .from(ticket)
          .where(and(eq(ticket.eventId, eventId), isNull(ticket.cancelledAt))),
        db.select({ id: attendance.userId }).from(attendance).where(eq(attendance.eventId, eventId)),
      ),
    ),
  );

export const countRecipients = (eventId: string) => db.$count(user, recipients(eventId));

export const getEventMessages = (eventId: string) =>
  db
    .select({
      id: eventMessage.id,
      text: eventMessage.text,
      state: eventMessage.state,
      createdAt: eventMessage.createdAt,
    })
    .from(eventMessage)
    .where(eq(eventMessage.eventId, eventId))
    .orderBy(desc(eventMessage.createdAt));

/** Locked, so that messages for one event, decisions about them and its cancellation go one after the other. */
async function lockEvent(tx: Transaction, eventId: string) {
  const [found] = await tx
    .select({ event, organisation })
    .from(event)
    .innerJoin(organisation, eq(organisation.id, event.organisationId))
    .where(eq(event.id, eventId))
    .for("no key update", { of: event });
  if (!found) return;
  const isOpen = found.event.status === "published" && found.event.endsAt > new Date() && found.organisation.approvedAt;
  return { ...found, isOpen };
}

/** The lock skips accounts that are deleted right now. */
const lockRecipients = (tx: Transaction, eventId: string) =>
  tx
    .select({ id: user.id, email: user.email, locale: user.locale })
    .from(user)
    .where(recipients(eventId))
    .orderBy(user.id)
    .for("key share");

async function deliver(
  tx: Transaction,
  { event, organisation }: NonNullable<Awaited<ReturnType<typeof lockEvent>>>,
  people: Awaited<ReturnType<typeof lockRecipients>>,
  { id: messageId, text }: { id: string; text: string },
) {
  const news = { type: "event_message", eventId: event.id, organisationId: organisation.id, messageId } as const;
  // In parts: one statement holds at most 65535 parameters.
  for (let i = 0; i < people.length; i += 1000) {
    await tx.insert(notification).values(people.slice(i, i + 1000).map((to) => ({ ...news, userId: to.id })));
  }
  const names = { organisation: organisation.name, title: event.title };
  await queueMail(
    tx,
    people.map(({ email, locale }) => {
      const t = translator(locale, "mail");
      return {
        to: email,
        subject: t("messageSubject", names),
        text: t("messageBody", { ...names, text, url: siteUrl(locale, `/fuiven/${event.slug}`) }),
      };
    }),
    true,
  );
}

/**
 * Sends a message to everyone who is going, or holds it for a moderator when the word list says so.
 * The caller checks permission. The form chooses the id, so sending the same form twice is one message.
 */
export function sendMessage(message: { id: string; eventId: string; senderId: string; text: string }) {
  const { id, eventId, text } = message;
  return db.transaction(async (tx) => {
    const found = await lockEvent(tx, eventId);
    if (!found?.isOpen) return { error: "eventClosed" as const };
    const [earlier] = await tx.select().from(eventMessage).where(eq(eventMessage.id, id));
    if (earlier) return { state: earlier.state };

    const people = await lockRecipients(tx, eventId);
    if (people.length === 0) return { error: "noRecipients" as const };
    // In this transaction, so a message that fails is not counted.
    if (!(await withinLimit(`message-event:${eventId}`, 3, 86400, tx))) return { error: "tooManyMessages" as const };

    const state = findListed(text) ? "waiting" : "sent";
    await tx.insert(eventMessage).values({ ...message, state });
    if (state === "sent") await deliver(tx, found, people, message);
    // Without a mail the message still waits on the moderation page.
    else if (await withinLimit(`held-mail:all`, 20, 3600, tx)) {
      await mailModerators(tx, "held", { organisation: found.organisation.name, path: "/moderatie" });
    }
    return { state };
  });
}

/** Sends or refuses a message that waits for a moderator; returns the error, if any. The caller checks permission. */
export function decideMessage(id: string, moderatorId: string, state: "sent" | "refused") {
  return db.transaction(async (tx) => {
    const [message] = await tx.select().from(eventMessage).where(eq(eventMessage.id, id));
    const found = message && (await lockEvent(tx, message.eventId));
    // Again, now that nobody else can decide.
    const waiting = and(eq(eventMessage.id, id), eq(eventMessage.state, "waiting"));
    if (!found || !(await tx.$count(eventMessage, waiting))) return "messageDecided";
    if (state === "sent" && !found.isOpen) return "messageTooLate";

    // Accounts before the message: deleting the account of the sender changes the message too.
    const decision = state === "sent" ? "message_approved" : "message_refused";
    await recordDecision(tx, { moderatorId, decision, target: id });
    const people = await lockRecipients(tx, message.eventId);
    await tx.update(eventMessage).set({ state }).where(eq(eventMessage.id, id));
    if (state === "sent") await deliver(tx, found, people, message);
  });
}
