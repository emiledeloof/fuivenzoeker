import nodemailer from "nodemailer";

export async function sendMail(to: string, subject: string, text: string) {
  await nodemailer
    .createTransport(process.env.SMTP_URL)
    .sendMail({ from: process.env.MAIL_FROM, to, subject, text });
}
