---
title: From change to merge
description: Branches, worktrees, CI and the merge queue, and how to change this documentation.
sidebar:
  order: 9
---

`main` is protected. Every change goes through a pull request, small enough to read in one sitting.

## A worktree per change

A worktree is a second folder of the same clone, on its own branch. You can review one change while working on another, without stashing.

```sh
git fetch
git worktree add ../fuivenzoeker-worktrees/my-change -b feat/my-change origin/main
cd ../fuivenzoeker-worktrees/my-change
npm install
cp ../../fuivenzoeker/.env.local .
npm run dev -- -p 3100
```

Give it its own database when your change has a migration: create one in the Postgres container and change the name in `DATABASE_URL`. Change the port in `BETTER_AUTH_URL` too. When you are done: `git worktree remove ../fuivenzoeker-worktrees/my-change`.

## Before you push

- `npm run lint`, `npm run typecheck` and `npm test` are clean.
- You clicked through your change at 390 pixels wide, also as someone who may not do it.
- New texts exist in Dutch and English.
- The documentation still says what the app does.

The repository is public. Keep names, addresses, passwords and logs with personal data out of code, commits and pull requests.

## CI

`.github/workflows/ci.yml` runs on every pull request:

| Job | What |
| --- | --- |
| checks | lint, types, tests, and whether the migrations match the schema |
| image | builds the production image, starts it on an empty database and opens a page |
| docs | builds this site, follows its internal links and compares it with the code |

## The merge queue

After a review, choose "Merge when ready". The queue tests your change on top of the newest `main`, together with what is ahead of it, and then squashes it into one commit. You do not have to update your branch yourself, unless there is a conflict.

Two migrations from two branches do conflict. Take the `drizzle/` folder of `main`, run `npm run db:generate` again and commit the result.

## This documentation

It lives in `docs/`, with its own packages.

```sh
cd docs
npm install
npm run dev
```

Then open http://localhost:3114.

- The user guide exists in Dutch and English, page for page. The technical parts are in English only.
- In the user guide, bold means: this text is on the screen. The check looks for it in the source, so do not use bold for emphasis there.
- `npm test` compares tables, roles, settings, limits and button texts with the app. `npm run build` also follows every internal link.
