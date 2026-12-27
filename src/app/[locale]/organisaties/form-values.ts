import { parseName } from "@/lib/profile";
import { withinLimit } from "@/lib/rate-limit";
import { parseText } from "@/lib/validation";

/** Errors are keys of the "errors" messages. */
export function parseOrganisation(form: FormData) {
  const name = parseName(form.get("name"));
  if (!name) return { error: "name" as const };
  const description = parseText(form.get("description"), 2000);
  if (description === null) return { error: "organisationDescription" as const };
  return { values: { name, description } };
}

type SavedImage = { image?: string; error?: "tooManyImages" | "image" };

/** The file name of the new image, or the key of the error to show; neither when no image was chosen. */
export async function saveImage(
  value: unknown,
  save: (input: Buffer) => Promise<string | null>,
  userId: string,
): Promise<SavedImage> {
  if (!(value instanceof File) || value.size === 0) return {};
  if (!(await withinLimit(`image:${userId}`, 20, 3600))) {
    return { error: "tooManyImages" };
  }
  const image = await save(Buffer.from(await value.arrayBuffer()));
  return image ? { image } : { error: "image" };
}
