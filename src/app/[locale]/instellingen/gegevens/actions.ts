"use server";

import { APIError } from "better-auth/api";
import { getTranslations } from "next-intl/server";
import { headers } from "next/headers";
import { deleteUser } from "@/lib/account";
import { auth, requireUser } from "@/lib/auth";
import { withinLimit } from "@/lib/rate-limit";

export type DeleteState = { error?: string; deleted?: boolean };

export async function deleteAccount(_previous: DeleteState, form: FormData): Promise<DeleteState> {
  const { id } = await requireUser();
  const t = await getTranslations("errors");
  if (!(await withinLimit(`delete-account:${id}`, 5, 900))) {
    return { error: t("tooManyDeletions") };
  }

  const password = form.get("password");
  if (typeof password !== "string" || !password || password.length > 128) {
    return { error: t("password") };
  }
  try {
    await auth.api.verifyPassword({ body: { password }, headers: await headers() });
  } catch (error) {
    if (error instanceof APIError && error.body?.code === "INVALID_PASSWORD") {
      return { error: t("password") };
    }
    throw error;
  }

  const orphaned = await deleteUser(id);
  if (orphaned.length) {
    return { error: t("youAreOnlyAdmin", { names: orphaned.join(", ") }) };
  }
  return { deleted: true };
}
