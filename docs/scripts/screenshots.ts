// Takes the pictures in src/assets, with invented people and parties.
// Needs Chrome, the packages of the app and the app itself, running on an empty database of its own (see README.md).
import { randomUUID } from "node:crypto";
import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import pg from "pg";
import { chromium, type Page } from "playwright-core";
import sharp from "sharp";

const APP = process.env.BETTER_AUTH_URL!;
const UPLOADS = path.resolve("..", process.env.UPLOAD_DIR!);
const PASSWORD = "only-for-screenshots";
const people = { noor: "Noor Voorbeeld", milan: "Milan Voorbeeld", lotte: "Lotte Voorbeeld", seppe: "Seppe Voorbeeld" };
const usernames = Object.keys(people);

const db = new pg.Client(process.env.DATABASE_URL);
await db.connect();
const sql = async (text: string, values: unknown[] = []) => (await db.query(text, values)).rows;

const others = await sql(`select 1 from "user" where username <> all($1)`, [usernames]);
if (others.length) throw new Error("This database has other accounts. Use an empty one: the script deletes what is in it.");
for (const table of ["ticket", "event", "organisation", "user"]) await sql(`delete from "${table}"`);

const ids: Record<string, string> = {};
for (const [username, name] of Object.entries(people)) {
  const response = await fetch(`${APP}/api/auth/sign-up/email`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Origin: APP },
    body: JSON.stringify({ name, username, email: `${username}@example.org`, password: PASSWORD }),
  });
  if (!response.ok) throw new Error(`Signing up failed: ${await response.text()}`);
  const [row] = await sql(`update "user" set email_verified = true, is_moderator = $2 where username = $1 returning id`, [
    username,
    username === "noor",
  ]);
  ids[username] = row.id;
}

const addOrganisation = async (slug: string, name: string, proof: string, approved: boolean) => {
  const [{ id }] = await sql(
    `insert into organisation (slug, name, proof, created_by_id, approved_at) values ($1, $2, $3, $4, $5) returning id`,
    [slug, name, proof, ids.lotte, approved ? new Date() : null],
  );
  await sql("insert into member (organisation_id, user_id, role) values ($1, $2, 'admin')", [id, ids.noor]);
  return id as string;
};
const club = await addOrganisation("jeugdclub-de-dansbeer", "Jeugdclub De Dansbeer", "", true);
await addOrganisation("scouts-het-voorbeeld", "Scouts Het Voorbeeld", "www.scouts-voorbeeld.example", false);

