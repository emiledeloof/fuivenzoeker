import { AsyncLocalStorage } from "node:async_hooks";
import type { user } from "@/db/schema";

type User = typeof user.$inferSelect;

const currentUser = new AsyncLocalStorage<User>();

class NotFound extends Error {}
class Redirect extends Error {}

export async function requireUser() {
  return currentUser.getStore()!;
}
export async function getSession() {
  const user = currentUser.getStore();
  return user ? { user } : null;
}
export function notFound() {
  throw new NotFound();
}
export function redirect(url: string) {
  throw new Redirect(url);
}
export function refresh() {}
export const headers = async () => requestHeaders;
let requestHeaders = new Headers();
/** What the next request of getSession sends, such as its cookie. */
export function setHeaders(values: Headers) {
  requestHeaders = values;
}
const background: (() => unknown)[] = [];
export function after(work: () => unknown) {
  background.push(work);
}
/** Runs what the actions so far left for after the response, such as mail. */
export async function runBackground() {
  for (const work of background.splice(0)) await work();
}
export const getLocale = async () => "nl";
export const getTranslations = async () => (key: string, values?: object) =>
  values ? key + JSON.stringify(values) : key;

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
