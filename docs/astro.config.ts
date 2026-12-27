import starlight from "@astrojs/starlight";
import { defineConfig } from "astro/config";

const guide = (nl: string, en: string, directory: string) => ({
  label: nl,
  translations: { en },
  items: [{ autogenerate: { directory } }],
});

export default defineConfig({
  // For hosting under a path, such as DOCS_BASE=/docs
  base: process.env.DOCS_BASE,
  site: process.env.DOCS_SITE,
  trailingSlash: "always",
  integrations: [
    starlight({
      title: "Fuivenzoeker",
      favicon: "/favicon.svg",
      defaultLocale: "root",
      locales: { root: { label: "Nederlands", lang: "nl-BE" }, en: { label: "English", lang: "en-GB" } },
      customCss: ["@fontsource-variable/bricolage-grotesque", "./src/styles/theme.css"],
      components: {
        LanguageSelect: "./src/components/LanguageSelect.astro",
        Sidebar: "./src/components/Sidebar.astro",
      },
      routeMiddleware: "./src/sections.ts",
      // The last two exist in English only; sections.ts shows one section at a time.
      sidebar: [
        guide("Bezoekers", "Visitors", "bezoekers"),
        guide("Organisatoren", "Organisers", "organisatoren"),
        guide("Moderatoren", "Moderators", "moderatoren"),
        guide("Running the platform", "Running the platform", "run"),
        guide("Developing", "Developing", "develop"),
      ],
    }),
  ],
});
