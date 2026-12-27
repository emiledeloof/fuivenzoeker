---
title: When something is wrong
description: Health checks and messages in the log.
sidebar:
  order: 6
---

`/api/health` answers 503 without the database, `/api/health/live` leaves the database out. Neither checks mail or images.

| In the log | What to do |
| --- | --- |
| `Missing environment variables` | The app exits with code 1. Add the settings that the line names. |
| `Migrating the database failed` | The app exits and starts again. If it keeps coming back, the lines below it say why. |
| `Idle database connection dropped` | Harmless once. Often: look at the database or the network. |
| `Sending mail failed, trying again later` | Look at the mail server. The mail waits in `mail_outbox`. |
| `Sending mail failed, given up` | It failed for 17 hours and is gone. The notification in the app is still there. |
| `Sending mail failed` | A mail with a link: confirmation, new password or invitation. It is not sent again, people can ask for a new one. |
| `Job … failed, trying again later` | Usually the database. The line says which job. |
| `Too many … mails to one address` | More than 5 of one kind in an hour. Usually nothing to do. |
| `Deleting upload failed` | Check who owns the uploads directory. |

## Lift a block

A moderator can block an account, but not undo it:

```sh
docker compose exec postgres psql -U fuivenzoeker -c "update \"user\" set banned_at = null where username = 'their-username'"
```
