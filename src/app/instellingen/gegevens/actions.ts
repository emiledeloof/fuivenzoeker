"use server";

import { APIError } from "better-auth/api";
import { headers } from "next/headers";
import { deleteUser } from "@/lib/account";
import { auth, requireUser } from "@/lib/auth";
import { withinLimit } from "@/lib/rate-limit";

export type DeleteState = { error?: string; deleted?: boolean };

export async function deleteAccount(_previous: DeleteState, form: FormData): Promise<DeleteState> {
  const { id } = await requireUser();
  if (!(await withinLimit(`delete-account:${id}`, 5, 900))) {
    return { error: "Te veel pogingen. Probeer het over een kwartier opnieuw." };
  }

  const password = form.get("password");
  if (typeof password !== "string" || !password || password.length > 128) {
    return { error: "Je wachtwoord klopt niet." };
  }
  try {
    await auth.api.verifyPassword({ body: { password }, headers: await headers() });
  } catch (error) {
    if (error instanceof APIError && error.body?.code === "INVALID_PASSWORD") {
      return { error: "Je wachtwoord klopt niet." };
    }
    throw error;
  }

  const orphaned = await deleteUser(id);
  if (orphaned.length) {
    return {
      error: `Je bent de enige beheerder van ${orphaned.join(", ")}. Maak eerst iemand anders beheerder of verwijder de organisatie.`,
    };
  }
  return { deleted: true };
}
