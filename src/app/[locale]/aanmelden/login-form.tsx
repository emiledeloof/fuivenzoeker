"use client";

import { useLocale, useTranslations } from "next-intl";
import { AuthForm, Field } from "@/components/form";
import { Link } from "@/components/link";
import { localePath } from "@/i18n/locales";
import { authClient, useAuthError } from "@/lib/auth-client";

export function LoginForm({ token }: { token?: string }) {
  const t = useTranslations("auth");
  const title = useTranslations("titles")("signIn");
  const errorMessage = useAuthError();
  const home = localePath(useLocale(), "/");
  return (
    <AuthForm
      title={title}
      submit={title}
      onSubmit={async ({ email, password }) => {
        const { error } = await authClient.signIn.email({ email, password, callbackURL: home, ...{ token } });
        if (error) return errorMessage(error);
        // A full page load: client navigation keeps this form, password included, alive in the background.
        window.location.assign(home);
      }}
      footer={
        <p className="flex justify-between gap-4">
          <Link href="/registreren" className="link">
            {t("signUpLink")}
          </Link>
          <Link href="/wachtwoord-vergeten" className="link">
            {t("forgotLink")}
          </Link>
        </p>
      }
    >
      <Field label={t("email")} name="email" type="email" autoComplete="email" required />
      <Field label={t("password")} name="password" type="password" autoComplete="current-password" required />
    </AuthForm>
  );
}
