import { createTranslator } from "next-intl";
import en from "@/messages/en";
import nl from "@/messages/nl";
import type { Locale } from "./locales";

export const messages = { nl, en: en as unknown as typeof nl };

/** For mails: getTranslations only works inside the App Router, and some are written by src/lib/jobs.ts. */
export const translator = <Namespace extends "mail" | "eventChange">(locale: Locale, namespace: Namespace) =>
  createTranslator({ locale, messages: messages[locale], namespace });
