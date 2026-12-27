---
title: Tickets without overselling
description: How taking, giving back and scanning stay correct when many people click at once.
sidebar:
  order: 5
---

All of this is in `src/lib/tickets.ts`, with the pure rules in `src/lib/ticket-rules.ts`. [Try the simulation](../../organisatoren/oefenen/) to see what it does from the outside.

## Taking a ticket

The number of free places is never stored. It is the capacity minus the tickets that were not given back, counted each time.

Counting and then inserting goes wrong when two people do it at once: both count one free place, both take it. So `claimTickets` first locks the row of the ticket type:

| Moment | Ann | Bob |
| --- | --- | --- |
| 1 | locks the ticket type | |
| 2 | counts: 1 place left | wants the lock, waits |
| 3 | inserts her ticket, commits | |
| 4 | | gets the lock, counts: 0 places left |
| 5 | | hears that it is sold out |

Changing or deleting the type takes the same lock. Lowering the capacity can therefore never slip in between.

The party itself is locked too, with a shared lock: claims do not wait for each other there, but cancelling does wait for running claims. So either the claim is in time and its owner hears about the cancellation, or the claim sees that the party is cancelled.

## Giving back

One update that only matches a ticket that is yours, not given back, not scanned, and for a party that has not ended. The row stays, with `cancelled_at` filled in. That is why a type that was ever used cannot be deleted.

## Scanning

The QR code holds a random code, not the id of the ticket. `checkIn` is again one conditional update: set `scanned_at` where it is still empty. When two phones scan the same ticket, the database gives the row to one of them, and the other hears that it was already scanned.

Only after that does it look up why an update matched nothing, to show the right message. For a ticket of another party it does not say whose it is.

The scanner needs a connection for every scan. There is no offline mode, because two phones without a connection could both let the same ticket in.
