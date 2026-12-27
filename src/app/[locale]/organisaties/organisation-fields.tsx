import { useTranslations } from "next-intl";
import { Field, RemoveImage } from "@/components/form";

type Props = { name?: string; description?: string; hasLogo?: boolean };

export function OrganisationFields({ name, description, hasLogo }: Props) {
  const t = useTranslations("organisations");
  return (
    <>
      <Field label={t("name")} name="name" defaultValue={name} maxLength={80} required />
      <label className="block space-y-1">
        <span className="font-semibold">{t("description")}</span>
        <textarea name="description" defaultValue={description} maxLength={2000} rows={5} className="input py-2" />
      </label>
      <Field
        label={t("logo")}
        name="logo"
        type="file"
        accept="image/jpeg,image/png,image/webp"
        className="min-h-11 w-full text-sm"
        hint={t("logoHint")}
      />
      {hasLogo && <RemoveImage field="logo" label={t("removeLogo")} />}
    </>
  );
}
