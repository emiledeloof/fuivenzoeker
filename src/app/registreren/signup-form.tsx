"use client";

import Link from "next/link";
import { AuthForm, Field } from "@/components/form";
import { authClient, errorMessage } from "@/lib/auth-client";

export function SignupForm() {
  return (
    <AuthForm
      title="Maak je account"
      submit="Account maken"
      done="Bijna klaar! Klik op de link in de mail die we je net stuurden om je account te bevestigen."
      onSubmit={async ({ name, username, email, password }) => {
        const { error } = await authClient.signUp.email({
          name,
          username,
          email,
          password,
          callbackURL: "/",
        });
        if (error) return errorMessage(error);
      }}
      footer={
        <p>
          Heb je al een account?{" "}
          <Link href="/aanmelden" className="link">
            Meld je aan
          </Link>
        </p>
      }
    >
      <Field label="Naam" name="name" autoComplete="name" maxLength={80} required />
      <Field
        label="Gebruikersnaam"
        name="username"
        autoComplete="username"
        autoCapitalize="none"
        minLength={3}
        maxLength={30}
        hint="Iedereen kan deze naam zien. Je kunt hem later niet wijzigen."
        required
      />
      <Field label="E-mailadres" name="email" type="email" autoComplete="email" required />
      <Field
        label="Wachtwoord"
        name="password"
        type="password"
        autoComplete="new-password"
        minLength={8}
        maxLength={128}
        hint="Minstens 8 tekens."
        required
      />
    </AuthForm>
  );
}
