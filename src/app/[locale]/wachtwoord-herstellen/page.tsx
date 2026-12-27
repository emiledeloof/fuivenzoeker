import { getTranslations } from "next-intl/server";
import { Link } from "@/components/link";
import { pageTitle } from "@/i18n/page-title";
import { ResetForm } from "./reset-form";

export const generateMetadata = pageTitle("newPassword");

export default async function ResetPage({ searchParams }: PageProps<"/[locale]/wachtwoord-herstellen">) {
  const { token } = await searchParams;
  if (typeof token === "string") return <ResetForm token={token} />;
  const t = await getTranslations("auth");
  return (
    <div className="mx-auto max-w-sm space-y-4">
      <h1>{t("linkBroken")}</h1>
      <Link href="/wachtwoord-vergeten" className="link">
        {t("newLink")}
      </Link>
    </div>
  );
}
