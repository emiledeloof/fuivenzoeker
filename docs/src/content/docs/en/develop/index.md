---
title: Local setup
description: A running site on your computer.
sidebar:
  order: 1
---

You need Node 26 and Docker.

```sh
git clone https://github.com/fuivenzoeker/fuivenzoeker.git
cd fuivenzoeker
npm install
cp .env.example .env.local   # fill in BETTER_AUTH_SECRET: openssl rand -base64 32
docker compose -f compose.dev.yaml up -d --wait
npm run dev
```

The site is on http://localhost:3000. All mail lands on http://localhost:8025.

To publish a party you have to approve your own organisation. Make yourself a moderator, then open `/moderatie`:

```sh
docker compose -f compose.dev.yaml exec postgres psql -U fuivenzoeker -c "update \"user\" set is_moderator = true where username = 'yourname'"
```

:::caution
This Next.js differs from what you know. Read the guides in `node_modules/next/dist/docs/` before using an API.
:::

## Where things are

| Folder | What |
| --- | --- |
| `src/app/[locale]/` | Pages, with their server actions next to them |
| `src/lib/` | The rules; pure logic has a test next to it |
| `src/db/schema.ts` | The tables; `drizzle/` holds the migrations |
| `src/messages/` | All texts, in Dutch and English |
| `docs/` | This site, with its own packages |
