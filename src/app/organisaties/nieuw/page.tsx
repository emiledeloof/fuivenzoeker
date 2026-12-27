import type { Metadata } from "next";
import { ActionForm } from "@/components/action-form";
import { requireUser } from "@/lib/auth";
import { createOrganisation } from "../actions";
import { OrganisationFields } from "../organisation-fields";

export const metadata: Metadata = { title: "Nieuwe organisatie" };

export default async function NewOrganisationPage() {
  await requireUser();
  return (
    <div className="mx-auto max-w-sm space-y-8">
      <h1>Nieuwe organisatie</h1>
      <ActionForm action={createOrganisation} className="space-y-5">
        <OrganisationFields />
        <button className="button w-full">Organisatie maken</button>
      </ActionForm>
    </div>
  );
}
