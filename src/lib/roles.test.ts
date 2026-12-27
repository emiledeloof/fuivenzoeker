import assert from "node:assert/strict";
import { test } from "node:test";
import { canEdit } from "./roles.ts";

test("only admins and editors manage events", () => {
  assert.equal(canEdit("admin"), true);
  assert.equal(canEdit("editor"), true);
  assert.equal(canEdit("scanner"), false);
  assert.equal(canEdit(null), false);
  assert.equal(canEdit(undefined), false);
});
