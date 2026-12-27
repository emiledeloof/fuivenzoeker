import type { Metadata } from "next";
import { Message } from "@/components/form";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Aanmelden" };

export default async function LoginPage({ searchParams }: PageProps<"/aanmelden">) {
  const { bevestigd, error } = await searchParams; // set by the link in the confirmation mail
  return (
    <div className="space-y-6">
      {bevestigd && (
        <div className="mx-auto max-w-sm">
          {error ? (
            <Message error>Deze link werkt niet meer. Meld je aan, dan sturen we je een nieuwe.</Message>
          ) : (
            <Message>Je e-mailadres is bevestigd. Je kan je nu aanmelden.</Message>
          )}
        </div>
      )}
      <LoginForm />
    </div>
  );
}
