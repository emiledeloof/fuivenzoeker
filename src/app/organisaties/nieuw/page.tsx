import type { Metadata } from "next";
import { ActionForm } from "@/components/action-form";
import { Field } from "@/components/form";
import { requireUser } from "@/lib/auth";
import { createOrganisation } from "../actions";
import { OrganisationFields } from "../organisation-fields";

export const metadata: Metadata = { title: "Nieuwe organisatie" };

export default async function NewOrganisationPage() {
  await requireUser();
  return (
    <div className="mx-auto max-w-sm space-y-8">
      <h1>Nieuwe organisatie</h1>
      <p>
        Een moderator bekijkt elke nieuwe organisatie één keer. Daarna kunnen jullie fuiven publiceren en tickets
        aanbieden.
      </p>
      <ActionForm action={createOrganisation} className="space-y-5">
        <OrganisationFields />
        <Field
          label="Hoe kan een moderator nagaan wie jullie zijn?"
          name="proof"
          maxLength={200}
          hint="Bijvoorbeeld jullie website, een pagina op sociale media, of parochie en gemeente. Enkel moderatoren en de beheerders van de organisatie zien dit."
          required
        />
        <button className="button w-full">Organisatie maken</button>
      </ActionForm>
    </div>
  );
}
