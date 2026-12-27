---
title: Updates
description: Moving to a new version, and what to do when it goes wrong.
sidebar:
  order: 7
---

1. [Make a backup](../backups/).
2. Get the new code and build it with a new tag: `docker build -t fuivenzoeker:2 .`
3. Put the new tag in your Compose file or Deployment and apply it, for example with `docker compose up -d`.
4. Look at `/api/health` and at the log.

If you changed the privacy page in your clone, keep that change when you pull.

## The database updates itself

The app applies the migrations of its version when it starts, before it answers anyone. When several instances start together, one does the work and the others wait.

## Going back

There are no migrations backwards. An older image may work with newer tables, but nobody promises that. The sure way back is the old image together with the backup from step 1, which loses what happened since.

That is why it pays to update on a quiet moment, and not on a Saturday night.

## Keeping the rest up to date

A rebuild with `docker build --pull --no-cache` also picks up the newest base image. Update Postgres, the proxy and the server itself as well. A new major version of Postgres needs its own upgrade steps: read its release notes first.
