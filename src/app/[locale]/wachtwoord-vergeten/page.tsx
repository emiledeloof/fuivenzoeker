import { pageTitle } from "@/i18n/page-title";
import { ForgotForm } from "./forgot-form";

export const generateMetadata = pageTitle("forgotPassword");

export default function ForgotPage() {
  return <ForgotForm />;
}
