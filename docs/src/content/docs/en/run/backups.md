---
title: Backups and restore
description: Backing up the database and the images together, and putting them back.
sidebar:
  order: 6
---

Two things need a backup, and they belong together: the database and the uploads directory. The database holds the names of the image files.

The commands are for the [Compose example](../containers/). Elsewhere the idea is the same: `pg_dump` for the database, a copy of the volume for the images.

## Make a backup

The database first, then the images. An image too many does no harm, a missing one does.

```sh
docker compose exec -T postgres pg_dump -U fuivenzoeker -Fc fuivenzoeker > fuivenzoeker.dump
docker compose exec -T app tar -C /data/uploads -cf - . > uploads.tar
```

- Do this every day, automatically, and copy the result to another place.
- Keep `fuivenzoeker.env` somewhere safe too. It is in neither of the two files.
- The backup holds personal data, also of minors. Encrypt it and limit who can reach it.
- Delete old backups after the period you promised on the privacy page.

## Restore

This replaces everything in the database and the uploads. Try it on another machine first.

```sh
docker compose up -d --wait postgres
docker compose stop app
docker compose exec -T postgres dropdb -U fuivenzoeker --if-exists --force fuivenzoeker
docker compose exec -T postgres createdb -U fuivenzoeker fuivenzoeker
docker compose exec -T postgres pg_restore -U fuivenzoeker -d fuivenzoeker --exit-on-error < fuivenzoeker.dump
docker compose run --rm -T --no-deps app sh -c 'rm -rf /data/uploads/* && tar -C /data/uploads -xf -' < uploads.tar
docker compose up -d
```

Use the image that was running when the backup was made, or a newer one. A newer one updates the tables when it starts.

:::caution[Deleted accounts come back]
Whoever deleted their account after the backup is in the database again after a restore. Keep a note of the user ids that were deleted if you can, and delete them again.
:::

## Test it

A backup you never restored is a hope. Restore one before you go live, and look at a party with a poster: then you have seen both halves.
