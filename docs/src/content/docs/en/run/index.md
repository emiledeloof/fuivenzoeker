---
title: Running the platform
description: What Fuivenzoeker needs, and the order in which to set it up.
sidebar:
  label: What you need
  order: 1
---

Fuivenzoeker is one container image that serves the whole site. You bring the rest:

| You need | Why |
| --- | --- |
| A Postgres database | Everything except images. The project develops and tests with Postgres 18. |
| A persistent directory | Photos, logos and posters. It must be writable by user id 1000. |
| An SMTP server | Nobody can sign in without the confirmation mail. |
| A reverse proxy with HTTPS | The app itself speaks plain HTTP on port 3000. Phones only give the ticket scanner their camera over HTTPS. |

There is no separate cache, queue or scheduled job. Everything is free of charge for visitors, so there is no payment provider either.

## In this order

1. [Make the configuration](configuration/), a file with six settings.
2. Fill in the privacy page, [see below](#before-you-build).
3. Build the image and start it, with [plain containers](containers/) or on [Kubernetes](kubernetes/).
4. Create your own account on the site and [make yourself a moderator](moderators/).
5. Set up [backups](backups/) and try a restore.
6. Go through the [checklist](go-live/).

## Before you build

The privacy page has marked placeholders for your name, your contact address and how long you keep backups. They are part of the source, so fill them in before building the image, in both languages:

- `src/app/[locale]/privacy/privacy-nl.tsx`
- `src/app/[locale]/privacy/privacy-en.tsx`

## What the proxy must do

- Terminate HTTPS and send every request on to port 3000.
- Pass the original `Host` header.
- **Overwrite** `X-Forwarded-For` with the address of the visitor. It must hold exactly one address, without a port. The limits on signing in count per address: with a list of addresses, or without the header, all visitors share one limit.
- Accept request bodies up to 10 MB, for posters straight from a phone.
- Send `Strict-Transport-Security`, once HTTPS works.

The pages on [containers](containers/) and [Kubernetes](kubernetes/) show an example.
