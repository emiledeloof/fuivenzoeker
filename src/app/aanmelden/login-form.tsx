"use client";

import Link from "next/link";
import { AuthForm, Field } from "@/components/form";
import { authClient, errorMessage } from "@/lib/auth-client";

export function LoginForm() {
  return (
    <AuthForm
      title="Aanmelden"
      submit="Aanmelden"
      onSubmit={async ({ email, password }) => {
        const { error } = await authClient.signIn.email({ email, password, callbackURL: "/" });
        if (error) return errorMessage(error);
        // A full page load: client navigation keeps this form, password included, alive in the background.
        // eslint-disable-next-line @next/next/no-location-assign-relative-destination
        window.location.assign("/");
      }}
      footer={
        <p className="flex justify-between gap-4">
          <Link href="/registreren" className="link">
            Maak een account
          </Link>
          <Link href="/wachtwoord-vergeten" className="link">
            Wachtwoord vergeten?
          </Link>
        </p>
      }
    >
      <Field label="E-mailadres" name="email" type="email" autoComplete="email" required />
      <Field label="Wachtwoord" name="password" type="password" autoComplete="current-password" required />
    </AuthForm>
  );
}
