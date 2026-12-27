import { pageTitle } from "@/i18n/page-title";
import { SignupForm } from "./signup-form";

export const generateMetadata = pageTitle("signUp");

export default function SignupPage() {
  return <SignupForm />;
}
