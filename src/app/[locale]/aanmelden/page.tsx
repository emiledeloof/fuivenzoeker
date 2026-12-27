import { getTranslations } from "next-intl/server";
import { Message } from "@/components/form";
import { pageTitle } from "@/i18n/page-title";
import { LoginForm } from "./login-form";

export const generateMetadata = pageTitle("signIn");

export default async function LoginPage({ searchParams }: PageProps<"/[locale]/aanmelden">) {
  const { bevestig: token } = await searchParams; // set by the link in the confirmation mail
  const t = await getTranslations("auth");
  return (
    <div className="space-y-6">
      {token && (
        <div className="mx-auto max-w-sm">
          <Message>{t("confirm")}</Message>
        </div>
      )}
      <LoginForm token={typeof token === "string" ? token : undefined} />
    </div>
  );
}
