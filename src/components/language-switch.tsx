"use client";

import { useLocale } from "next-intl";
import { localePath } from "@/i18n/locales";
import { ActionButton } from "./action-button";
import { saveLocale } from "./language-switch-actions";

const names = { nl: "Nederlands", en: "English" };

export function LanguageSwitch() {
  const other = useLocale() === "nl" ? "en" : "nl";
  return (
    <ActionButton
      className="link inline-flex min-h-11 cursor-pointer items-center"
      action={async () => {
        await saveLocale(other);
        const { pathname, search, hash } = window.location;
        // A full page load: the router keeps pages in the old language.
        window.location.assign(localePath(other, pathname + search + hash));
        return undefined;
      }}
    >
      <span lang={other}>{names[other]}</span>
    </ActionButton>
  );
}
