import { randomBytes, randomInt } from "node:crypto";
import { expect, type Browser, type Page } from "@playwright/test";

const PASSWORD = "test-12345";
export const unique = () => randomBytes(3).toString("hex");

/** Next.js keeps earlier pages hidden in the document. */
export const field = (page: Page, name: string) => page.locator(`[name="${name}"]`).filter({ visible: true });
export const button = (page: Page, name: string | RegExp) => page.getByRole("button", { name });

export async function fill(page: Page, values: Record<string, string>) {
  for (const [name, value] of Object.entries(values)) await field(page, name).fill(value);
}

const errors: string[] = [];
export const expectNoErrors = () => expect(errors).toEqual([]);

/** A visitor with their own browser and address, because the login limit counts per address. */
export async function newVisitor(browser: Browser, locale = "nl-BE") {
  const address = `10.${randomInt(256)}.${randomInt(256)}.${randomInt(256)}`;
  const context = await browser.newContext({ locale, extraHTTPHeaders: { "X-Forwarded-For": address } });
  const page = await context.newPage();
  page.on("pageerror", (error) => errors.push(`${page.url()} ${error.message}`));
  page.on("dialog", (dialog) => dialog.accept());
  return page;
}

/** The text of the latest mail to this address with this subject, from Mailpit. */
export async function mail(to: string, subject: string) {
  const mailpit = process.env.MAILPIT_URL ?? "http://localhost:8025";
  const query = encodeURIComponent(`to:"${to}" subject:"${subject}"`);
  let text = "";
  await expect(async () => {
    const { messages } = await (await fetch(`${mailpit}/api/v1/search?query=${query}`)).json();
    text = (await (await fetch(`${mailpit}/api/v1/message/${messages[0].ID}`)).json()).Text;
  }, `mail "${subject}"`).toPass({ timeout: 10_000 });
  return text;
}

export const linkIn = (text: string) => text.match(/http\S+/)![0];

export async function signUp(page: Page, firstName: string) {
  const id = unique();
  const person = { page, name: `${firstName} ${id}`, username: `${firstName.toLowerCase()}${id}` };
  const email = `${person.username}@example.com`;
  await page.goto("/registreren");
  await fill(page, { name: person.name, username: person.username, email, password: PASSWORD });
  await button(page, "Account maken").click();
  await expect(page.getByText("Bijna klaar!")).toBeVisible();
  return { ...person, email };
}

export async function signIn(page: Page, email: string, password = PASSWORD) {
  await page.goto("/aanmelden");
  await fill(page, { email, password });
  await button(page, "Aanmelden").click();
}

export async function newMember(browser: Browser, firstName: string) {
  const person = await signUp(await newVisitor(browser), firstName);
  await person.page.goto(linkIn(await mail(person.email, "Bevestig je e-mailadres")));
  await signIn(person.page, person.email);
  await expect(person.page.getByRole("link", { name: person.name })).toBeVisible();
  return person;
}
