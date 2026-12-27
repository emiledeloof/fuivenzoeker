"use client";

import { useLocale, useTranslations } from "next-intl";
import { AuthForm, Field } from "@/components/form";
import { localePath } from "@/i18n/locales";
import { authClient, useAuthError } from "@/lib/auth-client";

export function ForgotForm() {
  const t = useTranslations("auth");
  const title = useTranslations("titles")("forgotPassword");
  const errorMessage = useAuthError();
  const locale = useLocale();
  return (
    <AuthForm
      title={title}
      submit={t("forgotSubmit")}
      done={t("forgotDone")}
      onSubmit={async ({ email }) => {
        const { error } = await authClient.requestPasswordReset({
          email,
          redirectTo: localePath(locale, "/wachtwoord-herstellen"),
        });
        if (error) return errorMessage(error);
      }}
    >
      <Field label={t("email")} name="email" type="email" autoComplete="email" required />
    </AuthForm>
  );
}
