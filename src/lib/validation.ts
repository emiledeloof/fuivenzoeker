import { province as provinces } from "../db/schema.ts";
import { fromLocalInput } from "./dates.ts";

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

/** Errors are keys of the "errors" messages. */
export function parseEvent(form: FormData) {
  const title = parseText(form.get("title"), 120);
  if (!title) return { error: "eventTitle" as const };
  const description = parseText(form.get("description"), 5000);
  if (description === null) return { error: "eventDescription" as const };

  const startsAt = fromLocalInput(form.get("startsAt"));
  const endsAt = fromLocalInput(form.get("endsAt"));
  if (!startsAt || !endsAt) return { error: "eventTimes" as const };
  if (endsAt <= startsAt) return { error: "eventOrder" as const };

  const venue = parseText(form.get("venue"), 120);
  const address = parseText(form.get("address"), 200);
  const city = parseText(form.get("city"), 80);
  if (!venue || !address || !city) return { error: "eventPlace" as const };
  const province = provinces.enumValues.find((value) => value === form.get("province"));
  if (!province) return { error: "eventProvince" as const };

  const age = parseText(form.get("minimumAge"), 2);
  if (age === null || !/^([1-9]\d?)?$/.test(age)) {
    return { error: "eventAge" as const };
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
      province,
      minimumAge: age ? Number(age) : null,
    },
  };
}
