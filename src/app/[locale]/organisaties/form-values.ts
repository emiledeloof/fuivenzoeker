import { parseName } from "@/lib/profile";
import { withinLimit } from "@/lib/rate-limit";
import { deleteUploads } from "@/lib/uploads";
import { parseText } from "@/lib/validation";

/** Errors are keys of the "errors" messages. */
export function parseOrganisation(form: FormData) {
  const name = parseName(form.get("name"));
  if (!name) return { error: "name" as const };
  const description = parseText(form.get("description"), 2000);
  if (description === null) return { error: "organisationDescription" as const };
  return { values: { name, description } };
}

type SavedImage = { image?: string | null; error?: "tooManyImages" | "image" };

/**
 * The file name of the new image, null when the current one has to go, or the key of the error to show.
 * None of these when nothing was chosen: undefined keeps the current value in the database.
 */
export async function saveImage(
  form: FormData,
  field: "photo" | "logo" | "poster",
  save: (input: Buffer) => Promise<string | null>,
  userId: string,
): Promise<SavedImage> {
  const value = form.get(field);
  if (!(value instanceof File) || value.size === 0) return form.has(`remove-${field}`) ? { image: null } : {};
  if (!(await withinLimit(`image:${userId}`, 20, 3600))) {
    return { error: "tooManyImages" };
  }
  const image = await save(Buffer.from(await value.arrayBuffer()));
  return image ? { image } : { error: "image" };
}

/** Runs the change that stores a new image. When that fails, nothing mentions the file, so it goes again. */
export async function storeImage<T>(image: string | null | undefined, change: () => Promise<T>) {
  try {
    return await change();
  } catch (error) {
    await deleteUploads(image);
    throw error;
  }
}
