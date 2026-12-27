---
title: Notifications and mail
description: Who is told what, and what happens when a mail fails.
sidebar:
  order: 6
---

A notification is a row in `notification`, written in the same transaction as the event it is about. The text is not stored: `/meldingen` makes it from the type and the current names, in the language of the reader. Opening that page marks everything as read.

| Happens | Notification | Mail |
| --- | --- | --- |
| Friend request | to the other person | |
| Request accepted | to whoever asked | |
| Invited to a party | to the friend | |
| Party cancelled | to everyone going or with a ticket | to everyone with a ticket |
| Organisation created | | to all moderators |
| Organisation approved | to its creator | to its creator |
| Organisation refused | | to its creator, with the reason |
| Invited as a member | | to the address, with the link |
| Tickets taken | | to the guest |
| New account, or signing in without a confirmed address | | the confirmation link |
| Password forgotten | | the reset link |

Withdrawing a friend request, ending a friendship or blocking someone also removes the notifications about it.

## Mail

`sendMail` in `src/lib/mail.ts` sends plain text over SMTP. There is no queue and no second attempt: a failure is logged and the action itself stands. Mails to an address that someone filled in go through `mailInBackground`, which sends a few of each kind per hour to one address. Cancelling a party sends one mail after the other, after the answer to the organiser, so a server that stops too soon loses the rest. That limit is marked with `shortcut:` in `src/lib/events.ts`.

Mails are in the language of the person who gets them, from `user.locale`.

## A new notification

1. Add the type to the enum in `src/db/schema.ts` and [generate the migration](../data-model/#changing-it).
2. Insert the row in the transaction of the action.
3. Add its text in both languages, and its link on the notifications page.
4. Think about blocking: must it disappear when these two people no longer want contact?
