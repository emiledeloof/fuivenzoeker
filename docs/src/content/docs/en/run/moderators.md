---
title: Moderators
description: Appointing the first moderator and the ones after.
sidebar:
  order: 8
---

Without a moderator nobody can publish: every new organisation waits until a moderator approves it. There is no screen to appoint one, you do it in the database.

1. Let the person create an account on the site and confirm the email address.
2. Run this with their username, in lower case:

```sql
update "user" set is_moderator = true where username = 'their-username';
```

With the Compose example:

```sh
docker compose exec postgres psql -U fuivenzoeker -c "update \"user\" set is_moderator = true where username = 'their-username'"
```

The answer must be `UPDATE 1`. With `UPDATE 0`, the username is wrong. The person sees "Moderation" at the top after the next page load.

From then on this person gets a mail for every new organisation. Appoint at least two, so that groups do not have to wait during a holiday. [What moderators do](../../moderatoren/modereren/) is in the user guide.

To take it away again, run the same line with `false`. Do that before deleting a moderator's account through a report, because the site refuses to delete moderators.

To see who is a moderator:

```sql
select username, email from "user" where is_moderator;
```
