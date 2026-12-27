import { betterAuth } from "better-auth";
import { and, eq } from "drizzle-orm";
import { APIError, createAuthMiddleware } from "better-auth/api";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { username } from "better-auth/plugins";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { cache } from "react";
import { db } from "@/db";
import * as schema from "@/db/schema";
import { sendMail } from "./mail";
import { parseName } from "./profile";
import { parseText } from "./validation";

// Not awaited by the caller: response time would reveal whether an address has an account.
function mailInBackground(...args: Parameters<typeof sendMail>) {
  after(() => sendMail(...args).catch((error) => console.error("Sending mail failed", error)));
}

export const auth = betterAuth({
  database: drizzleAdapter(db, { provider: "pg", schema }),
  rateLimit: { storage: "database" },
  // Profile changes go through our own server action, which validates them.
  disabledPaths: ["/update-user", "/sign-in/username", "/is-username-available", "/verify-password"],
  user: {
    additionalFields: {
      isPublic: { type: "boolean", defaultValue: false, input: false },
      isModerator: { type: "boolean", defaultValue: false, input: false },
    },
  },
  emailAndPassword: {
    enabled: true,
    requireEmailVerification: true,
    revokeSessionsOnPasswordReset: true,
    // No name in these two mails: whoever filled in the address may not be its owner.
    sendResetPassword: async ({ user, url }) =>
      mailInBackground(
        user.email,
        "Kies een nieuw wachtwoord",
        `Dag,\n\nKies een nieuw wachtwoord via deze link:\n${url}\n\nHeb je dit niet gevraagd? Dan hoef je niets te doen.`,
      ),
  },
  emailVerification: {
    sendOnSignUp: true,
    sendOnSignIn: true,
    // The link only confirms the address: signing in still takes the password.
    autoSignInAfterVerification: false,
    sendVerificationEmail: async ({ user, url }) => {
      const link = new URL(url);
      link.searchParams.set("callbackURL", "/aanmelden?bevestigd=1");
      mailInBackground(
        user.email,
        "Bevestig je e-mailadres",
        `Dag,\n\nBevestig je e-mailadres via deze link:\n${link}\n\nHeb je geen account gemaakt op Fuivenzoeker? Dan hoef je niets te doen.`,
      );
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
      if (ctx.path === "/sign-up/email" && !(ctx.context.returned instanceof APIError)) return ctx.json({ status: true });
    }),
  },
  databaseHooks: {
    user: {
      create: {
        // The sign-up endpoint is public: it accepts any image URL and an absent username.
        before: async (user) => {
          const name = parseName(user.name);
          if (!name || !user.username) throw new APIError("BAD_REQUEST", { code: "INVALID_PROFILE" });
          return { data: { ...user, name, image: null } };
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
  if (!session) redirect("/aanmelden");
  return session.user;
}
