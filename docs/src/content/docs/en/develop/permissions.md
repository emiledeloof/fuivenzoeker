---
title: Permissions
description: Roles in an organisation, moderators, approval and private profiles.
sidebar:
  order: 4
---

## Roles in an organisation

`member` holds one role per person per organisation: admin, editor or scanner. It applies to all parties of that organisation. The [role explorer](../../organisatoren/rollen/#what-may-i-do) shows what each may do.

| Question | Answered by |
| --- | --- |
| What is this person's role here? | `getRole` in `src/lib/organisations.ts` |
| May this role manage parties and tickets? | `canEdit` in `src/lib/roles.ts` |
| Is this only for admins? | a comparison with `"admin"` |
| May this person open this page or action? | `requireMember`, `requireEditor`, `requireAdmin` and `requireEvent`, in the `access.ts` of the management pages |

The order of the roles in the database enum runs from most to least access. Accepting an invitation relies on it: an invitation can raise a role, never lower it.

An organisation always keeps an admin. Changes of roles lock the organisation row, so two admins cannot remove each other at the same moment.

## Approval

An organisation without `approved_at` exists only for its members and for moderators. Publishing is refused on the server. Because only a published party has tickets to take, everything after that follows by itself.

## Moderators

`is_moderator` on the user, set by hand in the database. It gives access to `/moderatie` and nothing else: a moderator has no role in organisations.

## What others see of a person

Many users are minors, so a profile is private until its owner changes that. Every page that shows another person goes through `visibleProfile` in `src/lib/profile.ts`: it leaves out the name and photo unless the profile is public, is your own or belongs to a friend. There is one exception: whoever scans or manages a party sees the names of the guests with a ticket.

`getRelation` in `src/lib/friends.ts` tells how two people relate. When the other person blocked you, their profile gives the same 404 as a name that does not exist.
