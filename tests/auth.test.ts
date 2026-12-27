import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { mock, test } from "node:test";
import { eq } from "drizzle-orm";
import nodemailer from "nodemailer";
import { db } from "@/db";
import { report, user } from "@/db/schema";
import { wordList } from "@/lib/word-list";
import { newUser, times } from "./fixtures.ts";
import { runBackground, setHeaders } from "./next-stubs.ts";

process.env.BETTER_AUTH_URL = "http://localhost:3000";
process.env.BETTER_AUTH_SECRET = randomBytes(32).toString("hex");
// With its extension, because the tests of server actions get a stub for "@/lib/auth".
const { auth, getSession } = await import("../src/lib/auth.ts");

const sent: { to: string; text: string }[] = [];
const sendMail = async (mail: (typeof sent)[number]) => void sent.push(mail);
mock.method(nodemailer, "createTransport", () => ({ sendMail }) as never);

async function post(path: string, body: object) {
  const response = await auth.handler(
    new Request(`http://localhost:3000/api/auth${path}`, {
      method: "POST",
      headers: { "content-type": "application/json", origin: "http://localhost:3000" },
      body: JSON.stringify(body),
    }),
  );
  await runBackground();
  const { code } = (await response.json()) as { code?: string };
  return { status: response.status, code, cookie: response.headers.get("set-cookie")?.split(";")[0] ?? "" };
}

const newName = () => `u${randomBytes(6).toString("hex")}`;

async function signUp(email: string, password: string, username = newName()) {
  const result = await post("/sign-up/email", { name: "Test", username, email, password });
  const token = sent.findLast(({ to }) => to === email)?.text.match(/bevestig=([\w.-]+)/)?.[1];
  return { ...result, token };
}
const signIn = (email: string, password: string, token?: string) => post("/sign-in/email", { email, password, token });
const find = (email: string) => db.query.user.findFirst({ where: eq(user.email, email) });

test("an address is confirmed only by the link and the password of the same sign-up", async () => {
  const email = `${newName()}@example.com`;
  const first = await signUp(email, "eerste-wachtwoord");
  const second = await signUp(email, "tweede-wachtwoord");
  assert.ok(first.token && second.token);

  assert.equal((await signIn(email, "eerste-wachtwoord", second.token)).status, 401);
  assert.equal((await signIn(email, "tweede-wachtwoord", first.token)).code, "EMAIL_NOT_VERIFIED");
  assert.equal((await signIn(email, "tweede-wachtwoord")).code, "EMAIL_NOT_VERIFIED");
  const link = `http://localhost:3000/api/auth/verify-email?token=${second.token}`;
  assert.equal((await auth.handler(new Request(link))).status, 404);
  assert.equal((await find(email))?.emailVerified, false);

  assert.equal((await signIn(email, "tweede-wachtwoord", second.token)).status, 200);
  assert.equal((await find(email))?.emailVerified, true);
  assert.equal((await signIn(email, "tweede-wachtwoord")).status, 200);
});

test("a username on the word list is flagged once the address is confirmed", async () => {
  const email = `${newName()}@example.com`;
  const { token } = await signUp(email, "wachtwoord", `${wordList[0]}_${newName()}`);
  const { id } = (await find(email))!;
  assert.equal(await db.$count(report, eq(report.userId, id)), 0);
  assert.equal((await signIn(email, "wachtwoord", token)).status, 200);
  assert.equal((await signIn(email, "wachtwoord", token)).status, 200);
  assert.equal(await db.$count(report, eq(report.userId, id)), 1);
});

test("a sign-up that is refused leaves the earlier one alone", async () => {
  const email = `${newName()}@example.com`;
  const { token } = await signUp(email, "wachtwoord");
  const { username: taken } = await newUser();
  for (const [username, password] of [
    ["a b c", "wachtwoord"],
    ["ab", "wachtwoord"],
    [taken, "wachtwoord"],
    [newName(), "kort"],
    [newName(), "x".repeat(129)],
  ]) {
    assert.notEqual((await signUp(email, password, username)).status, 200, `${username} ${password}`);
  }
  assert.equal((await signIn(email, "wachtwoord", token)).status, 200);
});

test("attempts to sign in are counted per address", async () => {
  const email = `${newName()}@example.com`;
  const statuses = (await times(22, () => signIn(email, "verkeerd"))).map(({ status }) => status);
  assert.equal(statuses.filter((status) => status === 429).length, 2);
  assert.equal((await signIn(`${newName()}@example.com`, "verkeerd")).status, 401);
});

test("a blocked account cannot sign in, and a session it still has does not count", async () => {
  const email = `${newName()}@example.com`;
  const { token } = await signUp(email, "wachtwoord");
  const { cookie } = await signIn(email, "wachtwoord", token);
  setHeaders(new Headers({ cookie }));
  assert.equal((await getSession())?.user.email, email);

  await db.update(user).set({ bannedAt: new Date() }).where(eq(user.email, email));
  assert.equal(await getSession(), null);
  assert.equal((await signIn(email, "wachtwoord")).code, "ACCOUNT_BLOCKED");
  assert.equal((await signIn(email, "verkeerd")).code, "INVALID_EMAIL_OR_PASSWORD");

  await signUp(email, "ander-wachtwoord");
  assert.ok((await find(email))?.bannedAt);
});
