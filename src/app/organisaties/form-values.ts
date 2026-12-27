import { parseText } from "@/lib/validation";

export const BAD_IMAGE = "Deze afbeelding kunnen we niet lezen. Kies een JPG, PNG of WebP.";

export function parseOrganisation(form: FormData) {
  const name = parseText(form.get("name"), 80);
  if (!name) return { error: "Vul een naam in van maximaal 80 tekens." };
  const description = parseText(form.get("description"), 2000);
  if (description === null) return { error: "Hou de beschrijving onder de 2000 tekens." };
  return { values: { name, description } };
}

/** The new file name, undefined when no image was chosen, null when it is not a usable image. */
export async function saveImage(value: unknown, save: (input: Buffer) => Promise<string | null>) {
  if (!(value instanceof File) || value.size === 0) return undefined;
  return save(Buffer.from(await value.arrayBuffer()));
}
