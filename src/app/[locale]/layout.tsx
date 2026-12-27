import type { Metadata } from "next";
import { NextIntlClientProvider } from "next-intl";
import { getLocale, getTranslations } from "next-intl/server";
import { Bricolage_Grotesque } from "next/font/google";
import { Suspense } from "react";
import { LanguageSwitch } from "@/components/language-switch";
import { Link } from "@/components/link";
import { UserMenu } from "@/components/user-menu";
import { languageTags, locales } from "@/i18n/locales";
import "../globals.css";

const bricolage = Bricolage_Grotesque({ variable: "--font-bricolage", subsets: ["latin"] });

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("site");
  return {
    title: { default: "Fuivenzoeker", template: "%s | Fuivenzoeker" },
    description: t("description"),
  };
}

export const generateStaticParams = () => locales.map((locale) => ({ locale }));

export default async function RootLayout({ children }: LayoutProps<"/[locale]">) {
  const [locale, t, title] = await Promise.all([getLocale(), getTranslations("site"), getTranslations("titles")]);
  return (
    <html lang={languageTags[locale]} className={`${bricolage.variable} antialiased`}>
      <body>
        <NextIntlClientProvider>
          <header className="border-b-2 border-ink bg-flyer">
            <nav className="mx-auto flex min-h-16 max-w-4xl flex-wrap items-center justify-between gap-x-4 px-4">
              <Link href="/" className="text-xl font-extrabold tracking-tight">
                Fuivenzoeker
              </Link>
              <Suspense>
                <UserMenu />
              </Suspense>
            </nav>
          </header>
          <main className="mx-auto max-w-4xl px-4 py-10">{children}</main>
          <footer className="mx-auto flex max-w-4xl flex-wrap gap-x-6 px-4 pb-6 text-sm">
            <Link href="/organisaties" className="link inline-flex min-h-11 items-center">
              {t("organise")}
            </Link>
            <Link href="/privacy" className="link inline-flex min-h-11 items-center">
              {title("privacy")}
            </Link>
            <LanguageSwitch />
          </footer>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
