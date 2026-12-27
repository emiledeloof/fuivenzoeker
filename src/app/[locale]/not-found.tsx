import { useTranslations } from "next-intl";
import { Link } from "@/components/link";

export default function NotFound() {
  const t = useTranslations("site");
  return (
    <div className="space-y-4">
      <h1>{t("notFound")}</h1>
      <Link href="/" className="link">
        {t("home")}
      </Link>
    </div>
  );
}
