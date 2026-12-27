/** What each table is for, by area. The checks compare the names with the database. */
export const areas: { name: string; tables: Record<string, string> }[] = [
  {
    name: "Accounts",
    tables: {
      user: "Someone with an account, blocked when banned_at is set. The username is public; name and photo only when the profile is public or the viewer is a friend.",
      session: "One row per browser that is signed in. Better Auth reads and writes it.",
      account: "How someone signs in. For now always a password, stored as a hash.",
      verification: "Short-lived tokens, such as the one in a password reset link.",
    },
  },
  {
    name: "Organisations",
    tables: {
      organisation: "A youth group. It can publish once approved_at is set by a moderator.",
      member: "Who belongs to an organisation, with exactly one role.",
      member_invitation: "An open invitation to become a member. Its id is the secret in the mailed link, and it goes when it is accepted.",
      follower: "Who hears about the new parties of an organisation. Only the number is ever shown.",
    },
  },
  {
    name: "Parties and tickets",
    tables: {
      event: "A party. It goes from draft to published, and possibly to cancelled, never back. walk_ins counts who came in without a ticket.",
      ticket_type: "A kind of ticket for one party, with its capacity and the maximum per person.",
      ticket: "One place for one person. Giving it back sets cancelled_at, checking in sets scanned_at and scan_id and undoing that empties them; the row stays. Without a user: scanned, and the account was deleted.",
      door_action: "The id of every scan and walk-in that a phone at the door sent, so that sending it again does nothing.",
      waiting_list: "Someone waits for a place in a sold-out ticket type. The row goes when they get a ticket.",
      event_like: "Someone likes a party.",
      attendance: "Someone pressed that they are going. Separate from having a ticket.",
    },
  },
  {
    name: "Friends and messages",
    tables: {
      friendship: "A friend request, or a friendship once accepted_at is set. One row per pair, whoever asked first.",
      block: "Someone blocked someone. Blocking removes the friendship and their invitations to each other.",
      event_invite: "Someone invited a friend to a party.",
      event_message: "What an organisation told everyone who was going to a party. Its state says whether it was sent, waits for a moderator or was refused. The sender is only shown to moderators.",
      notification: "A message in the app. Its type says which of actor, event and organisation it is about.",
      mail_outbox: "Mails that still have to go out. The row goes when the mail has been sent.",
    },
  },
  {
    name: "Safety",
    tables: {
      report: "A report about exactly one user, party or organisation, by someone or automatic: a text with a word of the word list.",
      moderator_decision: "Which moderator decided what. It stays when its target is deleted.",
      action_limit: "Counters of withinLimit, the limits on actions of the app itself.",
      rate_limit: "Counters of Better Auth for its own endpoints, such as signing in.",
    },
  },
];

/** What each counted action is; the numbers come from the code. */
export const limitNames: Record<string, string> = {
  "cancel-event": "Cancelling parties",
  "change-event": "Changing the time, place or minimum age of one published party, whoever does it",
  claim: "Taking tickets (attempts, not tickets)",
  "create-event": "Creating parties",
  "create-organisation": "Creating organisations",
  "delete-account": "Attempts to delete the account, because it asks for the password",
  "find-user": "Looking up a username",
  friend: "Friend requests",
  "held-mail": "Mails to moderators about messages that wait for a check, all together. Above it the message still waits",
  image: "Uploading images",
  invite: "Inviting friends to a party (one submit, whatever the number of friends)",
  "invite-member": "Inviting members to an organisation",
  mail: "Mails to one address, for each kind: confirmation, new password and invitation",
  "message-event": "Messages to everyone who is going to one party, whoever sends them",
  "pass-on": "Passing tickets on to friends (attempts)",
  "publish-event": "Publishing drafts",
  "rename-organisation": "Changing the name of an approved organisation, per organisation",
  report: "Reports",
  "report-mail": "Mails to moderators about new reports, all together. Above it the report is still stored",
  "sign-in": "Signing in with one email address, from wherever",
  "waiting-list": "Joining a waiting list",
};
