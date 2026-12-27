---
title: Backups and updates
description: Backing up, restoring and moving to a new version.
sidebar:
  order: 4
---

The commands are for the [Compose example](../containers/).

## Back up

Database first: an image too many does no harm, a missing one does.

```sh
docker compose exec -T postgres pg_dump -U fuivenzoeker -Fc fuivenzoeker > fuivenzoeker.dump
docker compose exec -T app tar -C /data/uploads -cf - . > uploads.tar
```

Copy both files and `fuivenzoeker.env` to another place, every day, encrypted. Delete old ones after the period that your privacy page promises.

## Restore

This replaces everything. Use the image from the time of the backup, or a newer one.

```sh
docker compose up -d --wait postgres
docker compose stop app
docker compose exec -T postgres dropdb -U fuivenzoeker --if-exists --force fuivenzoeker
docker compose exec -T postgres createdb -U fuivenzoeker fuivenzoeker
docker compose exec -T postgres pg_restore -U fuivenzoeker -d fuivenzoeker --exit-on-error < fuivenzoeker.dump
docker compose run --rm -T --no-deps app sh -c 'rm -rf /data/uploads/* && tar -C /data/uploads -xf -' < uploads.tar
docker compose up -d
```

Accounts that were deleted after the backup are back too. Delete them again.

## Update

1. Make a backup.
2. Pull the new code and build it with a new tag.
3. Put that tag in `compose.yaml` and run `docker compose up -d`.

The app migrates the database when it starts. There is no way back except the old image with the backup.
