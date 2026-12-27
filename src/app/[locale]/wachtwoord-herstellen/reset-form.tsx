"use client";

import { useLocale, useTranslations } from "next-intl";
import { AuthForm, Field } from "@/components/form";
import { localePath } from "@/i18n/locales";
import { authClient, useAuthError } from "@/lib/auth-client";

export function ResetForm({ token }: { token: string }) {
  const t = useTranslations("auth");
  const label = useTranslations("titles")("newPassword");
  const errorMessage = useAuthError();
  const locale = useLocale();
  return (
    <AuthForm
      title={t("resetTitle")}
      submit={t("resetSubmit")}
      onSubmit={async ({ password }) => {
        const { error } = await authClient.resetPassword({ newPassword: password, token });
        if (error) return errorMessage(error);
        // A full page load: client navigation keeps this form, password included, alive in the background.
        window.location.assign(localePath(locale, "/aanmelden"));
      }}
    >
      <Field
        label={label}
        name="password"
        type="password"
        autoComplete="new-password"
        minLength={8}
        maxLength={128}
        hint={t("passwordHint")}
        required
      />
    </AuthForm>
  );
}
