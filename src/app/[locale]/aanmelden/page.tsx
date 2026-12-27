import { pageTitle } from "@/i18n/page-title";
import { LoginForm } from "./login-form";

export const generateMetadata = pageTitle("signIn");

export default function LoginPage() {
  return <LoginForm />;
}
