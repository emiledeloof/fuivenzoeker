import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import { and, eq } from "drizzle-orm";
import { requireEvent, requireMember } from "@/app/[locale]/organisaties/[slug]/beheer/access";
import {
  changeRole,
  inviteMember,
  leaveOrganisation,
  removeMember,
  removeOrganisation,
  updateOrganisation,
} from "@/app/[locale]/organisaties/[slug]/beheer/actions";
import {
  cancelPublishedEvent,
  createEvent,
  deleteEvent,
  updateEvent,
} from "@/app/[locale]/organisaties/[slug]/beheer/fuiven/actions";
import { scan, undo, walkIn } from "@/app/[locale]/organisaties/[slug]/beheer/fuiven/[id]/scan/actions";
import { sendEventMessage } from "@/app/[locale]/organisaties/[slug]/beheer/fuiven/[id]/berichten/actions";
import { removeType, saveType } from "@/app/[locale]/organisaties/[slug]/beheer/fuiven/[id]/tickets/actions";
import { approveOrganisation } from "@/app/[locale]/moderatie/actions";
import { acceptInvitation } from "@/app/[locale]/uitnodiging/[id]/actions";
import { db } from "@/db";
import { attendance, event, member, memberInvitation } from "@/db/schema";
import { deleteUser } from "@/lib/account";
import { getRole } from "@/lib/organisations";
import { eventForm, form, newEvent, newOrganisation, newType, newUser, times } from "./fixtures.ts";
import { as } from "./next-stubs.ts";

const typeForm = { name: "Standaard", capacity: "10", maxPerUser: "4" };

test("what each role may do", async () => {
  const everything = {
    "see the management page": "scanner",
    scan: "scanner",
    "undo a check-in": "scanner",
    "count a walk-in": "scanner",
    "create an event": "editor",
    "edit an event": "editor",
    "add a ticket type": "editor",
    "remove a ticket type": "editor",
    "send a message": "editor",
    "see the statistics": "editor",
    "cancel an event": "admin",
    "delete a draft": "admin",
    "edit the organisation": "admin",
    invite: "admin",
    "change a role": "admin",
    "remove a member": "admin",
    "delete the organisation": "admin",
  } as const;
  const ranks = ["stranger", "scanner", "editor", "admin"] as const;

  for (const rank of ranks) {
    const [actor, admin, other] = await times(3, () => newUser());
    const { id: organisationId, slug } = await newOrganisation({
      [admin.id]: "admin",
      [other.id]: "scanner",
      ...(rank !== "stranger" && { [actor.id]: rank }),
    });
    // An admin elsewhere, which must not help here.
    await newOrganisation({ [actor.id]: "admin" });
    const { id: eventId } = await newEvent(organisationId);
    const { id: draftId } = await newEvent(organisationId, { status: "draft" });
    const { id: typeId } = await newType(eventId, 10);
    await db.insert(attendance).values({ eventId, userId: other.id });

    const attempts: Record<keyof typeof everything, () => Promise<unknown>> = {
      "see the management page": async () => void (await requireMember(slug)),
      scan: async () => (await scan(eventId, { code: "x" })).status === "no_access" && "refused",
      "undo a check-in": async () => (await undo(eventId, typeId, new Date())).status === "no_access" && "refused",
      "count a walk-in": async () => !(await walkIn(eventId, 1)) && "refused",
      "create an event": () => createEvent(slug, form({ ...eventForm, publish: "1" })),
      "edit an event": () => updateEvent(slug, eventId, form(eventForm)),
      "add a ticket type": () => saveType(eventId, null, {}, form(typeForm)),
      "remove a ticket type": () => removeType(eventId, typeId),
      "send a message": () => sendEventMessage(slug, eventId, form({ id: randomUUID(), text: "Hoi" })),
      "see the statistics": async () => void (await requireEvent(slug, eventId)),
      "cancel an event": () => cancelPublishedEvent(slug, eventId),
      "delete a draft": () => deleteEvent(slug, draftId),
      "edit the organisation": () => updateOrganisation(slug, form({ name: "Scouts", description: "" })),
      invite: () => inviteMember(slug, form({ email: "nieuw@example.com", role: "scanner" })),
      "change a role": () => changeRole(slug, other.id, form({ role: "editor" })),
      "remove a member": () => removeMember(slug, other.id),
      "delete the organisation": async () => {
        await db.delete(event).where(eq(event.organisationId, organisationId));
        return removeOrganisation(slug);
      },
    };
    for (const [name, attempt] of Object.entries(attempts)) {
      const allowed = ranks.indexOf(rank) >= ranks.indexOf(everything[name as keyof typeof everything]);
      assert.equal((await as(actor, attempt)) === "ok", allowed, `${rank}: ${name}`);
    }
  }
});

