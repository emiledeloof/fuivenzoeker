import { and, asc, desc, eq, exists, inArray, isNull, ne, or, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { db } from "@/db";
import {
  account,
  attendance,
  block,
  event,
  eventInvite,
  eventLike,
  eventMessage,
  follower,
  friendship,
  mailOutbox,
  member,
  memberInvitation,
  moderatorDecision,
  notification,
  organisation,
  report,
  session,
  ticket,
  ticketType,
  user,
  verification,
  waitingList,
} from "@/db/schema";
import type { Transaction } from "./friends";
import { lockTypes } from "./tickets";
import { deleteUploads } from "./uploads";
import { changePlaces } from "./waiting-list";

/**
 * Deletes the account with everything attached to it, unless organisations would be left without
 * an admin: then nothing happens and their names are returned.
 */
export async function deleteUser(userId: string): Promise<string[]> {
  const deleted = await changePlaces(async (tx, serve) => {
    // Their places go to the people in line. Types and events are locked before users, like everywhere else.
    const holding = or(
      exists(
        tx
          .select()
          .from(ticket)
          .where(and(eq(ticket.ticketTypeId, ticketType.id), eq(ticket.userId, userId), isNull(ticket.cancelledAt))),
      ),
      exists(
        tx
          .select()
          .from(waitingList)
          .where(and(eq(waitingList.ticketTypeId, ticketType.id), eq(waitingList.userId, userId))),
      ),
    );
    const types = await lockTypes(tx, holding);
    const eventIds = types.map(({ eventId }) => eventId);
    await tx
      .select({ id: event.id })
      .from(event)
      .where(inArray(event.id, eventIds))
      .orderBy(asc(event.id))
      .for("share");
    // Locking the user stops new memberships, locking the organisations stops a second admin leaving meanwhile.
    const [found] = await tx.select().from(user).where(eq(user.id, userId)).for("update");
    if (!found) return { image: null, orphaned: [] };
    // Nothing can be added now the user is locked, but a ticket may have come in just before.
    const current = await tx.select({ id: ticketType.id }).from(ticketType).where(holding);
    if (current.some(({ id }) => !types.some((type) => type.id === id))) return null;
    const managed = await tx
      .select({ id: organisation.id, name: organisation.name })
      .from(organisation)
      .innerJoin(member, eq(member.organisationId, organisation.id))
      .where(and(eq(member.userId, userId), eq(member.role, "admin")))
      .orderBy(organisation.id)
      .for("update", { of: organisation });
    const others = await tx
      .select({ id: member.organisationId })
      .from(member)
      .where(
        and(
          inArray(
            member.organisationId,
            managed.map(({ id }) => id),
          ),
          eq(member.role, "admin"),
          ne(member.userId, userId),
        ),
      );
    const orphaned = managed.filter(({ id }) => !others.some((other) => other.id === id));
    if (orphaned.length) return { image: null, orphaned: orphaned.map(({ name }) => name) };

    // Whoever was scanned is inside: that place stays taken, without a name. One statement, so a scan right now waits.
    await tx
      .update(ticket)
      .set({ userId: sql`case when ${ticket.scannedAt} is null then ${ticket.userId} end` })
      .where(eq(ticket.userId, userId));
    // These three hold personal data without a foreign key to the user.
    await tx.delete(mailOutbox).where(eq(mailOutbox.to, found.email));
    await tx.delete(memberInvitation).where(eq(memberInvitation.email, found.email));
    await tx.delete(verification).where(eq(verification.value, userId));
    await tx.delete(user).where(eq(user.id, userId));
    for (const type of types) await serve(type);
    return { image: found.image, orphaned: [] };
  });
  if (!deleted) return deleteUser(userId);
  await deleteUploads(deleted.image);
  return deleted.orphaned;
}

/**
 * Deletes the organisation with its events, tickets and uploaded files; false when there was nothing to delete.
 * `also` runs in the same transaction, only when the organisation is deleted.
 */
export async function deleteOrganisation(
  organisationId: string,
  onlyWaiting = false,
  also?: (tx: Transaction, deleted: typeof organisation.$inferSelect) => Promise<void>,
) {
  const files = await db.transaction(async (tx) => {
    // First, like every change to tickets: otherwise this and someone giving a ticket back wait for each other.
    const eventIds = tx.select({ id: event.id }).from(event).where(eq(event.organisationId, organisationId));
    await lockTypes(tx, inArray(ticketType.eventId, eventIds));
    const [found] = await tx
      .select()
      .from(organisation)
      .where(and(eq(organisation.id, organisationId), onlyWaiting ? isNull(organisation.approvedAt) : undefined))
      .for("update"); // no new events while we collect the posters
    if (!found) return null;
    const events = await tx
      .select({ id: event.id, poster: event.poster })
      .from(event)
      .where(eq(event.organisationId, organisationId))
      .for("update"); // before the tickets, so that a scan right now waits
    // ticket_type refuses to go while it has tickets, and Postgres does not promise which cascade runs first.
    await tx.delete(ticket).where(
      inArray(
        ticket.eventId,
        events.map(({ id }) => id),
      ),
    );
    await tx.delete(organisation).where(eq(organisation.id, organisationId));
    await also?.(tx, found);
    return [found.logo, ...events.map(({ poster }) => poster)];
  });
  if (!files) return false;
  await deleteUploads(...files);
  return true;
}

/** Everything stored about the user, without secrets and without private data of others. */
export async function exportUser(userId: string) {
  const other = alias(user, "other");
  const eventColumns = { event: event.title, eventSlug: event.slug };
  const [found] = await db
    .select({
      id: user.id,
      name: user.name,
      email: user.email,
      emailVerified: user.emailVerified,
      image: user.image,
      username: user.username,
      displayUsername: user.displayUsername,
      isPublic: user.isPublic,
      isModerator: user.isModerator,
      language: user.locale,
      blockedByModeratorAt: user.bannedAt,
      createdAt: user.createdAt,
      updatedAt: user.updatedAt,
    })
    .from(user)
    .where(eq(user.id, userId));

  return {
    profile: { ...found, image: found.image && `${process.env.BETTER_AUTH_URL}/uploads/${found.image}` },
    logins: await db
      .select({ provider: account.providerId, createdAt: account.createdAt, updatedAt: account.updatedAt })
      .from(account)
      .where(eq(account.userId, userId)),
    sessions: await db
      .select({
        ipAddress: session.ipAddress,
        userAgent: session.userAgent,
        createdAt: session.createdAt,
        updatedAt: session.updatedAt,
        expiresAt: session.expiresAt,
      })
      .from(session)
      .where(eq(session.userId, userId)),
    organisations: await db
      .select({ organisation: organisation.name, role: member.role, createdAt: member.createdAt })
      .from(member)
      .innerJoin(organisation, eq(organisation.id, member.organisationId))
      .where(eq(member.userId, userId)),
    organisationsFollowed: await db
      .select({ organisation: organisation.name, createdAt: follower.createdAt })
      .from(follower)
      .innerJoin(organisation, eq(organisation.id, follower.organisationId))
      .where(eq(follower.userId, userId)),
    organisationsCreated: await db
      .select({
        organisation: organisation.name,
        textForModerators: organisation.proof,
        createdAt: organisation.createdAt,
        approvedAt: organisation.approvedAt,
      })
      .from(organisation)
      .where(eq(organisation.createdById, userId)),
    organisationInvitations: await db
      .select({
        organisation: organisation.name,
        role: memberInvitation.role,
        createdAt: memberInvitation.createdAt,
        expiresAt: memberInvitation.expiresAt,
      })
      .from(memberInvitation)
      .innerJoin(organisation, eq(organisation.id, memberInvitation.organisationId))
      .where(eq(memberInvitation.email, found.email)),
    organisationInvitationsSent: await db
      .select({
        organisation: organisation.name,
        email: memberInvitation.email,
        role: memberInvitation.role,
        createdAt: memberInvitation.createdAt,
        expiresAt: memberInvitation.expiresAt,
      })
      .from(memberInvitation)
      .innerJoin(organisation, eq(organisation.id, memberInvitation.organisationId))
      .where(eq(memberInvitation.invitedById, userId)),
    likes: await db
      .select({ ...eventColumns, createdAt: eventLike.createdAt })
      .from(eventLike)
      .innerJoin(event, eq(event.id, eventLike.eventId))
      .where(eq(eventLike.userId, userId)),
    attendances: await db
      .select({ ...eventColumns, createdAt: attendance.createdAt })
      .from(attendance)
      .innerJoin(event, eq(event.id, attendance.eventId))
      .where(eq(attendance.userId, userId)),
    invitesSent: await db
      .select({ ...eventColumns, to: other.username, createdAt: eventInvite.createdAt })
      .from(eventInvite)
      .innerJoin(event, eq(event.id, eventInvite.eventId))
      .innerJoin(other, eq(other.id, eventInvite.recipientId))
      .where(eq(eventInvite.senderId, userId)),
    invitesReceived: await db
      .select({ ...eventColumns, from: other.username, createdAt: eventInvite.createdAt })
      .from(eventInvite)
      .innerJoin(event, eq(event.id, eventInvite.eventId))
      .innerJoin(other, eq(other.id, eventInvite.senderId))
      .where(eq(eventInvite.recipientId, userId)),
    friendRequestsSent: await db
      .select({ to: other.username, createdAt: friendship.createdAt, acceptedAt: friendship.acceptedAt })
      .from(friendship)
      .innerJoin(other, eq(other.id, friendship.addresseeId))
      .where(eq(friendship.requesterId, userId)),
    friendRequestsReceived: await db
      .select({ from: other.username, createdAt: friendship.createdAt, acceptedAt: friendship.acceptedAt })
      .from(friendship)
      .innerJoin(other, eq(other.id, friendship.requesterId))
      .where(eq(friendship.addresseeId, userId)),
    // Being blocked by someone is that person's private choice, so it is left out.
    blocked: await db
      .select({ username: other.username, createdAt: block.createdAt })
      .from(block)
      .innerJoin(other, eq(other.id, block.blockedId))
      .where(eq(block.blockerId, userId)),
    notifications: await db
      .select({
        type: notification.type,
        from: other.username,
        event: event.title,
        organisation: organisation.name,
        changes: notification.changes,
        text: eventMessage.text,
        readAt: notification.readAt,
        createdAt: notification.createdAt,
      })
      .from(notification)
      .leftJoin(other, eq(other.id, notification.actorId))
      .leftJoin(event, eq(event.id, notification.eventId))
      .leftJoin(organisation, eq(organisation.id, notification.organisationId))
      .leftJoin(eventMessage, eq(eventMessage.id, notification.messageId))
      .where(eq(notification.userId, userId)),
    eventMessagesSent: await db
      .select({
        ...eventColumns,
        text: eventMessage.text,
        state: eventMessage.state,
        createdAt: eventMessage.createdAt,
      })
      .from(eventMessage)
      .innerJoin(event, eq(event.id, eventMessage.eventId))
      .where(eq(eventMessage.senderId, userId)),
    // Reports by others about this user are left out too: the text can give away who wrote it.
    reportsMade: await db
      .select({
        user: other.username,
        event: event.title,
        organisation: organisation.name,
        reason: report.reason,
        createdAt: report.createdAt,
        resolvedAt: report.resolvedAt,
      })
      .from(report)
      .leftJoin(other, eq(other.id, report.userId))
      .leftJoin(event, eq(event.id, report.eventId))
      .leftJoin(organisation, eq(organisation.id, report.organisationId))
      .where(eq(report.reporterId, userId)),
    textsFoundAutomatically: await db
      .select({ text: report.reason, createdAt: report.createdAt, resolvedAt: report.resolvedAt })
      .from(report)
      .where(and(eq(report.userId, userId), eq(report.automatic, true))),
    decisionsAsModerator: await db
      .select({
        decision: moderatorDecision.decision,
        target: moderatorDecision.target,
        createdAt: moderatorDecision.createdAt,
      })
      .from(moderatorDecision)
      .where(eq(moderatorDecision.moderatorId, userId)),
    tickets: await db
      .select({
        ...eventColumns,
        type: ticketType.name,
        code: ticket.code,
        createdAt: ticket.createdAt,
        cancelledAt: ticket.cancelledAt,
        passedOn: ticket.passedOn,
        scannedAt: ticket.scannedAt,
      })
      .from(ticket)
      .innerJoin(ticketType, eq(ticketType.id, ticket.ticketTypeId))
      .innerJoin(event, eq(event.id, ticket.eventId))
      .where(eq(ticket.userId, userId))
      .orderBy(desc(ticket.createdAt)),
    waitingLists: await db
      .select({ ...eventColumns, type: ticketType.name, createdAt: waitingList.createdAt })
      .from(waitingList)
      .innerJoin(ticketType, eq(ticketType.id, waitingList.ticketTypeId))
      .innerJoin(event, eq(event.id, ticketType.eventId))
      .where(eq(waitingList.userId, userId)),
    ticketsScanned: await db
      .select({ event: event.title, scannedAt: ticket.scannedAt })
      .from(ticket)
      .innerJoin(event, eq(event.id, ticket.eventId))
      .where(eq(ticket.scannedById, userId)),
  };
}
