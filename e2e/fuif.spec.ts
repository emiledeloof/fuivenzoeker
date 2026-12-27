import { expect, test } from "@playwright/test";
import { Client } from "pg";
import sharp from "sharp";
import { button, expectNoErrors, field, fill, linkIn, mail, newMember, newVisitor, unique } from "./people";

test("a party, from a new organisation to the cancellation", async ({ browser }) => {
  const [anna, bram, cleo] = await Promise.all(["Anna", "Bram", "Cleo"].map((name) => newMember(browser, name)));
  const [organisation, title] = [`Chiro ${unique()}`, `Winterfuif ${unique()}`];

  await test.step("a moderator approves the new organisation", async () => {
    // Moderators are appointed in the database.
    const client = new Client(process.env.DATABASE_URL);
    await client.connect();
    await client.query(`update "user" set is_moderator = true where username = $1`, [bram.username]);
    await client.end();

    await anna.page.goto("/organisaties/nieuw");
    await fill(anna.page, { name: organisation, proof: "Vraag het aan de parochie" });
    await button(anna.page, "Organisatie maken").click();
    await expect(anna.page.getByText("Wacht op goedkeuring")).toBeVisible();

    await bram.page.goto(linkIn(await mail(bram.email, `Nieuwe organisatie: ${organisation}`)));
    await button(bram.page, `${organisation} goedkeuren`).click();
    await expect(bram.page.getByRole("heading", { name: organisation })).toBeHidden();
  });

  const manage = await test.step("the organisation publishes a party with a poster and tickets", async () => {
    await anna.page.goto(linkIn(await mail(anna.email, `Goedgekeurd: ${organisation}`)));
    await anna.page.getByRole("link", { name: "Nieuwe fuif" }).click();
    const day = new Date(Date.now() + 30 * 24 * 3_600_000).toISOString().slice(0, 10);
    await fill(anna.page, {
      title,
      startsAt: `${day}T20:00`,
      endsAt: `${day}T23:30`,
      venue: "Parochiezaal",
      address: "Kerkstraat 1",
      city: "Gent",
    });
    await field(anna.page, "province").selectOption("oost-vlaanderen");
    const image = sharp({ create: { width: 600, height: 800, channels: 3, background: "#ffd21f" } });
    const poster = { name: "affiche.png", mimeType: "image/png", buffer: await image.png().toBuffer() };
    await field(anna.page, "poster").setInputFiles(poster);
    await button(anna.page, "Opslaan en publiceren").click();
    await expect(anna.page.getByText("Gepubliceerd")).toBeVisible();
    const url = anna.page.url();

    await anna.page.getByRole("link", { name: "Tickets", exact: true }).click();
    await fill(anna.page, { name: "Standaard", capacity: "2" });
    await button(anna.page, "Toevoegen").click();
    await expect(anna.page.getByText("0 van 2 genomen")).toBeVisible();
    return url;
  });

  await test.step("a guest finds the party and takes a ticket", async () => {
    await cleo.page.goto("/");
    await field(cleo.page, "q").fill(title);
    await field(cleo.page, "q").press("Enter");
    await cleo.page.getByRole("link", { name: title }).click();
    const poster = cleo.page.getByRole("img", { name: `Affiche van ${title}` });
    await expect.poll(() => poster.evaluate((image: HTMLImageElement) => image.naturalWidth)).toBeGreaterThan(0);
    await button(cleo.page, "Neem tickets").click();
    await cleo.page.getByRole("link", { name: /^Ticket 1/ }).click();
    await expect(cleo.page.getByRole("img", { name: "QR-code van je ticket" })).toBeVisible();
    expect(await mail(cleo.email, `Je tickets voor ${title}`)).toContain(`Dag ${cleo.name}`);
  });
  const ticket = cleo.page.url();

  await test.step("the party is there in English too", async () => {
    const visitor = await newVisitor(browser, "en-GB");
    await visitor.goto(`/?q=${encodeURIComponent(title)}`);
    await expect(visitor).toHaveURL(/\/en\?q=/);
    await expect(visitor.locator("html")).toHaveAttribute("lang", "en-GB");
    await visitor.getByRole("link", { name: title }).click();
    await expect(visitor.getByText("1 left")).toBeVisible();
    await expect(visitor.getByText("Sign in to get tickets")).toBeVisible();
  });

  await test.step("the guest is checked in by name, once", async () => {
    // Not opened as a page: React reports an error in the browser when a 404 comes after the start of the page.
    const refused = await cleo.page.request.get(`${manage}/scan`);
    expect(await refused.text()).not.toContain(title);

    await anna.page.goto(`${manage}/scan`);
    await anna.page.getByRole("searchbox", { name: "Naam van de gast" }).fill(cleo.name);
    await button(anna.page, "Zoeken").click();
    await button(anna.page, `${cleo.name} inchecken`).click();
    await expect(anna.page.getByText("GELDIG")).toBeVisible();
    await expect(anna.page.getByText("1 / 1 gescand")).toBeVisible();
    await expect(button(anna.page, `${cleo.name} inchecken`)).toBeHidden();

    await button(anna.page, `Check-in van ${cleo.name} ongedaan maken`).click();
    await expect(anna.page.getByText("0 / 1 gescand")).toBeVisible();
    await button(anna.page, `${cleo.name} inchecken`).click();
    await expect(anna.page.getByText("1 / 1 gescand")).toBeVisible();
    await button(anna.page, "zonder ticket erbij").click();
    await expect(anna.page.getByText("Samen binnen: 2")).toBeVisible();

    await anna.page.context().setOffline(true);
    await button(anna.page, "zonder ticket erbij").click();
    await expect(anna.page.getByText("Geen verbinding · Nog te versturen: 1")).toBeVisible();
    await anna.page.context().setOffline(false);
    await expect(anna.page.getByText("Verbonden", { exact: true })).toBeVisible({ timeout: 10_000 });
    await expect(anna.page.getByText("Samen binnen: 3")).toBeVisible();

    await cleo.page.goto(ticket);
    await expect(cleo.page.getByText("Gescand op")).toBeVisible();
    await expect(button(cleo.page, "Ticket teruggeven")).toBeHidden();
  });

  await test.step("the guest hears that the party is cancelled", async () => {
    await anna.page.goto(manage);
    await button(anna.page, "Fuif annuleren").click();
    await expect(anna.page.getByText("Deze fuif is geannuleerd.")).toBeVisible();

    await cleo.page.goto(linkIn(await mail(cleo.email, `Geannuleerd: ${title}`)));
    await expect(cleo.page.getByText("Deze fuif is geannuleerd.")).toBeVisible();
    await expect(button(cleo.page, "Neem tickets")).toBeHidden();
    await cleo.page.goto("/meldingen");
    await expect(cleo.page.getByText(`${title} is geannuleerd.`)).toBeVisible();
  });
  expectNoErrors();
});
