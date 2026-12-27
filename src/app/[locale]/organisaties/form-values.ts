import { parseText } from "@/lib/validation";

/** Errors are keys of the "errors" messages. */
export function parseOrganisation(form: FormData) {
  const name = parseText(form.get("name"), 80);
  if (!name) return { error: "name" as const };
  const description = parseText(form.get("description"), 2000);
  if (description === null) return { error: "organisationDescription" as const };
  return { values: { name, description } };
}

/** The new file name, undefined when no image was chosen, null when it is not a usable image. */
export async function saveImage(value: unknown, save: (input: Buffer) => Promise<string | null>) {
  if (!(value instanceof File) || value.size === 0) return undefined;
  return save(Buffer.from(await value.arrayBuffer()));
}
