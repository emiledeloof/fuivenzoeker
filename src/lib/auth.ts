import { betterAuth } from "better-auth";
import { APIError } from "better-auth/api";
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

// Not awaited by the caller: response time would reveal whether an address has an account.
function mailInBackground(...args: Parameters<typeof sendMail>) {
  after(() => sendMail(...args).catch((error) => console.error("Sending mail failed", error)));
}

export const auth = betterAuth({
  database: drizzleAdapter(db, { provider: "pg", schema }),
  rateLimit: { storage: "database" },
  // Profile changes go through our own server action, which validates them.
  disabledPaths: ["/update-user", "/sign-in/username", "/is-username-available"],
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
    sendResetPassword: async ({ user, url }) =>
      mailInBackground(
        user.email,
        "Kies een nieuw wachtwoord",
        `Dag ${user.name},\n\nKies een nieuw wachtwoord via deze link:\n${url}\n\nHeb je dit niet gevraagd? Dan hoef je niets te doen.`,
      ),
  },
  emailVerification: {
    sendOnSignUp: true,
    sendOnSignIn: true,
    autoSignInAfterVerification: true,
    sendVerificationEmail: async ({ user, url }) =>
      mailInBackground(
        user.email,
        "Bevestig je e-mailadres",
        `Dag ${user.name},\n\nBevestig je e-mailadres via deze link:\n${url}\n\nHeb je geen account gemaakt op Fuivenzoeker? Dan hoef je niets te doen.`,
      ),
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
