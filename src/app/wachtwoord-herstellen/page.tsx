import type { Metadata } from "next";
import Link from "next/link";
import { ResetForm } from "./reset-form";

export const metadata: Metadata = { title: "Nieuw wachtwoord" };

export default async function ResetPage({ searchParams }: PageProps<"/wachtwoord-herstellen">) {
  const { token } = await searchParams;
  if (typeof token === "string") return <ResetForm token={token} />;
  return (
    <div className="mx-auto max-w-sm space-y-4">
      <h1>Deze link werkt niet meer</h1>
      <Link href="/wachtwoord-vergeten" className="link">
        Vraag een nieuwe link aan
      </Link>
    </div>
  );
}
