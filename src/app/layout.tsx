import type { Metadata } from "next";
import { Bricolage_Grotesque } from "next/font/google";
import Link from "next/link";
import { Suspense } from "react";
import { UserMenu } from "@/components/user-menu";
import "./globals.css";

const bricolage = Bricolage_Grotesque({ variable: "--font-bricolage", subsets: ["latin"] });

export const metadata: Metadata = {
  title: { default: "Fuivenzoeker", template: "%s | Fuivenzoeker" },
  description: "Vind fuiven van jeugdverenigingen in je buurt.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="nl-BE" className={`${bricolage.variable} antialiased`}>
      <body>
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
            Organiseer een fuif
          </Link>
          <Link href="/privacy" className="link inline-flex min-h-11 items-center">
            Privacy
          </Link>
        </footer>
      </body>
    </html>
  );
}
