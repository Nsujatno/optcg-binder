import type { Metadata } from "next";
import { EmailAuthPage } from "@/components/auth/email-auth-page";

export const metadata: Metadata = { title: "Create an account | OPTCG Binder", robots: { index: false } };

export default function SignupPage() {
  return <EmailAuthPage mode="signup" />;
}
