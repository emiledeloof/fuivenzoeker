import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "e2e",
  fullyParallel: true,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  use: {
    baseURL: process.env.BETTER_AUTH_URL,
    channel: "chrome",
    locale: "nl-BE",
    viewport: { width: 390, height: 844 },
    actionTimeout: 10_000,
    trace: "retain-on-failure",
  },
});
