import { Field } from "@/components/form";

export function OrganisationFields({ name, description }: { name?: string; description?: string }) {
  return (
    <>
      <Field label="Naam" name="name" defaultValue={name} maxLength={80} required />
      <label className="block space-y-1">
        <span className="font-semibold">Beschrijving</span>
        <textarea name="description" defaultValue={description} maxLength={2000} rows={5} className="input py-2" />
      </label>
      <Field
        label="Logo"
        name="logo"
        type="file"
        accept="image/jpeg,image/png,image/webp"
        className="min-h-11 w-full text-sm"
        hint="Een vierkante afbeelding werkt het best."
      />
    </>
  );
}
