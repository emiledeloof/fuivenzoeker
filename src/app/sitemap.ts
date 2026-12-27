import { desc, eq, isNotNull } from "drizzle-orm";
import type { MetadataRoute } from "next";
import { connection } from "next/server";
import { db } from "@/db";
import { event, organisation } from "@/db/schema";
import { localePath, locales, type Locale } from "@/i18n/locales";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  await connection(); // the build has no database and does not know the public address
  const base = process.env.BETTER_AUTH_URL;
  const [organisations, events] = await Promise.all([
    db
      .select({ slug: organisation.slug, updatedAt: organisation.updatedAt })
      .from(organisation)
      .where(isNotNull(organisation.approvedAt)),
    db
      .select({ slug: event.slug, updatedAt: event.updatedAt })
      .from(event)
      .where(eq(event.status, "published"))
      .orderBy(desc(event.startsAt)),
  ]);
  const address = (locale: Locale, path: string) => base + localePath(locale, path);
  /** Each language is an entry of its own, that names the others. */
  const page = (path: string, lastModified?: Date) =>
    locales.map((locale) => ({
      url: address(locale, path),
      lastModified,
      alternates: { languages: { nl: address("nl", path), en: address("en", path) } },
    }));
  // shortcut: search engines read at most 50,000 addresses per file, two per page here, split with generateSitemaps before that
  return [
    ...page("/"),
    ...organisations.flatMap((o) => page(`/organisaties/${o.slug}`, o.updatedAt)),
    ...events.flatMap((e) => page(`/fuiven/${e.slug}`, e.updatedAt)),
  ];
}
