import { eq } from "drizzle-orm";
import { getTranslations } from "next-intl/server";
import { db } from "@/db";
import { user } from "@/db/schema";
import { localePath } from "@/i18n/locales";
import { sendMail } from "./mail";

/** Mails every moderator in their own language. Call it in `after`: a mail that fails is only logged. */
export async function mailModerators(
  kind: "waiting" | "renamed",
  { organisation, previous = "", path }: { organisation: string; previous?: string; path: string },
) {
  const moderators = await db
    .select({ email: user.email, locale: user.locale })
    .from(user)
    .where(eq(user.isModerator, true));
  for (const { email, locale } of moderators) {
    const t = await getTranslations({ locale, namespace: "mail" });
    const url = process.env.BETTER_AUTH_URL + localePath(locale, path);
    await sendMail(
      email,
      t(`${kind}Subject`, { organisation }),
      t(`${kind}Body`, { organisation, previous, url }),
    ).catch((error) => console.error("Sending mail failed", error));
  }
}
