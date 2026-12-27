import { desc, eq, isNotNull } from "drizzle-orm";
import type { MetadataRoute } from "next";
import { connection } from "next/server";
import { db } from "@/db";
import { event, organisation } from "@/db/schema";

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
  // shortcut: search engines read at most 50,000 addresses per file, split with generateSitemaps before that
  return [
    { url: `${base}/` },
    ...organisations.map((o) => ({ url: `${base}/organisaties/${o.slug}`, lastModified: o.updatedAt })),
    ...events.map((e) => ({ url: `${base}/fuiven/${e.slug}`, lastModified: e.updatedAt })),
  ];
}
