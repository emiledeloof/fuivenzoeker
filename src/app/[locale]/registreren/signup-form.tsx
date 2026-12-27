"use client";

import { useLocale, useTranslations } from "next-intl";
import { AuthForm, Field } from "@/components/form";
import { Link } from "@/components/link";
import { localePath } from "@/i18n/locales";
import { authClient, useAuthError } from "@/lib/auth-client";

export function SignupForm() {
  const t = useTranslations("auth");
  const submit = useTranslations("titles")("signUp");
  const errorMessage = useAuthError();
  const locale = useLocale();
  return (
    <AuthForm
      title={t("signUpTitle")}
      submit={submit}
      done={t("signUpDone")}
      onSubmit={async ({ name, username, email, password }) => {
        const { error } = await authClient.signUp.email({
          name,
          username,
          email,
          password,
          locale,
          callbackURL: localePath(locale, "/"),
        });
        if (error) return errorMessage(error);
      }}
      footer={
        <p>
          {t.rich("haveAccount", {
            link: (text) => (
              <Link href="/aanmelden" className="link">
                {text}
              </Link>
            ),
          })}
        </p>
      }
    >
      <Field label={t("name")} name="name" autoComplete="name" maxLength={80} required />
      <Field
        label={t("username")}
        name="username"
        autoComplete="username"
        autoCapitalize="none"
        minLength={3}
        maxLength={30}
        hint={t("usernameHint")}
        required
      />
      <Field label={t("email")} name="email" type="email" autoComplete="email" required />
      <Field
        label={t("password")}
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
