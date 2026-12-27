import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import type nl from "@/messages/nl";

/** The generateMetadata of a page with a fixed title. */
export const pageTitle = (title: keyof typeof nl.titles, metadata?: Metadata) => async (): Promise<Metadata> => ({
  ...metadata,
  title: (await getTranslations("titles"))(title),
});
