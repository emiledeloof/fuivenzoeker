"use client";

import NextLink from "next/link";
import { useLocale } from "next-intl";
import type { ComponentProps } from "react";
import { localePath } from "@/i18n/locales";

/** A link to one of our pages, in the current language. */
export function Link({ href, ...props }: ComponentProps<typeof NextLink> & { href: string }) {
  return <NextLink href={localePath(useLocale(), href)} {...props} />;
}
