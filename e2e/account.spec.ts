import { expect, test } from "@playwright/test";
import { expectNoErrors, linkIn, mail, newVisitor, signIn, signUp } from "./people";

test("signing up, signing in and what strangers see", async ({ browser }) => {
  const lotte = await signUp(await newVisitor(browser), "Lotte");
  const { page } = lotte;

  await test.step("only a confirmed address and the right password get in", async () => {
    await signIn(page, lotte.email);
    await expect(page.getByText("Bevestig eerst je e-mailadres.")).toBeVisible();
    const link = linkIn(await mail(lotte.email, "Bevestig je e-mailadres"));
    await signIn(page, lotte.email, "verkeerd-wachtwoord", link);
    await expect(page.getByText("Zo bevestig je je e-mailadres.")).toBeVisible();
    await expect(page.getByText("E-mailadres of wachtwoord klopt niet.")).toBeVisible();
    await signIn(page, lotte.email, undefined, link);
    await expect(page.getByRole("link", { name: lotte.name })).toBeVisible();
  });

  await test.step("a private profile gives others only the username", async () => {
    await page.goto(`/u/${lotte.username}`);
    await expect(page.getByRole("heading", { name: lotte.name })).toBeVisible();

    const visitor = await newVisitor(browser);
    await visitor.goto(`/u/${lotte.username}`);
    await expect(visitor.getByText("Dit profiel is privé.")).toBeVisible();
    await expect(visitor.getByRole("heading", { name: `@${lotte.username}` })).toBeVisible();
    // The whole document, because a prop of a client component would not be on the screen.
    expect(await visitor.content()).not.toContain(lotte.name);
  });

  await test.step("a signed-out visitor has to sign in first", async () => {
    const visitor = await newVisitor(browser);
    for (const path of ["/tickets", "/vrienden", "/meldingen", "/instellingen", "/organisaties"]) {
      await visitor.goto(path);
      await expect(visitor, path).toHaveURL("/aanmelden");
    }
  });

  await test.step("the icon is not taken for a page", async () => {
    for (const path of ["/icon.svg", "/favicon.ico"]) {
      const response = await page.request.get(path);
      expect(response.headers()["content-type"], path).toBe("image/svg+xml");
    }
  });
  expectNoErrors();
});
