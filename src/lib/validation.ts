import { fromLocalInput } from "./dates.ts";
import { provinces } from "./provinces.ts";

/** Postgres throws on a malformed uuid, so check ids that come from a URL or a form. */
export const isUuid = (value: unknown): value is string =>
  typeof value === "string" && /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(value);

/** Can be empty, when the text has no letters or digits. */
export const slugify = (text: string) =>
  text
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .slice(0, 60)
    .replace(/^-|-$/g, "");

/** The trimmed text, or null when it is missing or too long. */
export function parseText(value: unknown, maxLength: number) {
  if (typeof value !== "string" || value.includes("\0")) return null; // Postgres cannot store \0
  const text = value.trim();
  return text.length <= maxLength ? text : null;
}

export function parseEvent(form: FormData) {
  const title = parseText(form.get("title"), 120);
  if (!title) return { error: "Vul een titel in van maximaal 120 tekens." };
  const description = parseText(form.get("description"), 5000);
  if (description === null) return { error: "Hou de beschrijving onder de 5000 tekens." };

  const startsAt = fromLocalInput(form.get("startsAt"));
  const endsAt = fromLocalInput(form.get("endsAt"));
  if (!startsAt || !endsAt) return { error: "Vul een geldig begin en einde in." };
  if (endsAt <= startsAt) return { error: "Het einde moet na het begin vallen." };

  const venue = parseText(form.get("venue"), 120);
  const address = parseText(form.get("address"), 200);
  const city = parseText(form.get("city"), 80);
  if (!venue || !address || !city) return { error: "Vul de zaal, het adres en de gemeente in." };
  const province = form.get("province");
  if (typeof province !== "string" || !Object.hasOwn(provinces, province)) {
    return { error: "Kies een provincie." };
  }

  const age = parseText(form.get("minimumAge"), 2);
  if (age === null || !/^([1-9]\d?)?$/.test(age)) {
    return { error: "Vul een minimumleeftijd in tussen 1 en 99, of laat het veld leeg." };
  }

  return {
    values: {
      title,
      description,
      startsAt,
      endsAt,
      venue,
      address,
      city,
      province: province as keyof typeof provinces,
      minimumAge: age ? Number(age) : null,
    },
  };
}
