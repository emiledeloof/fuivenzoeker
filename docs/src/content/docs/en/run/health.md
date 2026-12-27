---
title: Health, logs and stopping
description: How to see that the platform works, and what the messages in the log mean.
sidebar:
  order: 5
---

## Health checks

| Address | Answers 200 when | Use it for |
| --- | --- | --- |
| `/api/health` | the app and the database work; otherwise 503, or no answer in time | readiness, monitoring from outside |
| `/api/health/live` | the app itself runs | liveness, restarting |

Neither of them checks the mail server or the uploads. Create an account now and then to see that mails arrive.

## Messages in the log

The app writes to standard output, so `docker compose logs app` or `kubectl logs` shows everything.

| Message | What to do |
| --- | --- |
| `Missing environment variables: …` | Add them and start the container again. Until then it keeps running, but it refuses every connection. |
| `Migrating the database failed` | The database was unreachable, or refused a migration. The app exits with code 1 and has to be started again: that is what the restart policy is for. If it keeps coming back, the lines below it say why. |
| `Idle database connection dropped: …` | Harmless once: the app opens a new connection. Often: look at the database or the network. |
| `Sending mail failed` | The mail is not sent again. Look at the mail server. People get a new confirmation mail by signing in. |
| `Too many … mails to one address, not sent` | Someone asked for the same mail more than 5 times in an hour. Nothing to do, unless it keeps coming back. |
| `Deleting upload failed` | A row is gone but its image is still there. Check the permissions of the uploads directory. |

## Stopping

On `SIGTERM` the app takes no new connections, finishes the open requests and sends the mails that are still waiting. That can take minutes after a large party is cancelled, so allow at least 120 seconds. [Calculate it for your situation](../kubernetes/#how-many-and-how-long).

## An outage of the database

The site shows errors and `/api/health` answers 503. Once the database is back, running instances recover without a restart.
