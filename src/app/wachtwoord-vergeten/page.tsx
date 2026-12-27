import type { Metadata } from "next";
import { ForgotForm } from "./forgot-form";

export const metadata: Metadata = { title: "Wachtwoord vergeten" };

export default function ForgotPage() {
  return <ForgotForm />;
}
