import type { MetadataRoute } from "next";
import { connection } from "next/server";

export default async function robots(): Promise<MetadataRoute.Robots> {
  await connection(); // the build does not know the public address
  return {
    // Profiles are not listed: a crawler has to open them to see that they may not be indexed.
    rules: { userAgent: "*", disallow: ["/api/", "/organisaties/*/beheer", "/en/organisaties/*/beheer"] },
    sitemap: `${process.env.BETTER_AUTH_URL}/sitemap.xml`,
  };
}
