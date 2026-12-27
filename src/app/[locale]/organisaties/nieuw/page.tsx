import { getTranslations } from "next-intl/server";
import { ActionForm } from "@/components/action-form";
import { pageTitle } from "@/i18n/page-title";
import { requireUser } from "@/lib/auth";
import { createOrganisation } from "../actions";
import { OrganisationFields } from "../organisation-fields";

export const generateMetadata = pageTitle("newOrganisation");

export default async function NewOrganisationPage() {
  await requireUser();
  const [t, title] = await Promise.all([getTranslations("organisations"), getTranslations("titles")]);
  return (
    <div className="mx-auto max-w-sm space-y-8">
      <h1>{title("newOrganisation")}</h1>
      <ActionForm action={createOrganisation} className="space-y-5">
        <OrganisationFields />
        <button className="button w-full">{t("create")}</button>
      </ActionForm>
    </div>
  );
}
