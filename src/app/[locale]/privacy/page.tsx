import { getLocale } from "next-intl/server";
import { pageTitle } from "@/i18n/page-title";
import { PrivacyEn } from "./privacy-en";
import { PrivacyNl } from "./privacy-nl";

export const generateMetadata = pageTitle("privacy");

export default async function PrivacyPage() {
  return (
    <div className="mx-auto max-w-2xl space-y-8 [&_ul]:list-disc [&_ul]:space-y-2 [&_ul]:pl-5">
      {(await getLocale()) === "nl" ? <PrivacyNl /> : <PrivacyEn />}
    </div>
  );
}
