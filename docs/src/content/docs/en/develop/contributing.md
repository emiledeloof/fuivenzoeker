---
title: From change to merge
description: Worktrees, CI, the merge queue and this documentation.
sidebar:
  order: 4
---

1. Make a worktree, so changes do not get in each other's way:

   ```sh
   git fetch
   git worktree add ../fuivenzoeker-worktrees/my-change -b feat/my-change origin/main
   ```

2. Run `npx prettier --write .`, `npm run lint`, `npm run typecheck`, `npx knip` (unused code) and `npm run test:all`.
3. Click through your change at 390 pixels wide, also as someone who may not do it.
4. Open a pull request. The repository is public: no personal data.
5. After the review, choose "Merge when ready". The queue tests your change on the newest `main` and squashes it.

A migration in two branches conflicts. Take the `drizzle/` folder of `main` and run `npm run db:generate` again.

## The tests

| Where                    | What                                                                                                    | Run with              |
| ------------------------ | ------------------------------------------------------------------------------------------------------- | --------------------- |
| Next to the code in `src/` | Rules without a database                                                                              | `npm test`            |
| `tests/`                 | Tickets, permissions, privacy and deleting, on a real Postgres                                          | `npm run test:all`    |
| `e2e/`                   | Signing up, and a party from start to cancellation, in Chrome on the production image                   | `npx playwright test` |

`npm run test:all` runs the first two. It uses the Postgres of `compose.dev.yaml` and makes a database of its own, which it removes afterwards.

The browser tests need Google Chrome, and an app that sends its mail to Mailpit. They leave their data behind and make
one of their users a moderator, so give them a database of their own:

```sh
docker compose -f compose.dev.yaml exec postgres createdb -U fuivenzoeker browser
export DATABASE_URL=postgres://fuivenzoeker:fuivenzoeker@localhost:5432/browser BETTER_AUTH_URL=http://localhost:3100
npm run build
PORT=3100 npm start &
npx playwright test
```

A failed test leaves a recording in `test-results/`; in CI it is an artifact of the run. Open it with
`npx playwright show-trace`.

## This documentation

```sh
cd docs
npm install
npm run dev   # http://localhost:3114
npm test      # compares it with the app
```

Bold in the user guide means: this text is on the screen. The test looks for it in the code.
