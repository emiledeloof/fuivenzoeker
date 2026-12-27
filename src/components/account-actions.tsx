"use client";

import { useLocale, useTranslations } from "next-intl";
import { startTransition, useActionState } from "react";
import { deleteAccount, type DeleteState } from "@/app/[locale]/instellingen/gegevens/actions";
import { localePath } from "@/i18n/locales";
import { authClient } from "@/lib/auth-client";
import { countUnsent, forgetScans } from "@/lib/unsent-scans";
import { Field, Message } from "./form";

export function AccountActions() {
  const t = useTranslations("settings");
  const locale = useLocale();
  const [state, remove, pending] = useActionState(
    async (previous: DeleteState, form: FormData): Promise<DeleteState> => {
      const result = await deleteAccount(previous, form);
      if (result.deleted) {
        forgetScans();
        await authClient.signOut().catch(() => {}); // only clears the cookie, the session is already gone
        // A full page load drops everything the router cached for this user.
        window.location.assign(localePath(locale, "/"));
      }
      return result;
    },
    {},
  );

  return (
    <div className="mx-auto mt-10 max-w-sm space-y-8 border-t-2 border-ink pt-8">
      <section className="space-y-2">
        <h2 className="text-xl font-extrabold">{t("data")}</h2>
        <p>{t("dataHint")}</p>
        <a
          href={localePath(locale, "/instellingen/gegevens")}
          download
          className="link inline-flex min-h-11 items-center"
        >
          {t("download")}
        </a>
      </section>
      <section className="space-y-4">
        <h2 className="text-xl font-extrabold">{t("deleteAccount")}</h2>
        <p>{t("deleteHint")}</p>
        <form
          onSubmit={(event) => {
            event.preventDefault();
            const count = countUnsent();
            if (count && !window.confirm(t("unsentScans", { count }))) return;
            const form = new FormData(event.currentTarget);
            startTransition(() => remove(form));
          }}
          className="space-y-4"
        >
          <Field
            label={t("yourPassword")}
            name="password"
            type="password"
            autoComplete="current-password"
            maxLength={128}
            required
          />
          {state.error && <Message error>{state.error}</Message>}
          <button className="button w-full bg-stamp hover:bg-stamp/85" disabled={pending || state.deleted}>
            {t("deleteAccount")}
          </button>
        </form>
      </section>
    </div>
  );
}
