import { languageTags, type Locale } from "../i18n/locales.ts";

const MAX_CENTS = 100_00;

/** Whole cents from "5", "5,50" or "5.50"; null when it is not a price of at most 100 euros. */
export function parsePrice(text: string) {
  if (!/^\d{1,3}([.,]\d{1,2})?$/.test(text)) return null;
  const cents = Math.round(Number(text.replace(",", ".")) * 100);
  return cents <= MAX_CENTS ? cents : null;
}

/** Without cents when they are zero: € 5, € 5,50. */
export const formatPrice = (cents: number, locale: Locale) =>
  new Intl.NumberFormat(languageTags[locale], {
    style: "currency",
    currency: "EUR",
    trailingZeroDisplay: "stripIfInteger",
  }).format(cents / 100);

/** The value for the price field, which parsePrice reads back. */
export const toPriceInput = (cents: number, locale: Locale) =>
  new Intl.NumberFormat(languageTags[locale], {
    minimumFractionDigits: 2,
    trailingZeroDisplay: "stripIfInteger",
  }).format(cents / 100);