mkdirSync(UPLOADS, { recursive: true });
const posters: string[] = [];
const addEvent = async (title: string, city: string, province: string, days: number, back: string, front: string, status = "published") => {
  const poster = `${randomUUID()}.webp`;
  posters.push(poster);
  const words = title.toUpperCase().split(" ");
  const lines = words.map((word, i) => `<text x="60" y="${620 + i * 190}">${word}</text>`).join("");
  await sharp(
    Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="900" height="1200"><rect width="900" height="1200" fill="${back}"/>
      <circle cx="640" cy="270" r="200" fill="${front}"/><circle cx="560" cy="330" r="200" fill="${back}" opacity=".75"/>
      <g font-family="sans-serif" font-weight="900" font-size="${Math.min(170, 1080 / Math.max(...words.map((w) => w.length)))}" fill="${front}">${lines}</g></svg>`),
  )
    .webp()
    .toFile(path.join(UPLOADS, poster));
  const start = new Date();
  start.setUTCDate(start.getUTCDate() + days);
  start.setUTCHours(19, 0, 0, 0);
  const [{ id }] = await sql(
    `insert into event (slug, organisation_id, status, title, poster, starts_at, ends_at, description, venue, address, city, province)
     values ($1, $2, $9, $3, $4, $5, $6, 'Vier dj''s, twee zalen en een grote dansvloer.', 'Zaal De Vloer', 'Voorbeeldstraat 1', $7, $8) returning id`,
    [title.toLowerCase().replaceAll(" ", "-"), club, title, poster, start, new Date(+start + 6 * 3600_000), city, province, status],
  );
  return id as string;
};
const party = await addEvent("Neon Nacht", "Leuven", "vlaams-brabant", 20, "#17140f", "#ffd21f");
await addEvent("Winter Bal", "Gent", "oost-vlaanderen", 27, "#1d4ed8", "#fffdf5");
await addEvent("Foute Fuif", "Hasselt", "limburg", 34, "#c81e4a", "#ffd21f");
const draft = await addEvent("Lente Beat", "Leuven", "vlaams-brabant", 90, "#166534", "#ffd21f", "draft");

const [{ id: type }] = await sql(
  "insert into ticket_type (event_id, name, capacity, max_per_user) values ($1, 'Inkom', 150, 2) returning id",
  [party],
);
const tickets: Record<string, string> = {};
for (const username of ["noor", "milan", "lotte", "seppe"]) {
  const [{ id }] = await sql("insert into ticket (ticket_type_id, event_id, user_id) values ($1, $2, $3) returning id", [
    type,
    party,
    ids[username],
  ]);
  tickets[username] = id;
}

const video = path.join(mkdtempSync(path.join(tmpdir(), "docs-")), "camera.mjpeg");
for (const [lang, locale, prefix] of [["nl", "nl-BE", ""], ["en", "en-GB", "/en"]]) {
  // The camera opens the file only once a page asks for it, so the QR code can be added later.
  const browser = await chromium.launch({
    channel: "chrome",
    args: ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream", `--use-file-for-fake-video-capture=${video}`],
  });
  await sql("update ticket set scanned_at = null, scanned_by_id = null");
  const context = await browser.newContext({ locale, viewport: { width: 390, height: 700 }, deviceScaleFactor: 2, colorScheme: "light" });
  const signedIn = await context.request.post(`${APP}/api/auth/sign-in/email`, {
    headers: { Origin: APP },
    data: { email: "noor@example.org", password: PASSWORD },
  });
  if (!signedIn.ok()) throw new Error("Signing in failed");
  const page = await context.newPage();
  const manage = "/organisaties/jeugdclub-de-dansbeer/beheer/fuiven";

  const shoot = async (name: string, address: string, prepare?: (page: Page) => Promise<unknown>) => {
    await page.goto(APP + prefix + address, { waitUntil: "networkidle" });
    // The badge of the development server
    await page.addStyleTag({ content: "nextjs-portal { display: none }" });
    await prepare?.(page);
    mkdirSync(`src/assets/${lang}`, { recursive: true });
    await sharp(await page.screenshot()).webp({ quality: 85 }).toFile(`src/assets/${lang}/${name}.webp`);
  };
  const scrollTo = (selector: string) => (page: Page) =>
    page.locator(selector).first().evaluate((element) => window.scrollTo(0, element.getBoundingClientRect().top + scrollY - 16));

  await shoot("find", "/", scrollTo("main"));
  await shoot("ticket", `/tickets/${tickets.noor}`, async (page) => {
    await scrollTo("main")(page);
    const code = await page.locator("main svg").first().screenshot();
    await sharp({ create: { width: 640, height: 640, channels: 3, background: "#3b342c" } })
      .composite([{ input: await sharp(code).resize(400).toBuffer() }])
      .jpeg()
      .toFile(video);
  });
  await page.setViewportSize({ width: 390, height: 610 });
  await shoot("publish", `${manage}/${draft}`, (page) =>
    page.locator("main button").last().evaluate((element) => element.scrollIntoView({ block: "end" })),
  );
  await page.setViewportSize({ width: 390, height: 700 });
  await shoot("ticket-types", `${manage}/${party}/tickets`, scrollTo("main"));
  await shoot("scan", `${manage}/${party}/scan`, async (page) => {
    await page.getByRole("alert").getByText(people.noor).waitFor();
    await scrollTo("main [role=alert]")(page);
  });
  await shoot("moderate", "/moderatie", scrollTo("main"));
  await browser.close();
}
rmSync(path.dirname(video), { recursive: true });
for (const poster of posters) rmSync(path.join(UPLOADS, poster));
await db.end();
