import type { Metadata } from "next";
import { EmailAuthPage } from "@/components/auth/email-auth-page";

export const metadata: Metadata = { title: "Sign in | OPTCG Binder", robots: { index: false } };

export default async function LoginPage({ searchParams }: {
  searchParams: Promise<{ error?: string | string[] }>;
}) {
  const { error } = await searchParams;

  const errorMessage = error === "confirmation"
    ? "This confirmation link is invalid or expired. Try signing in or signing up again."
    : error === "confirmation_unavailable"
      ? "Email confirmation is temporarily unavailable. Try opening the link again in a moment."
      : error === "sign_in" || error === "sign_in_unavailable"
        ? "We couldn’t complete sign-in. Try again below."
        : undefined;

  return <EmailAuthPage errorMessage={errorMessage} mode="login" />;
}
