import { inferAdditionalFields, usernameClient } from "better-auth/client/plugins";
import { createAuthClient } from "better-auth/react";
import { useTranslations } from "next-intl";

export const authClient = createAuthClient({
  plugins: [usernameClient(), inferAdditionalFields({ user: { locale: { type: "string" } } })],
});

/** Turns an error of Better Auth into text. */
export function useAuthError() {
  const t = useTranslations("authErrors");
  return ({ code, status }: { code?: string; status: number }) => {
    if (status === 429) return t("tooManyAttempts");
    const key = (code ?? "") as Parameters<typeof t>[0];
    return t.has(key) ? t(key) : t("other");
  };
}
