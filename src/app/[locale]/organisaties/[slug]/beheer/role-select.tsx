import { useTranslations } from "next-intl";
import { memberRole } from "@/db/schema";

type Props = { label: string; defaultValue: (typeof memberRole.enumValues)[number] };

export function RoleSelect({ label, defaultValue }: Props) {
  const t = useTranslations("roles");
  return (
    <select name="role" aria-label={label} defaultValue={defaultValue} className="input">
      {memberRole.enumValues.map((role) => (
        <option key={role} value={role}>
          {t(role)}
        </option>
      ))}
    </select>
  );
}
