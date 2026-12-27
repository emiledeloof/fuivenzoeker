# Fuivenzoeker

Eén platform voor fuiven van jeugdverenigingen. Next.js, Postgres (Drizzle) and Better Auth.

The manual for users, operators and developers is an interactive site in [`docs/`](docs/README.md):
`cd docs && npm install && npm run dev`, then open http://localhost:3114.

## Development

Needs Node 26 and Docker.

```sh
npm install
cp .env.example .env.local   # then fill in BETTER_AUTH_SECRET
docker compose -f compose.dev.yaml up -d
npm run dev
```

- Site: http://localhost:3000
- Outgoing mail lands in Mailpit: http://localhost:8025
- Checks: `npm test`, `npm run lint`, `npm run typecheck`
- After changing `src/db/schema.ts`: `npm run db:generate`, and commit the new file in `drizzle/`
- Pull requests must pass CI (`.github/workflows/ci.yml`): lint, types, tests, migrations, and a start of the production image
- Merge with "Merge when ready": the merge queue tests the pull request on top of the latest `main` and squashes it, so branches need no manual update

## Production image

```sh
docker build -t fuivenzoeker .
```

The image serves plain HTTP on port 3000 and applies database migrations on startup.
What the infrastructure has to provide:

- The environment variables in `.env.example`
- A Postgres database and an SMTP server
- A persistent volume on `/data/uploads`, writable by uid 1000
- A reverse proxy that terminates HTTPS, passes the `Host` header, **overwrites** `X-Forwarded-For`
  with the client address (login rate limiting relies on it) and accepts request bodies up to 10 MB
- Optional health check: `GET /api/health`

### Before going live

- Back up the Postgres database and the `/data/uploads` volume together, and test a restore
- Serve HTTPS only, set `BETTER_AUTH_URL` to the public `https://` address and send HSTS from the proxy
- Check that the proxy overwrites `X-Forwarded-For` instead of appending to what the visitor sent
- Run exactly one instance: the rate limits are counted in memory and restart with the container
- Fill in the marked placeholders in `src/app/privacy/page.tsx`
- Appoint the first moderator, who then finds the open reports on `/moderatie`:

```sql
update "user" set is_moderator = true where username = 'their-username';
```
