# Fuivenzoeker

Eén platform voor fuiven van jeugdverenigingen. Next.js, Postgres (Drizzle) and Better Auth.

The documentation for users, operators and developers is a site in [`docs/`](docs/README.md):
`cd docs && npm install && npm run dev`, then open http://localhost:3114.

## Development

Needs Node 26 and Docker.

```sh
npm install
cp .env.example .env.local   # then fill in BETTER_AUTH_SECRET: openssl rand -base64 32
docker compose -f compose.dev.yaml up -d --wait
npm run dev
```

- Site: http://localhost:3000, outgoing mail: http://localhost:8025
- Checks: `npm test`, `npm run lint`, `npm run typecheck`, `npx knip` (unused code), and `npm run test:all` with the tests that need Postgres
- Formatting: `npx prettier --write .`
- [Rules and pitfalls](docs/src/content/docs/en/develop/rules.mdx) and [how a change gets merged](docs/src/content/docs/en/develop/contributing.md)

## Production

`docker build -t fuivenzoeker .` makes an image that serves plain HTTP on port 3000 and migrates the database when it starts.
It needs Postgres, SMTP, a volume and a proxy with HTTPS: start with [the configuration](docs/src/content/docs/en/run/index.mdx).
