import { asc, eq, lte, sql } from "drizzle-orm";
import { after } from "next/server";
import nodemailer from "nodemailer";
import { db } from "@/db";
import { mailOutbox } from "@/db/schema";
import { localePath, type Locale } from "@/i18n/locales";
import type { Transaction } from "./friends";
import { withinLimit } from "./rate-limit";

type Mail = { to: string; subject: string; text: string };

/** The full address of a page, for in a mail. */
export const siteUrl = (locale: Locale, path: string) => process.env.BETTER_AUTH_URL + localePath(locale, path);

const connect = () =>
  nodemailer.createTransport({
    url: process.env.SMTP_URL, // can also hold limits, such as ?maxConnections=2
    pool: true, // connecting and signing in again for each mail takes longer than sending it
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 30_000,
  });
let transport: ReturnType<typeof connect> | undefined;

async function sendMail(mail: Mail) {
  transport ??= connect();
  // Below the two minutes after which sendNextMail tries again, also when it waits for a connection.
  await transport.sendMail({ from: process.env.MAIL_FROM, ...mail, signal: AbortSignal.timeout(100_000) });
}

/**
 * Mails that must arrive. Call it in the transaction they are about, so there is never one without the other.
 * `canWait` lets all other mail go first: for many mails at once that are not urgent.
 */
export async function queueMail(tx: Transaction, mails: Mail[], canWait = false) {
  const rows = mails.map((mail) => ({ ...mail, canWait }));
  // In parts: one statement holds at most 65535 parameters.
  for (let i = 0; i < rows.length; i += 1000) await tx.insert(mailOutbox).values(rows.slice(i, i + 1000));
}

const MAX_ATTEMPTS = 9; // spread over 17 hours

/** Sends the next mail, the urgent ones first; false when there is none. Any number of these can run at once. */
export async function sendNextMail() {
  const next = db
    .select({ id: mailOutbox.id })
    .from(mailOutbox)
    .where(lte(mailOutbox.sendAt, sql`now()`))
    .orderBy(asc(mailOutbox.canWait), asc(mailOutbox.sendAt))
    .limit(1)
    .for("update", { skipLocked: true });
  // Claiming it plans the next attempt: after 2 minutes, then 4, 8... So a server that stops halfway loses nothing.
  const [mail] = await db
    .update(mailOutbox)
    .set({
      attempts: sql`${mailOutbox.attempts} + 1`,
      sendAt: sql`now() + make_interval(mins => (2 ^ (${mailOutbox.attempts} + 1))::int)`,
    })
    .where(eq(mailOutbox.id, sql`${next}`))
    .returning();
  if (!mail) return false;
  const { id, to, subject, text, attempts } = mail;
  try {
    await sendMail({ to, subject, text });
  } catch (error) {
    const last = attempts >= MAX_ATTEMPTS;
    console.error(last ? "Sending mail failed, given up" : "Sending mail failed, trying again later", error);
    if (!last) return true;
  }
  await db.delete(mailOutbox).where(eq(mailOutbox.id, id));
  return true;
}

/**
 * For mails to an address that someone filled in: a few per kind each hour, whoever asks for them. Sent once: they can ask again.
 * Counted, written and sent after the response, which would otherwise tell whether the address has an account or was mailed before.
 */
export function mailInBackground(kind: string, to: string, write: () => Promise<{ subject: string; text: string }>) {
  after(async () => {
    try {
      if (!(await withinLimit(`mail:${kind}:${to}`, 5, 3600))) {
        return console.warn(`Too many ${kind} mails to one address, not sent`);
      }
      await sendMail({ to, ...(await write()) });
    } catch (error) {
      console.error("Sending mail failed", error);
    }
  });
}
