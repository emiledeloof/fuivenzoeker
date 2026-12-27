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

2. Run `npx prettier --write .`, `npm run lint`, `npm run typecheck` and `npm test`.
3. Click through your change at 390 pixels wide, also as someone who may not do it.
4. Open a pull request. The repository is public: no personal data.
5. After the review, choose "Merge when ready". The queue tests your change on the newest `main` and squashes it.

A migration in two branches conflicts. Take the `drizzle/` folder of `main` and run `npm run db:generate` again.

## This documentation

```sh
cd docs
npm install
npm run dev   # http://localhost:3114
npm test      # compares it with the app
```

Bold in the user guide means: this text is on the screen. The test looks for it in the code.
