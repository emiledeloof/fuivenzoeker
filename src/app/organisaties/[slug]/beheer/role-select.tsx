import { roles } from "../../labels";

export function RoleSelect({ label, defaultValue }: { label: string; defaultValue: keyof typeof roles }) {
  return (
    <select name="role" aria-label={label} defaultValue={defaultValue} className="input">
      {Object.entries(roles).map(([role, text]) => (
        <option key={role} value={role}>
          {text}
        </option>
      ))}
    </select>
  );
}
