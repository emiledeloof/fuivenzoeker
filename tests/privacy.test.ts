import assert from "node:assert/strict";
import { test } from "node:test";
import { and, eq } from "drizzle-orm";
import {
  acceptFriend,
  blockUser,
  findUser,
  removeFriend,
  requestFriend,
  unblockUser,
} from "@/app/[locale]/vrienden/actions";
import { inviteFriends } from "@/components/event-social-actions";
import { db } from "@/db";
import { eventInvite, notification } from "@/db/schema";
import { getFriends, getRelation } from "@/lib/friends";
import { visibleProfile } from "@/lib/profile";
import { form, newFuif, newUser, times } from "./fixtures.ts";
import { as } from "./next-stubs.ts";

const people = () => times(3, () => newUser({ name: "Lotte Peeters", image: "x.webp" }));

test("only friends see the name and photo of a private profile", async () => {
  const [owner, viewer] = await people();
  const seen = async () =>
    visibleProfile(owner, viewer.id, (await getRelation(viewer.id, owner.id)) === "friends").name;

  assert.equal(await seen(), null);
  await as(viewer, () => requestFriend(owner.id));
  assert.equal(await seen(), null); // asking is not enough
  await as(owner, () => acceptFriend(viewer.id));
  assert.equal(await seen(), "Lotte Peeters");
  await as(owner, () => blockUser(viewer.id));
  assert.equal(await seen(), null);
});

test("only the person who was asked can accept a friend request", async () => {
  const [a, b, c] = await people();
  assert.equal(await as(a, () => requestFriend(b.id)), "ok");
  assert.equal(await as(a, () => acceptFriend(b.id)), "refused");
  assert.equal(await as(c, () => acceptFriend(a.id)), "refused");
  assert.deepEqual(await getFriends(a.id), []);
  assert.equal(await as(b, () => acceptFriend(a.id)), "ok");
  assert.deepEqual(
    (await getFriends(a.id)).map(({ id }) => id),
    [b.id],
  );
  await as(b, () => removeFriend(a.id));
  assert.equal(await getRelation(a.id, b.id), "none");
});

test("asking each other at the same moment makes friends", async () => {
  const [a, b] = await people();
  await Promise.all([as(a, () => requestFriend(b.id)), as(b, () => requestFriend(a.id))]);
  assert.equal(await getRelation(a.id, b.id), "friends");
});

test("a blocked person cannot find or reach the other, who cannot reach them either", async () => {
  const [a, b] = await people();
  const { event } = await newFuif(1);
  await as(a, () => requestFriend(b.id));
  await as(b, () => acceptFriend(a.id));
  await as(b, () => inviteFriends(event.id, form({ friend: a.id })));
  assert.equal(await as(a, () => blockUser(b.id)), "ok");

  assert.equal(await getRelation(b.id, a.id), "blocked_by");
  assert.deepEqual(await getFriends(b.id), []);
  assert.equal(await db.$count(eventInvite, eq(eventInvite.senderId, b.id)), 0);
  assert.equal(await db.$count(notification, and(eq(notification.userId, a.id), eq(notification.actorId, b.id))), 0);
  assert.equal(await as(b, () => findUser(undefined, form({ username: a.username }))), "refused");
  assert.equal(await as(b, () => requestFriend(a.id)), "refused");
  assert.equal(await as(a, () => requestFriend(b.id)), "refused");

  assert.equal(await as(b, () => unblockUser(a.id)), "ok"); // changes nothing: it is not their block
  assert.equal(await getRelation(b.id, a.id), "blocked_by");
});

test("invitations for an event only reach friends", async () => {
  const [a, b, stranger] = await people();
  const { event } = await newFuif(1);
  await as(a, () => requestFriend(b.id));
  await as(a, () => requestFriend(stranger.id));
  await as(b, () => acceptFriend(a.id));
  const both = form({ friend: b.id });
  both.append("friend", stranger.id);
  await as(a, () => inviteFriends(event.id, both));
  const invited = await db.select().from(eventInvite).where(eq(eventInvite.senderId, a.id));
  assert.deepEqual(
    invited.map(({ recipientId }) => recipientId),
    [b.id],
  );
});
