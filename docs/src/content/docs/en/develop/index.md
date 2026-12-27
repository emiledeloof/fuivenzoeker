---
title: Local setup
description: From a clone to a running site with an account, an approved organisation and mail.
sidebar:
  order: 1
---

You need Node 26 or newer and Docker.

```sh
git clone https://github.com/fuivenzoeker/fuivenzoeker.git
cd fuivenzoeker
npm install
cp .env.example .env.local
docker compose -f compose.dev.yaml up -d
```

Fill in `BETTER_AUTH_SECRET` in `.env.local`, with the output of `openssl rand -base64 32`. Then:

```sh
npm run dev
```

| Address | What |
| --- | --- |
| http://localhost:3000 | The site. The tables are created when it starts. |
| http://localhost:8025 | Mailpit. Every mail the app sends lands here, nothing goes out. |

## Your first party

1. Create an account and open the confirmation link in Mailpit.
2. Make yourself a moderator:

   ```sh
   docker compose -f compose.dev.yaml exec postgres psql -U fuivenzoeker -c "update \"user\" set is_moderator = true where username = 'yourname'"
   ```

3. Create an organisation and approve it on `/moderatie`.
4. Create a party, publish it and add tickets.

The camera of the scanner works on `localhost`, but not from a phone on your network, because browsers want HTTPS for that. Looking up a guest by name always works.

## Checks

| Command | What |
| --- | --- |
| `npm run lint` | ESLint |
| `npm run typecheck` | Route types of Next.js, then TypeScript |
| `npm test` | Unit tests of the pure logic, without a database |

CI runs the same three. [More about contributing](contributing/).

## This is a new Next.js

The version in this project differs from older ones, and from what many examples online show. Read the guides that come with it in `node_modules/next/dist/docs/` before using an API.

## Starting over

`docker compose -f compose.dev.yaml down -v` deletes the local database. Uploaded images are in `uploads/`.
