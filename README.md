# Fuivenzoeker

Eén platform voor fuiven van jeugdverenigingen. Next.js, Postgres (Drizzle) and Better Auth.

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
- Formatting: `npx prettier --write .`
- After changing `src/db/schema.ts`: `npm run db:generate`, and commit the new file in `drizzle/`
- Pull requests must pass CI (`.github/workflows/ci.yml`): formatting, lint, types, tests, migrations, and a start of the production image
- Merge with "Merge when ready": the merge queue tests the pull request on top of the latest `main` and squashes it, so branches need no manual update

## Languages

Dutch has the plain addresses (`/fuiven/x`), English the same ones under `/en`. `src/proxy.ts` picks the language.

- Texts live in `src/messages/nl.ts` and `en.ts`; a missing or extra key fails the type check
- Link with `Link` from `src/components/link.tsx`, redirect with `localeRedirect`, and use `localePath` for any other address
- Mails use the language of the recipient (`user.locale`)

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
  with the client address and accepts request bodies up to 10 MB. The header must hold exactly one address,
  without a port: with a list of addresses, or without the header, all visitors share one login rate limit
- Health checks: `GET /api/health` for readiness (503 while the database is unreachable) and
  `GET /api/health/live` for liveness (leaves the database out, so an outage there restarts nothing).
  The app only answers once the migrations are done, so give it a startup probe or a generous first delay

### Messages to visitors

The app itself looks every minute for changed parties to announce and reminders to send (between 10:00 and 21:00 the
day before), so it needs no cron job. After downtime it catches up. Instances claim this work in Postgres, so nothing
goes out twice. Stopping does not wait for these mails: those not sent yet are lost, the notifications in the app are not.

### Several instances

Any number of instances can run side by side; the rate limits are counted in Postgres. They need:

- The same image, database and `BETTER_AUTH_SECRET`
- The same `/data/uploads` volume (on Kubernetes: access mode `ReadWriteMany`)
- Up to 10 database connections each: keep instances x 10 below Postgres' `max_connections`,
  and count the extra instances during a rolling update
- Time to stop: after SIGTERM the app refuses new connections, finishes open requests and then sends the mails
  that are still waiting. They go out one by one, so allow at least 120 seconds
  (`terminationGracePeriodSeconds`; the default of 30 can cut off a large cancellation), and stop sending traffic
  to an instance before it gets the signal (a `preStop` sleep of a few seconds)

An instance that cannot reach the database while starting exits with code 1, so it needs a restart policy.

The image runs as uid 1000 and works with a read-only root filesystem: it only writes to `/data/uploads`.

### Before going live

- Back up the Postgres database and the `/data/uploads` volume together, and test a restore
- Serve HTTPS only, set `BETTER_AUTH_URL` to the public `https://` address and send HSTS from the proxy
- Check that the proxy overwrites `X-Forwarded-For` instead of appending to what the visitor sent
- Fill in the marked placeholders in `src/app/[locale]/privacy/privacy-nl.tsx` and `privacy-en.tsx`
- Appoint the first moderator. A new organisation cannot publish parties before a moderator approves it.
  Moderators get a mail for each new organisation and find those and the open reports under "Moderatie" in the menu:

```sql
update "user" set is_moderator = true where username = 'their-username';
```
