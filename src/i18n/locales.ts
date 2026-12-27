export const locales = ["nl", "en"] as const;
export type Locale = (typeof locales)[number];
export const defaultLocale = "nl";

export const languageTags: Record<Locale, string> = { nl: "nl-BE", en: "en-GB" };

/** Holds the language someone chose with the switch; without it the browser decides. */
export const LOCALE_COOKIE = "locale";
/** Set by proxy.ts for server actions and route handlers, which cannot read it from the address themselves. */
export const LOCALE_HEADER = "x-locale";

export const isLocale = (value: unknown): value is Locale => locales.includes(value as Locale);

/** The address of a page in a language, whatever language `path` is in. Dutch has no prefix. */
export function localePath(locale: Locale, path: string) {
  // One slash at the start: a browser reads "//host" as another site.
  const bare = path.replace(/^\/(nl|en)(?=[/?#]|$)/, "").replace(/^[/\\]*/, "/");
  return locale === defaultLocale ? bare : `/${locale}${bare.replace(/^\/(?=[?#]|$)/, "")}`;
}

/** The first of our languages in an Accept-Language header, by preference. */
export function preferredLocale(acceptLanguage: string | null): Locale {
  const wanted = (acceptLanguage ?? "")
    .split(",")
    .map((part) => {
      const [tag, ...params] = part.trim().toLowerCase().split(";");
      const q = params.find((param) => param.trim().startsWith("q="));
      return { language: tag.split("-")[0], weight: q ? Number(q.trim().slice(2)) : 1 };
    })
    .filter(({ language, weight }) => isLocale(language) && weight > 0)
    .sort((a, b) => b.weight - a.weight);
  return (wanted[0]?.language as Locale | undefined) ?? defaultLocale;
}
