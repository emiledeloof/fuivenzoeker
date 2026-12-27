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
| `Sending mail failed` | It is not sent again. Someone without a confirmation mail gets a new one by signing in. |
| `Too many … mails to one address` | More than 5 of one kind in an hour. Usually nothing to do. |
| `Deleting upload failed` | Check who owns the uploads directory. |
