import type { Metadata } from "next";
import { AccountActions } from "@/components/account-actions";
import { requireUser } from "@/lib/auth";
import { SettingsForm } from "./settings-form";

export const metadata: Metadata = { title: "Instellingen" };

export default async function SettingsPage() {
  const { name, image, isPublic } = await requireUser();
  return (
    <>
      <SettingsForm name={name} image={image} isPublic={isPublic} />
      <AccountActions />
    </>
  );
}
