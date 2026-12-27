import assert from "node:assert/strict";
import { mock, test } from "node:test";
import { eq } from "drizzle-orm";
import nodemailer from "nodemailer";
import { db } from "@/db";
import { mailOutbox } from "@/db/schema";
import { queueMail, sendNextMail } from "@/lib/mail";
import { times } from "./fixtures.ts";

let works = true;
const sent: string[] = [];
const sendMail = async ({ subject }: { subject: string }) => {
  if (!works) throw new Error("mail server is down");
  sent.push(subject);
};
mock.method(nodemailer, "createTransport", () => ({ sendMail }) as never);
mock.method(console, "error", () => {});

const find = async (subject: string) =>
  (await db.select().from(mailOutbox).where(eq(mailOutbox.subject, subject))).at(0);
/** So long ago that it goes before the mails of other tests. */
const makeDue = (subject: string) =>
  db
    .update(mailOutbox)
    .set({ sendAt: new Date(0) })
    .where(eq(mailOutbox.subject, subject));
const queue = async (subjects: string[], canWait = false) => {
  await db.transaction((tx) =>
    queueMail(
      tx,
      subjects.map((subject) => ({ to: "x@example.com", subject, text: "x" })),
      canWait,
    ),
  );
  for (const subject of subjects) await makeDue(subject);
};

test("several copies of the app send each mail once", async () => {
  const subjects = Array.from({ length: 20 }, (_, i) => `once-${i}`);
  await queue(subjects);
  await times(20, sendNextMail);
  assert.deepEqual(sent.filter((subject) => subject.startsWith("once-")).sort(), subjects.sort());
  assert.equal(await find("once-0"), undefined);
});

test("mail that can wait lets other mail go first, also when it was there earlier", async () => {
  await queue(["message"], true);
  await queue(["cancelled"]);
  await db
    .update(mailOutbox)
    .set({ sendAt: new Date(-1000) })
    .where(eq(mailOutbox.subject, "message"));
  await sendNextMail();
  assert.ok(sent.includes("cancelled"));
  assert.ok(await find("message"));
});

test("a mail that fails waits longer each time and is given up in the end", async () => {
  await queue(["fails"]);
  works = false;
  const waits: number[] = [];
  for (let attempt = 1; attempt < 9; attempt++) {
    assert.equal(await sendNextMail(), true);
    waits.push(Math.round(((await find("fails"))!.sendAt.getTime() - Date.now()) / 60_000));
    await makeDue("fails");
  }
  assert.deepEqual(waits, [2, 4, 8, 16, 32, 64, 128, 256]);
  await sendNextMail();
  assert.equal(await find("fails"), undefined);

  await queue(["later"]);
  await sendNextMail();
  works = true;
  await makeDue("later");
  await sendNextMail();
  assert.ok(sent.includes("later"));
  assert.equal(await find("later"), undefined);
});

test("a change that is undone sends nothing", async () => {
  await assert.rejects(
    db.transaction(async (tx) => {
      await queueMail(tx, [{ to: "x@example.com", subject: "undone", text: "x" }]);
      throw new Error("undone");
    }),
  );
  assert.equal(await find("undone"), undefined);
});
