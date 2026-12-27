"use client";

import { AuthForm, Field } from "@/components/form";
import { authClient, errorMessage } from "@/lib/auth-client";

export function ResetForm({ token }: { token: string }) {
  return (
    <AuthForm
      title="Kies een nieuw wachtwoord"
      submit="Wachtwoord opslaan"
      onSubmit={async ({ password }) => {
        const { error } = await authClient.resetPassword({ newPassword: password, token });
        if (error) return errorMessage(error);
        // A full page load: client navigation keeps this form, password included, alive in the background.
        // eslint-disable-next-line @next/next/no-location-assign-relative-destination
        window.location.assign("/aanmelden");
      }}
    >
      <Field
        label="Nieuw wachtwoord"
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
