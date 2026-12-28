"use client";

import { useLocale, useTranslations } from "next-intl";
import { startTransition, useActionState } from "react";
import { Avatar } from "@/components/avatar";
import { Field, Message, RemoveImage } from "@/components/form";
import { localePath } from "@/i18n/locales";
import { authClient } from "@/lib/auth-client";
import { countUnsent, forgetScans } from "@/lib/unsent-scans";
import { saveProfile, type SaveState } from "./actions";

const MAX_PHOTO_BYTES = 9 * 1024 * 1024; // just under the server action limit in next.config.ts

type Props = { name: string; image?: string | null; isPublic: boolean };

export function SettingsForm({ name, image, isPublic }: Props) {
  const t = useTranslations("settings");
  const title = useTranslations("titles")("settings");
  const home = localePath(useLocale(), "/");
  const [state, save, pending] = useActionState(async (previous: SaveState, form: FormData): Promise<SaveState> => {
    const photo = form.get("photo");
    if (photo instanceof File && photo.size > MAX_PHOTO_BYTES) {
      return { error: t("photoTooLarge") };
    }
    return saveProfile(previous, form);
  }, {});

  return (
    <div className="mx-auto max-w-sm space-y-8">
      <h1>{title}</h1>
      <form
        // onSubmit instead of action: React resets a form after its action, which would undo the input on an error.
        onSubmit={(event) => {
          event.preventDefault();
          const form = new FormData(event.currentTarget);
          startTransition(() => save(form));
        }}
        className="space-y-5"
      >
        <div className="flex items-center gap-4">
          <Avatar name={name} image={image} className="size-20 text-3xl" />
          <Field
            label={t("photo")}
            name="photo"
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="w-full text-sm"
          />
        </div>
        {image && <RemoveImage field="photo" label={t("removePhoto")} />}
        <Field label={t("name")} name="name" defaultValue={name} autoComplete="name" maxLength={80} required />
        <label className="flex items-start gap-3">
          <input
            type="checkbox"
            name="isPublic"
            defaultChecked={isPublic}
            className="mt-1 size-5 shrink-0 accent-brand"
          />
          <span>
            <span className="block font-semibold">{t("public")}</span>
            <span className="text-sm">{t("publicHint")}</span>
          </span>
        </label>
        {state.error && <Message error>{state.error}</Message>}
        {state.saved && !pending && <Message>{t("saved")}</Message>}
        <button className="button w-full" disabled={pending}>
          {t("save")}
        </button>
      </form>
      <button
        className="link min-h-11 cursor-pointer"
        onClick={async () => {
          const count = countUnsent();
          if (count && !window.confirm(t("unsentScans", { count }))) return;
          const { error } = await authClient.signOut();
          if (!error) forgetScans();
          // A full page load drops everything the router cached for this user.
          window.location.assign(home);
        }}
      >
        {t("signOut")}
      </button>
    </div>
  );
}
