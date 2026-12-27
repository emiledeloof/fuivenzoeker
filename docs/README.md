# Documentation of Fuivenzoeker

A static site made with [Starlight](https://starlight.astro.build), for users (Dutch and English), operators and developers (English).

```sh
npm install
npm run dev        # http://localhost:3114
npm test           # compares the documentation with the app
npm run build      # writes dist/ and follows every internal link
npm run preview    # serves dist/, with search
```

`dist/` can be hosted anywhere. Under a path, build with `DOCS_BASE=/path`; `DOCS_SITE=https://…` adds a site map.

- Pictures: `src/assets/`, taken by `scripts/screenshots.ts`. Point `.env.local` of the app at a new, empty database, run
  `npm run dev` in the app and then `node --env-file=../.env.local scripts/screenshots.ts` here.
- Pages: `src/content/docs/`, English under `en/`. The user guide has the same pages in both languages.
- In the user guide, bold text is text on the screen of the app. `npm test` looks for it in `../src`.
- Interactive parts: `src/components/`, with their rules in `src/lib/`. Without JavaScript the page around them still says the same.
- The tables, limits, roles and settings come from the app or are compared with it: see `src/lib/app.ts` and `checks/drift.ts`.