test("an admin cannot touch the events of another organisation through their own", async () => {
  const [admin, victim] = await times(2, () => newUser());
  const own = await newOrganisation({ [admin.id]: "admin" });
  const { id } = await newEvent((await newOrganisation({ [victim.id]: "admin" })).id, { status: "draft" });
  assert.equal(await as(admin, () => updateEvent(own.slug, id, form(eventForm))), "not found");
  assert.equal(await as(admin, () => deleteEvent(own.slug, id)), "not found");
});

test("an organisation always keeps an admin", async () => {
  const [a, b] = await times(2, () => newUser());
  const { id, slug } = await newOrganisation({ [a.id]: "admin", [b.id]: "admin" });
  const results = await Promise.all([a, b].map((user) => as(user, () => leaveOrganisation(slug))));
  assert.deepEqual(results.sort(), ["ok", "refused"]);

  const { userId } = (await db.query.member.findFirst({ where: eq(member.organisationId, id) }))!;
  const last = userId === a.id ? a : b;
  assert.equal(await as(last, () => changeRole(slug, last.id, form({ role: "editor" }))), "refused");
  assert.deepEqual(await deleteUser(last.id), ["Chiro"]);
  assert.equal(await getRole(id, last.id), "admin");
});

test("invitations only add access, for the invited address", async () => {
  const [admin, guest, stranger] = await times(3, () => newUser());
  const { id, slug } = await newOrganisation({ [admin.id]: "admin", [guest.id]: "editor" });
  const accept = async (role: string, user = guest) => {
    await as(admin, () => inviteMember(slug, form({ email: guest.email, role })));
    const invitation = (await db.query.memberInvitation.findFirst({ where: eq(memberInvitation.organisationId, id) }))!;
    return as(user, () => acceptInvitation(invitation.id));
  };
  assert.equal(await accept("scanner"), "ok");
  assert.equal(await getRole(id, guest.id), "editor");
  assert.equal(await accept("admin", stranger), "refused");
  assert.equal(await getRole(id, stranger.id), null);
  assert.equal(await accept("admin"), "ok");
  assert.equal(await getRole(id, guest.id), "admin");
});

test("invitations disappear when their sender is no longer an admin", async () => {
  const admin = await newUser();
  const leave: Record<string, (slug: string, sender: typeof admin) => Promise<unknown>> = {
    demoted: (slug, sender) => as(admin, () => changeRole(slug, sender.id, form({ role: "editor" }))),
    removed: (slug, sender) => as(admin, () => removeMember(slug, sender.id)),
    left: (slug, sender) => as(sender, () => leaveOrganisation(slug)),
    deleted: (_slug, sender) => deleteUser(sender.id),
  };
  for (const [name, run] of Object.entries(leave)) {
    const sender = await newUser();
    const { id, slug } = await newOrganisation({ [admin.id]: "admin", [sender.id]: "admin" });
    assert.equal(await as(sender, () => inviteMember(slug, form({ email: "x@example.com", role: "admin" }))), "ok");
    assert.equal(await db.$count(memberInvitation, eq(memberInvitation.organisationId, id)), 1);
    await run(slug, sender);
    assert.equal(await db.$count(memberInvitation, eq(memberInvitation.organisationId, id)), 0, name);
  }
});

test("an organisation publishes only after a moderator approved it", async () => {
  const [admin, moderator] = [await newUser(), await newUser({ isModerator: true })];
  const { id, slug } = await newOrganisation({ [admin.id]: "admin" }, { approvedAt: null });
  const draft = await newEvent(id, { status: "draft" });
  const publish = form({ ...eventForm, publish: "1" });
  const published = () => db.$count(event, and(eq(event.organisationId, id), eq(event.status, "published")));

  assert.equal(await as(admin, () => createEvent(slug, form(eventForm))), "ok");
  assert.equal(await as(admin, () => createEvent(slug, publish)), "refused");
  assert.equal(await as(admin, () => updateEvent(slug, draft.id, publish)), "refused");
  assert.equal(await as(admin, () => approveOrganisation(id)), "not found");
  assert.equal(await published(), 0);

  assert.equal(await as(moderator, () => approveOrganisation(id)), "ok");
  assert.equal(await as(admin, () => updateEvent(slug, draft.id, publish)), "ok");
  assert.equal(await published(), 1);
});
