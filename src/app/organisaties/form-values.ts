import { BAD_NAME, parseName } from "@/lib/profile";
import { withinLimit } from "@/lib/rate-limit";
import { parseText } from "@/lib/validation";

export function parseOrganisation(form: FormData) {
  const name = parseName(form.get("name"));
  if (!name) return { error: BAD_NAME };
  const description = parseText(form.get("description"), 2000);
  if (description === null) return { error: "Hou de beschrijving onder de 2000 tekens." };
  return { values: { name, description } };
}

type SavedImage = { image?: string; error?: string };

/** The file name of the new image, or the error to show; neither when no image was chosen. */
export async function saveImage(
  value: unknown,
  save: (input: Buffer) => Promise<string | null>,
  userId: string,
): Promise<SavedImage> {
  if (!(value instanceof File) || value.size === 0) return {};
  if (!(await withinLimit(`image:${userId}`, 20, 3600))) {
    return { error: "Je hebt net al veel afbeeldingen opgeladen. Probeer het later opnieuw." };
  }
  const image = await save(Buffer.from(await value.arrayBuffer()));
  return image ? { image } : { error: "Deze afbeelding kunnen we niet lezen. Kies een JPG, PNG of WebP." };
}
