import type { memberRole } from "../db/schema.ts";

export type Role = (typeof memberRole.enumValues)[number];

/** May manage events and ticket types. What only an admin may do, checks for "admin"; every member may scan. */
export function canEdit(role: Role | null | undefined) {
  return role === "admin" || role === "editor";
}
