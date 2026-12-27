import { defineRouteMiddleware, type StarlightRouteData } from "@astrojs/starlight/route-data";

export type Section = "guide" | "run" | "develop";

export function sectionOf(id: string): Section {
  const [, section] = /^en\/(run|develop)(?:\/|$)/.exec(id) ?? [];
  return (section as Section) ?? "guide";
}

type Entry = StarlightRouteData["sidebar"][number];
const firstLink = (entry: Entry): string | undefined =>
  entry.type === "link" ? entry.href : entry.entries.map(firstLink).find(Boolean);
const sectionOfLink = (href: string) =>
  sectionOf(href.slice(import.meta.env.BASE_URL.replace(/\/?$/, "/").length));

/** Each audience gets its own menu, and "next" never leads into the menu of another. */
export const onRequest = defineRouteMiddleware((context) => {
  const route = context.locals.starlightRoute;
  const section = sectionOf(route.id);
  const isHere = (href?: string) => href !== undefined && sectionOfLink(href) === section;
  route.sidebar = route.sidebar.filter((entry) => isHere(firstLink(entry)));
  if (!isHere(route.pagination.prev?.href)) route.pagination.prev = undefined;
  if (!isHere(route.pagination.next?.href)) route.pagination.next = undefined;
});
