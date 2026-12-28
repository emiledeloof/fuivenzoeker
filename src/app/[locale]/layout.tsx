import type { Metadata } from "next";
import { NextIntlClientProvider } from "next-intl";
import { getLocale, getTranslations } from "next-intl/server";
import { Archivo } from "next/font/google";
import { Suspense } from "react";
import { LanguageSwitch } from "@/components/language-switch";
import { Link } from "@/components/link";
import { UserMenu } from "@/components/user-menu";
import { languageTags, locales } from "@/i18n/locales";
import "../globals.css";

const archivo = Archivo({ variable: "--font-archivo", subsets: ["latin"], axes: ["wdth"] });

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
    <html lang={languageTags[locale]} className={`${archivo.variable} antialiased`}>
      <body className="flex min-h-dvh flex-col">
        <NextIntlClientProvider>
          <header className="brand">
            <nav className="mx-auto flex min-h-16 max-w-6xl flex-wrap items-center justify-between gap-x-4 px-4">
              <Link href="/" className="text-3xl font-extrabold font-stretch-75%">
                Fuivenzoeker
              </Link>
              <Suspense>
                <UserMenu />
              </Suspense>
            </nav>
          </header>
          <main className="mx-auto w-full max-w-6xl grow px-4 py-10">{children}</main>
          <footer className="border-t border-ink/15">
            <div className="mx-auto flex max-w-6xl flex-wrap gap-x-6 px-4 py-4 text-sm">
              <Link href="/organisaties" className="link inline-flex min-h-11 items-center">
                {t("organise")}
              </Link>
              <Link href="/privacy" className="link inline-flex min-h-11 items-center">
                {title("privacy")}
              </Link>
              <LanguageSwitch />
            </div>
          </footer>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
