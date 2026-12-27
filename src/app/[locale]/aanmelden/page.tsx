import { getTranslations } from "next-intl/server";
import { Message } from "@/components/form";
import { pageTitle } from "@/i18n/page-title";
import { LoginForm } from "./login-form";

export const generateMetadata = pageTitle("signIn");

export default async function LoginPage({ searchParams }: PageProps<"/[locale]/aanmelden">) {
  const { bevestigd, error } = await searchParams; // set by the link in the confirmation mail
  const t = await getTranslations("auth");
  return (
    <div className="space-y-6">
      {bevestigd && (
        <div className="mx-auto max-w-sm">
          {error ? (
            <Message error>{t("notConfirmed")}</Message>
          ) : (
            <Message>{t("confirmed")}</Message>
          )}
        </div>
      )}
      <LoginForm />
    </div>
  );
}
