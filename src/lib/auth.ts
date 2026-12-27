import { betterAuth } from "better-auth";
import { APIError, createAuthMiddleware } from "better-auth/api";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { username } from "better-auth/plugins";
import { and, eq, ne } from "drizzle-orm";
import { getTranslations } from "next-intl/server";
import { headers } from "next/headers";
import { cache } from "react";
import { db } from "@/db";
import * as schema from "@/db/schema";
import { defaultLocale, isLocale, LOCALE_COOKIE, localePath, locales, type Locale } from "@/i18n/locales";
import { localeRedirect } from "@/i18n/redirect";
import { mailInBackground } from "./mail";
import { parseName } from "./profile";
import { parseText } from "./validation";

// No name in these two mails: whoever filled in the address may not be its owner.
const mailLink = (kind: "verify" | "reset", email: string, locale: Locale, url: string) =>
  mailInBackground(kind, email, async () => {
    const t = await getTranslations({ locale, namespace: "mail" });
    return { subject: t(`${kind}Subject`), text: t(`${kind}Body`, { url }) };
  });

const localeOf = (user: object) => ("locale" in user && isLocale(user.locale) ? user.locale : defaultLocale);

export const auth = betterAuth({
  database: drizzleAdapter(db, { provider: "pg", schema }),
  rateLimit: { storage: "database" },
  // Profile changes go through our own server action, which validates them.
  disabledPaths: ["/update-user", "/sign-in/username", "/is-username-available", "/verify-password"],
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
    sendResetPassword: async ({ user, url }) => mailLink("reset", user.email, localeOf(user), url),
  },
  emailVerification: {
    sendOnSignUp: true,
    sendOnSignIn: true,
    // The link only confirms the address: signing in still takes the password.
    autoSignInAfterVerification: false,
    sendVerificationEmail: async ({ user, url }) => {
      const link = new URL(url);
      link.searchParams.set("callbackURL", localePath(localeOf(user), "/aanmelden?bevestigd=1"));
      mailLink("verify", user.email, localeOf(user), link.href);
    },
  },
  hooks: {
    before: createAuthMiddleware(async (ctx) => {
      if (ctx.path !== "/sign-up/email") return;
      // Better Auth hides whether an address has an account, so what we refuse has to be refused before it looks.
      const { name, username, displayUsername, email } = ctx.body ?? {};
      if (!parseName(name) || typeof username !== "string" || !username || displayUsername !== undefined) {
        throw new APIError("BAD_REQUEST", { code: "INVALID_PROFILE" });
      }
      // Someone else may have filled in this address before: the last sign-up counts, until one is confirmed.
      const address = parseText(email, 254)?.toLowerCase();
      if (address) {
        await db.delete(schema.user).where(and(eq(schema.user.email, address), eq(schema.user.emailVerified, false)));
      }
    }),
    after: createAuthMiddleware(async (ctx) => {
      // The user in the normal answer differs in details between a new and a known address.
      if (ctx.path === "/sign-up/email" && !(ctx.context.returned instanceof APIError))
        return ctx.json({ status: true });
    }),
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
          await db
            .update(user)
            .set({ locale })
            .where(and(eq(user.id, session.userId), ne(user.locale, locale)));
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
