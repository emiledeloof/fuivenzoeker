"use server";

import { eq } from "drizzle-orm";
import { cookies } from "next/headers";
import { db } from "@/db";
import { user } from "@/db/schema";
import { isLocale, LOCALE_COOKIE, type Locale } from "@/i18n/locales";
import { getSession } from "@/lib/auth";

/** Remembers the language in this browser, and for mails in the account. */
export async function saveLocale(locale: Locale) {
  if (!isLocale(locale)) return;
  (await cookies()).set(LOCALE_COOKIE, locale, { maxAge: 365 * 24 * 3600, sameSite: "lax" });
  const session = await getSession();
  if (session) await db.update(user).set({ locale }).where(eq(user.id, session.user.id));
}
