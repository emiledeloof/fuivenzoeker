import { sql } from "drizzle-orm";
import {
  bigint,
  boolean,
  check,
  date,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { defaultLocale, locales } from "../i18n/locales.ts";
import type { EventChange, StoredDetails } from "../lib/event-changes.ts";

const createdAt = timestamp({ withTimezone: true }).notNull().defaultNow();
const updatedAt = timestamp({ withTimezone: true })
  .notNull()
  .defaultNow()
  .$onUpdate(() => new Date());

// These five tables are read and written by Better Auth: keep the property names.
export const user = pgTable("user", {
  id: text().primaryKey(),
  name: text().notNull(),
  email: text().notNull().unique(),
  emailVerified: boolean().notNull().default(false),
  image: text(), // file name in UPLOAD_DIR
  username: text().notNull().unique(),
  displayUsername: text(),
  isPublic: boolean().notNull().default(false),
  isModerator: boolean().notNull().default(false), // set by hand in the database
  locale: text({ enum: locales }).notNull().default(defaultLocale), // of the mails we send
  bannedAt: timestamp({ withTimezone: true }), // blocked by a moderator: cannot sign in and is not shown
  createdAt,
  updatedAt,
});

export const session = pgTable(
  "session",
  {
    id: text().primaryKey(),
    userId: text()
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    token: text().notNull().unique(),
    expiresAt: timestamp({ withTimezone: true }).notNull(),
    ipAddress: text(),
    userAgent: text(),
    createdAt,
    updatedAt,
  },
  (t) => [index().on(t.userId)],
);

export const account = pgTable(
  "account",
  {
    id: text().primaryKey(),
    userId: text()
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    accountId: text().notNull(),
    providerId: text().notNull(),
    accessToken: text(),
    refreshToken: text(),
    idToken: text(),
    accessTokenExpiresAt: timestamp({ withTimezone: true }),
    refreshTokenExpiresAt: timestamp({ withTimezone: true }),
    scope: text(),
    password: text(),
    createdAt,
    updatedAt,
  },
  (t) => [index().on(t.userId)],
);

export const verification = pgTable(
  "verification",
  {
    id: text().primaryKey(),
    identifier: text().notNull(),
    value: text().notNull(),
    expiresAt: timestamp({ withTimezone: true }).notNull(),
    createdAt,
    updatedAt,
  },
  (t) => [index().on(t.identifier)],
);

export const rateLimit = pgTable("rate_limit", {
  id: text().primaryKey(),
  key: text().notNull().unique(),
  count: integer().notNull(),
  lastRequest: bigint({ mode: "number" }).notNull(),
});

// Counted by withinLimit. Not in rate_limit: Better Auth deletes rows there after a minute.
export const actionLimit = pgTable(
  "action_limit",
  {
    key: text().primaryKey(),
    count: integer().notNull(),
    resetsAt: timestamp({ withTimezone: true }).notNull(),
  },
  (t) => [index().on(t.resetsAt)],
);

const id = uuid().primaryKey().defaultRandom();

// Filled in the transaction that a mail is about and emptied by sendNextMail.
export const mailOutbox = pgTable(
  "mail_outbox",
  {
    id,
    to: text().notNull(),
    subject: text().notNull(),
    text: text().notNull(),
    canWait: boolean().notNull().default(false), // goes after all mail that cannot
    attempts: integer().notNull().default(0),
    sendAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    createdAt,
  },
  (t) => [index().on(t.canWait, t.sendAt)],
);
const cascade = { onDelete: "cascade" } as const;

export const organisation = pgTable("organisation", {
  id,
  slug: text().notNull().unique(),
  name: text().notNull(),
  description: text().notNull().default(""),
  logo: text(), // file name in UPLOAD_DIR
  proof: text().notNull().default(""), // how a moderator can check who they are, only for moderators and admins, emptied on approval
  createdById: text().references(() => user.id, { onDelete: "set null" }),
  approvedAt: timestamp({ withTimezone: true }), // null: waiting for a moderator
  createdAt,
  updatedAt,
});

// From most to least access: accepting an invitation compares them in this order.
export const memberRole = pgEnum("member_role", ["admin", "editor", "scanner"]);

export const member = pgTable(
  "member",
  {
    organisationId: uuid()
      .notNull()
      .references(() => organisation.id, cascade),
    userId: text()
      .notNull()
      .references(() => user.id, cascade),
    role: memberRole().notNull(),
    createdAt,
  },
  (t) => [primaryKey({ columns: [t.organisationId, t.userId] }), index().on(t.userId)],
);

// The id is the secret in the invitation link that is mailed to `email`.
export const memberInvitation = pgTable(
  "member_invitation",
  {
    id,
    organisationId: uuid()
      .notNull()
      .references(() => organisation.id, cascade),
    email: text().notNull(), // lower case
    invitedById: text().references(() => user.id, cascade), // null: sent before this was recorded
    role: memberRole().notNull(),
    expiresAt: timestamp({ withTimezone: true }).notNull(),
    createdAt,
  },
  (t) => [uniqueIndex().on(t.organisationId, t.email)],
);

// Who follows is shown to nobody, only how many.
export const follower = pgTable(
  "follower",
  {
    organisationId: uuid()
      .notNull()
      .references(() => organisation.id, cascade),
    userId: text()
      .notNull()
      .references(() => user.id, cascade),
    createdAt,
  },
  (t) => [primaryKey({ columns: [t.organisationId, t.userId] }), index().on(t.userId)],
);

export const eventStatus = pgEnum("event_status", ["draft", "published", "cancelled"]);

export const province = pgEnum("province", [
  "antwerpen",
  "brussel",
  "henegouwen",
  "limburg",
  "luik",
  "luxemburg",
  "namen",
  "oost-vlaanderen",
  "vlaams-brabant",
  "waals-brabant",
  "west-vlaanderen",
]);

export const doorPayment = pgEnum("door_payment", ["cash", "card", "both"]);

export const event = pgTable(
  "event",
  {
    id,
    slug: text().notNull().unique(),
    organisationId: uuid()
      .notNull()
      .references(() => organisation.id, cascade),
    status: eventStatus().notNull().default("draft"),
    title: text().notNull(),
    description: text().notNull().default(""),
    poster: text(), // file name in UPLOAD_DIR
    startsAt: timestamp({ withTimezone: true }).notNull(),
    endsAt: timestamp({ withTimezone: true }).notNull(),
    venue: text().notNull(),
    address: text().notNull(),
    city: text().notNull(),
    province: province().notNull(),
    minimumAge: integer(),
    doorPrice: integer(), // euro cents, paid at the door and never online, 0: free entry, null: not known
    doorPayment: doorPayment(),
    cloakroom: text().notNull().default(""),
    transport: text().notNull().default(""), // getting there and home
    knownDetails: jsonb().$type<StoredDetails>(), // what visitors were last told, only while a change waits
    announceAt: timestamp({ withTimezone: true }), // when they hear about that change
    remindedFor: date(), // the Belgian day of the party that visitors were reminded of
    walkIns: integer().notNull().default(0), // people who came in without a ticket, counted at the door
    createdAt,
    updatedAt,
  },
  (t) => [
    index().on(t.organisationId),
    index().on(t.status, t.startsAt),
    check("event_ends_after_start", sql`${t.endsAt} > ${t.startsAt}`),
    check("event_walk_ins_not_negative", sql`${t.walkIns} >= 0`),
  ],
);

const eventId = uuid()
  .notNull()
  .references(() => event.id, cascade);

export const eventLike = pgTable(
  "event_like",
  {
    eventId,
    userId: text()
      .notNull()
      .references(() => user.id, cascade),
    createdAt,
  },
  (t) => [primaryKey({ columns: [t.eventId, t.userId] }), index().on(t.userId)],
);

export const attendance = pgTable(
  "attendance",
  {
    eventId,
    userId: text()
      .notNull()
      .references(() => user.id, cascade),
    createdAt,
  },
  (t) => [primaryKey({ columns: [t.eventId, t.userId] }), index().on(t.userId)],
);

export const eventInvite = pgTable(
  "event_invite",
  {
    eventId,
    senderId: text()
      .notNull()
      .references(() => user.id, cascade),
    recipientId: text()
      .notNull()
      .references(() => user.id, cascade),
    createdAt,
  },
  (t) => [primaryKey({ columns: [t.eventId, t.senderId, t.recipientId] }), index().on(t.recipientId)],
);

export const friendship = pgTable(
  "friendship",
  {
    requesterId: text()
      .notNull()
      .references(() => user.id, cascade),
    addresseeId: text()
      .notNull()
      .references(() => user.id, cascade),
    acceptedAt: timestamp({ withTimezone: true }), // null: still a request
    createdAt,
  },
  (t) => [
    primaryKey({ columns: [t.requesterId, t.addresseeId] }),
    // One row per pair, whoever asked first.
    uniqueIndex("friendship_pair_unique").on(
      sql`least(${t.requesterId}, ${t.addresseeId})`,
      sql`greatest(${t.requesterId}, ${t.addresseeId})`,
    ),
    index().on(t.addresseeId),
    check("friendship_not_self", sql`${t.requesterId} <> ${t.addresseeId}`),
  ],
);

export const block = pgTable(
  "block",
  {
    blockerId: text()
      .notNull()
      .references(() => user.id, cascade),
    blockedId: text()
      .notNull()
      .references(() => user.id, cascade),
    createdAt,
  },
  (t) => [primaryKey({ columns: [t.blockerId, t.blockedId] }), index().on(t.blockedId)],
);

// What an organisation told everyone who was going.
export const eventMessage = pgTable(
  "event_message",
  {
    id: uuid().primaryKey(), // chosen by the form, so sending it twice is one message
    eventId,
    senderId: text().references(() => user.id, { onDelete: "set null" }), // only for moderators
    text: text().notNull(),
    // waiting: it has a word of the word list, and nobody gets it until a moderator decides
    state: text({ enum: ["sent", "waiting", "refused"] })
      .notNull()
      .default("sent"),
    createdAt,
  },
  (t) => [index().on(t.eventId, t.createdAt)],
);

export const notificationType = pgEnum("notification_type", [
  "friend_request",
  "friend_accepted",
  "event_invite",
  "event_cancelled",
  "organisation_approved",
  "waiting_list_ticket",
  "event_published",
  "event_changed",
  "event_reminder",
  "ticket_received",
  "event_message",
]);

export const notification = pgTable(
  "notification",
  {
    id,
    userId: text()
      .notNull()
      .references(() => user.id, cascade),
    type: notificationType().notNull(),
    actorId: text().references(() => user.id, cascade),
    eventId: uuid().references(() => event.id, cascade),
    organisationId: uuid().references(() => organisation.id, cascade),
    changes: jsonb().$type<EventChange[]>(), // only for event_changed
    messageId: uuid().references(() => eventMessage.id, cascade), // only for event_message
    readAt: timestamp({ withTimezone: true }),
    createdAt,
  },
  (t) => [index().on(t.userId, t.createdAt)],
);

export const report = pgTable(
  "report",
  {
    id,
    reporterId: text().references(() => user.id, { onDelete: "set null" }),
    userId: text().references(() => user.id, cascade),
    eventId: uuid().references(() => event.id, cascade),
    organisationId: uuid().references(() => organisation.id, cascade),
    automatic: boolean().notNull().default(false), // made by flagTexts, the reason is the text that was found
    reason: text().notNull(),
    resolvedAt: timestamp({ withTimezone: true }),
    createdAt,
  },
  (t) => [
    index().on(t.resolvedAt, t.createdAt),
    check("report_one_target", sql`num_nonnulls(${t.userId}, ${t.eventId}, ${t.organisationId}) = 1`),
  ],
);

// Who decided what, also about things that are gone by now.
export const moderatorDecision = pgTable("moderator_decision", {
  id,
  moderatorId: text().references(() => user.id, { onDelete: "set null" }),
  decision: text({
    enum: [
      "organisation_approved",
      "organisation_refused",
      "organisation_deleted",
      "event_cancelled",
      "user_blocked",
      "report_resolved",
      "message_approved",
      "message_refused",
    ],
  }).notNull(),
  target: text().notNull(), // slug of the organisation or the party, id of the user, the report or the message
  createdAt,
});

// All tickets are free for now: price and payment columns arrive together with Mollie.
export const ticketType = pgTable(
  "ticket_type",
  {
    id,
    eventId,
    name: text().notNull(),
    capacity: integer().notNull(),
    maxPerUser: integer().notNull().default(4),
    salesStartAt: timestamp({ withTimezone: true }), // null: from publication
    salesEndAt: timestamp({ withTimezone: true }), // null: until the event ends
    createdAt,
  },
  (t) => [index().on(t.eventId), check("ticket_type_positive", sql`${t.capacity} > 0 and ${t.maxPerUser} > 0`)],
);

export const ticket = pgTable(
  "ticket",
  {
    id,
    code: uuid().notNull().unique().defaultRandom(), // the secret in the QR code
    ticketTypeId: uuid()
      .notNull()
      .references(() => ticketType.id), // no cascade: a type with tickets cannot be deleted
    eventId,
    userId: text().references(() => user.id, cascade), // null: scanned, and the account was deleted afterwards
    cancelledAt: timestamp({ withTimezone: true }), // given back or passed on
    passedOn: boolean().notNull().default(false), // a friend got a new ticket in its place
    scannedAt: timestamp({ withTimezone: true }),
    scannedById: text().references(() => user.id, { onDelete: "set null" }),
    scanId: uuid(), // the door_action that checked it in, null when it is not checked in
    createdAt,
  },
  (t) => [index().on(t.ticketTypeId), index().on(t.eventId), index().on(t.userId)],
);

// What phones at the door already asked for, so that sending it again does nothing. The phone chooses the id.
export const doorAction = pgTable("door_action", { eventId, id: uuid().notNull() }, (t) => [
  primaryKey({ columns: [t.eventId, t.id] }),
]);

// Everyone here gets one ticket as soon as a place is free. Rows only change while the ticket type or the event is locked.
export const waitingList = pgTable(
  "waiting_list",
  {
    ticketTypeId: uuid()
      .notNull()
      .references(() => ticketType.id, cascade),
    userId: text()
      .notNull()
      .references(() => user.id, cascade),
    position: bigint({ mode: "number" }).notNull().unique().generatedAlwaysAsIdentity(), // not createdAt: that is when the transaction started
    createdAt,
  },
  (t) => [primaryKey({ columns: [t.ticketTypeId, t.userId] }), index().on(t.userId)],
);
