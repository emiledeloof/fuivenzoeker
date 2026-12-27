import { AsyncLocalStorage } from "node:async_hooks";
import type { user } from "@/db/schema";

type User = typeof user.$inferSelect;

const currentUser = new AsyncLocalStorage<User>();

class NotFound extends Error {}
class Redirect extends Error {}

export async function requireUser() {
  return currentUser.getStore()!;
}
export function notFound() {
  throw new NotFound();
}
export function redirect(url: string) {
  throw new Redirect(url);
}
export function refresh() {}
export function after() {}
export const getLocale = async () => "nl";
export const getTranslations = async () => (key: string) => key;

/** Runs a server action as this user. An action refuses with a text, with { error } or with a 404. */
export async function as(user: User, action: () => Promise<unknown>) {
  try {
    const result = await currentUser.run(user, action);
    const error = typeof result === "string" ? result : (result as { error?: string } | undefined)?.error;
    return error ? "refused" : "ok";
  } catch (error) {
    if (error instanceof Redirect) return "ok";
    if (error instanceof NotFound) return "not found";
    throw error;
  }
}
