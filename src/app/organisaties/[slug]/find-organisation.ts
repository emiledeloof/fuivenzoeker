import { eq } from "drizzle-orm";
import { cache } from "react";
import { db } from "@/db";
import { organisation } from "@/db/schema";

export const findOrganisation = cache(async (slug: string) =>
  slug.includes("\0") // Postgres throws on \0
    ? undefined
    : db.query.organisation.findFirst({ where: eq(organisation.slug, slug) }),
);
