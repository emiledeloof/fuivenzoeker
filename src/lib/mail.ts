import { after } from "next/server";
import nodemailer from "nodemailer";
import { withinLimit } from "./rate-limit";

export async function sendMail(to: string, subject: string, text: string) {
  await nodemailer
    .createTransport(process.env.SMTP_URL)
    .sendMail({ from: process.env.MAIL_FROM, to, subject, text });
}

/**
 * For mails to an address that someone filled in: a few per kind each hour, whoever asks for them.
 * Counted, written and sent after the response, which would otherwise tell whether the address has an account or was mailed before.
 */
export function mailInBackground(kind: string, to: string, write: () => Promise<{ subject: string; text: string }>) {
  after(async () => {
    try {
      if (!(await withinLimit(`mail:${kind}:${to}`, 5, 3600))) {
        return console.warn(`Too many ${kind} mails to one address, not sent`);
      }
      const { subject, text } = await write();
      await sendMail(to, subject, text);
    } catch (error) {
      console.error("Sending mail failed", error);
    }
  });
}
