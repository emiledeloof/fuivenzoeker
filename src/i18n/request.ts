import { headers } from "next/headers";
import { locale as routeLocale } from "next/root-params";
import { getRequestConfig } from "next-intl/server";
import en from "@/messages/en";
import nl from "@/messages/nl";
import { defaultLocale, isLocale, LOCALE_HEADER } from "./locales";

const messages = { nl, en: en as unknown as typeof nl };

function currentLocale() {
  try {
    return routeLocale();
  } catch {
    // Server actions and route handlers have no root params.
    return headers().then((list) => list.get(LOCALE_HEADER));
  }
}

/** `locale` is only given for a text in someone else's language, such as a mail. */
export default getRequestConfig(async ({ locale }) => {
  const found = locale ?? (await currentLocale());
  const chosen = isLocale(found) ? found : defaultLocale;
  return { locale: chosen, messages: messages[chosen], timeZone: "Europe/Brussels" };
});
