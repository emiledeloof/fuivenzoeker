import { redirect } from "next/navigation";
import { getLocale } from "next-intl/server";
import { localePath } from "./locales";

/** Redirects to a page in the current language. */
export async function localeRedirect(path: string): Promise<never> {
  redirect(localePath(await getLocale(), path));
}
