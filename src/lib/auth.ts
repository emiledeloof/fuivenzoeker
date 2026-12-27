import { betterAuth } from "better-auth";
import { APIError } from "better-auth/api";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { username } from "better-auth/plugins";
import { and, eq, ne } from "drizzle-orm";
import { getTranslations } from "next-intl/server";
import { headers } from "next/headers";
import { cache } from "react";
import { db } from "@/db";
import * as schema from "@/db/schema";
import { defaultLocale, isLocale, LOCALE_COOKIE, locales } from "@/i18n/locales";
import { localeRedirect } from "@/i18n/redirect";
import { sendMail } from "./mail";
import { parseName } from "./profile";

// Not awaited by the caller: response time would reveal whether an address has an account.
function mailInBackground(kind: "verify" | "reset", user: { name: string; email: string }, url: string) {
  const locale = "locale" in user && isLocale(user.locale) ? user.locale : defaultLocale;
  getTranslations({ locale, namespace: "mail" })
    .then((t) => sendMail(user.email, t(`${kind}Subject`), t(`${kind}Body`, { name: user.name, url })))
    .catch((error) => console.error("Sending mail failed", error));
}

export const auth = betterAuth({
  database: drizzleAdapter(db, { provider: "pg", schema }),
  // Profile changes go through our own server action, which validates them.
  disabledPaths: ["/update-user", "/sign-in/username", "/is-username-available"],
  user: {
    additionalFields: {
      isPublic: { type: "boolean", defaultValue: false, input: false },
      isModerator: { type: "boolean", defaultValue: false, input: false },
      locale: { type: [...locales], defaultValue: defaultLocale },
    },
  },
  emailAndPassword: {
    enabled: true,
    requireEmailVerification: true,
    revokeSessionsOnPasswordReset: true,
    sendResetPassword: async ({ user, url }) => mailInBackground("reset", user, url),
  },
  emailVerification: {
    sendOnSignUp: true,
    sendOnSignIn: true,
    autoSignInAfterVerification: true,
    sendVerificationEmail: async ({ user, url }) => mailInBackground("verify", user, url),
  },
  databaseHooks: {
    user: {
      create: {
        // The sign-up endpoint is public: it accepts any image URL and language, and an absent username.
        before: async (user) => {
          const name = parseName(user.name);
          if (!name || !user.username) throw new APIError("BAD_REQUEST", { code: "INVALID_PROFILE" });
          const locale = isLocale(user.locale) ? user.locale : defaultLocale;
          return { data: { ...user, name, image: null, locale } };
        },
      },
    },
    session: {
      create: {
        // A language chosen before signing in counts for the mails too.
        after: async (session, context) => {
          if (context?.path !== "/sign-in/email") return;
          const locale = context.getCookie(LOCALE_COOKIE);
          if (!isLocale(locale)) return;
          const { user } = schema;
          await db.update(user).set({ locale }).where(and(eq(user.id, session.userId), ne(user.locale, locale)));
        },
      },
    },
  },
  plugins: [username()],
});

export const getSession = cache(async () => auth.api.getSession({ headers: await headers() }));

/** The signed-in user; everyone else is sent to the login page. */
export async function requireUser() {
  const session = await getSession();
  if (!session) return localeRedirect("/aanmelden");
  return session.user;
}
