import { betterAuth } from "better-auth";
import { APIError, createAuthMiddleware } from "better-auth/api";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { verifyJWT } from "better-auth/crypto";
import { username } from "better-auth/plugins";
import { and, eq, isNotNull, ne } from "drizzle-orm";
import { getTranslations } from "next-intl/server";
import { headers } from "next/headers";
import { cache } from "react";
import { db } from "@/db";
import * as schema from "@/db/schema";
import { defaultLocale, isLocale, LOCALE_COOKIE, locales, type Locale } from "@/i18n/locales";
import { localeRedirect } from "@/i18n/redirect";
import { flagTexts } from "./flags";
import { mailInBackground, siteUrl } from "./mail";
import { parseName } from "./profile";
import { withinLimit } from "./rate-limit";
import { parseText } from "./validation";

// No name in these two mails: whoever filled in the address may not be its owner.
const mailLink = (kind: "verify" | "reset", email: string, locale: Locale, url: string) =>
  mailInBackground(kind, email, async () => {
    const t = await getTranslations({ locale, namespace: "mail" });
    return { subject: t(`${kind}Subject`), text: t(`${kind}Body`, { url }) };
  });

const MAX_PASSWORD = 128;

/** Whether Better Auth will accept this new account, as far as the username and the password decide that. */
async function isAcceptable(email: string, username: string, password: unknown) {
  if (!/^[\w.]{3,30}$/.test(username)) return false;
  if (typeof password !== "string" || password.length < 8 || password.length > MAX_PASSWORD) return false;
  const { user } = schema;
  return !(await db.$count(user, and(eq(user.username, username.toLowerCase()), ne(user.email, email))));
}

type Passwords = { verify: (data: { hash: string; password: string }) => Promise<boolean> };

/**
 * Confirms the address when the link of the mail and the password belong to the same sign-up. The link alone does not
 * count: whoever opens it may not be the one who chose the password.
 */
async function confirmAddress(email: string, token: unknown, password: unknown, secret: string, passwords: Passwords) {
  if (typeof token !== "string" || typeof password !== "string" || password.length > MAX_PASSWORD) return;
  const link = await verifyJWT(token, secret);
  if (link?.email !== email || typeof link.userId !== "string") return;
  const { account, user } = schema;
  const [found] = await db
    .select({ hash: account.password })
    .from(account)
    .where(and(eq(account.userId, link.userId), eq(account.providerId, "credential")));
  if (!found?.hash || !(await passwords.verify({ hash: found.hash, password }))) return;
  await db.transaction(async (tx) => {
    const [confirmed] = await tx
      .update(user)
      .set({ emailVerified: true })
      .where(and(eq(user.id, link.userId as string), eq(user.email, email), eq(user.emailVerified, false)))
      .returning();
    if (confirmed) await flagTexts(tx, { userId: confirmed.id }, [confirmed.username, confirmed.name]);
  });
}

const localeOf = (user: object) => ("locale" in user && isLocale(user.locale) ? user.locale : defaultLocale);

export const auth = betterAuth({
  database: drizzleAdapter(db, { provider: "pg", schema }),
  rateLimit: { storage: "database" },
  // Profile changes go through our own server action, which validates them, and addresses are confirmed by signing in.
  disabledPaths: ["/update-user", "/sign-in/username", "/is-username-available", "/verify-password", "/verify-email"],
  user: {
    additionalFields: {
      isPublic: { type: "boolean", defaultValue: false, input: false },
      isModerator: { type: "boolean", defaultValue: false, input: false },
      locale: { type: [...locales], defaultValue: defaultLocale },
      bannedAt: { type: "date", required: false, input: false },
    },
  },
  emailAndPassword: {
    enabled: true,
    requireEmailVerification: true,
    maxPasswordLength: MAX_PASSWORD,
    revokeSessionsOnPasswordReset: true,
    sendResetPassword: async ({ user, url }) => mailLink("reset", user.email, localeOf(user), url),
  },
  emailVerification: {
    sendOnSignUp: true,
    sendOnSignIn: true,
    // To the login page: see confirmAddress.
    sendVerificationEmail: async ({ user, token }) =>
      mailLink("verify", user.email, localeOf(user), siteUrl(localeOf(user), `/aanmelden?bevestig=${token}`)),
  },
  hooks: {
    before: createAuthMiddleware(async (ctx) => {
      const address = parseText(ctx.body?.email, 254)?.toLowerCase();
      if (ctx.path === "/sign-in/email" && address) {
        const { token, password } = ctx.body;
        // Better Auth counts per visitor, this counts them all together.
        if (!(await withinLimit(`sign-in:${address}`, 20, 900)))
          throw new APIError("TOO_MANY_REQUESTS", { code: "TOO_MANY_ATTEMPTS" });
        await confirmAddress(address, token, password, ctx.context.secret, ctx.context.password);
      }
      if (ctx.path !== "/sign-up/email") return;
      // Better Auth hides whether an address has an account, so what we refuse has to be refused before it looks.
      const { name, username, displayUsername, password } = ctx.body ?? {};
      if (!parseName(name) || typeof username !== "string" || !username || displayUsername !== undefined) {
        throw new APIError("BAD_REQUEST", { code: "INVALID_PROFILE" });
      }
      // Someone else may have filled in this address before: the last sign-up counts, until one is confirmed.
      if (address && (await isAcceptable(address, username, password))) {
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
        // After the password was checked, so nobody else learns that this account is blocked.
        before: async (session) => {
          const { user } = schema;
          const blocked = and(eq(user.id, session.userId), isNotNull(user.bannedAt));
          if (await db.$count(user, blocked)) throw new APIError("FORBIDDEN", { code: "ACCOUNT_BLOCKED" });
        },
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

export const getSession = cache(async () => {
  const session = await auth.api.getSession({ headers: await headers() });
  return session?.user.bannedAt ? null : session;
});

/** The signed-in user; everyone else is sent to the login page. */
export async function requireUser() {
  const session = await getSession();
  if (!session) return localeRedirect("/aanmelden");
  return session.user;
}
