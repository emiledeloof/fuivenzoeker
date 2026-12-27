---
title: Structure of the code
description: Where things are, and the patterns that come back everywhere.
sidebar:
  order: 2
---

One Next.js app, with Postgres through Drizzle and accounts through Better Auth. There is no separate API: pages read the database on the server, and forms call server actions.

| Folder | What |
| --- | --- |
| `src/app/[locale]/` | The pages, with Dutch addresses. Actions sit next to the page that uses them, in `actions.ts`. |
| `src/app/api/` | The endpoints of Better Auth and the health checks. |
| `src/components/` | What more than one page uses. |
| `src/lib/` | The rules: tickets, friends, events, permissions, dates, uploads, limits. |
| `src/db/schema.ts` | The tables. `drizzle/` holds the migrations made from it. |
| `src/messages/` | All texts, in Dutch and English. |
| `docs/` | This documentation, a separate project with its own packages. |

## Patterns

**A server action is a public endpoint.** Anyone can call it with anything. So each one checks the session with `requireUser`, then the role, then every value, ids included. The page around it may hide a button, but that is only for convenience.

**Pages show, `src/lib/` decides.** What touches several tables goes in a transaction there. Pure logic sits in its own file with a test next to it, such as `src/lib/ticket-rules.ts`.

**A missing page and a forbidden page look the same.** Both give a 404, so nobody learns that a draft or a moderation page exists.

**Every dynamic route has its own `loading.tsx`.** The project uses `cacheComponents`: a page that reads the session, the address or the database needs a loading state to show first.

**Time is Belgian time.** The server runs in UTC. All formatting and reading of dates goes through `src/lib/dates.ts`.

**Mails go after the answer.** They are sent in `after()`, so a slow mail server does not hold up the visitor. Only the invitation of a member waits for the mail, to be able to say that it failed.

**Known shortcuts are marked.** A comment that starts with `shortcut:` names a limit that was chosen on purpose, and when to do something about it. Search for it before you call something a bug.
