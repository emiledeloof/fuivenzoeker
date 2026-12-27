"use client";

import { AuthForm, Field } from "@/components/form";
import { authClient, errorMessage } from "@/lib/auth-client";

export function ForgotForm() {
  return (
    <AuthForm
      title="Wachtwoord vergeten"
      submit="Stuur me een link"
      done="Als er een account bestaat met dit e-mailadres, krijg je een mail met een link."
      onSubmit={async ({ email }) => {
        const { error } = await authClient.requestPasswordReset({
          email,
          redirectTo: "/wachtwoord-herstellen",
        });
        if (error) return errorMessage(error);
      }}
    >
      <Field label="E-mailadres" name="email" type="email" autoComplete="email" required />
    </AuthForm>
  );
}
