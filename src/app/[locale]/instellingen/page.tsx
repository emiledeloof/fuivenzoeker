import { AccountActions } from "@/components/account-actions";
import { pageTitle } from "@/i18n/page-title";
import { requireUser } from "@/lib/auth";
import { SettingsForm } from "./settings-form";

export const generateMetadata = pageTitle("settings");

export default async function SettingsPage() {
  const { name, image, isPublic } = await requireUser();
  return (
    <>
      <SettingsForm name={name} image={image} isPublic={isPublic} />
      <AccountActions />
    </>
  );
}
