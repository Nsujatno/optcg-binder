"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { captureAnalytics } from "@/lib/analytics";
import { rememberAuthAnalytics } from "@/lib/auth-analytics";
import { getSupabaseBrowserClient } from "@/lib/supabase/browser";
import { supabasePublishableKey, supabaseUrl } from "@/lib/supabase/config";
import styles from "./email-auth-page.module.css";

const minimumPasswordLength = 6;
const authSubmissionOptions = { transport: "sendBeacon", send_instantly: true } as const;

type AuthMessage = { kind: "error" | "status"; text: string };

export function EmailAuthPage({
  mode,
  errorMessage,
}: {
  mode: "login" | "signup";
  errorMessage?: string;
}) {
  const router = useRouter();
  const isSignup = mode === "signup";
  const configured = Boolean(supabaseUrl && supabasePublishableKey);
  const title = isSignup ? "Create an account" : "Sign in";
  const [pending, setPending] = useState<"email" | "google" | null>(null);
  const [message, setMessage] = useState<AuthMessage | null>(
    errorMessage ? { kind: "error", text: errorMessage } : null,
  );
  const startedMode = useRef<typeof mode>(undefined);
  useEffect(() => {
    if (startedMode.current === mode) return;
    startedMode.current = mode;
    captureAnalytics("auth_flow_started", { auth_intent: mode });
  }, [mode]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;

    const supabase = getSupabaseBrowserClient();
    if (!supabase) return;

    const form = event.currentTarget;
    const fields = new FormData(form);
    const email = String(fields.get("email") ?? "").trim();
    const password = String(fields.get("password") ?? "");
    const analytics = { auth_intent: mode, auth_method: "email" } as const;
    captureAnalytics("auth_submitted", analytics, authSubmissionOptions);

    if (isSignup && password.length < minimumPasswordLength) {
      captureAnalytics("auth_failed", { ...analytics, failure_stage: "validation" });
      setMessage({ kind: "error", text: "Enter a password with at least 6 characters." });
      return;
    }

    setPending("email");
    setMessage(null);
    try {
      if (isSignup) {
        rememberAuthAnalytics("email", "signup");
        const { data, error } = await supabase.auth.signUp({
          email,
          password,
          options: { emailRedirectTo: new URL("/auth/confirm", window.location.origin).href },
        });
        if (error) {
          captureAnalytics("auth_failed", { ...analytics, failure_stage: "request" });
          setMessage({ kind: "error", text: "We couldn’t create your account. Check your details and try again." });
        } else if (data.session) {
          router.replace("/");
        } else {
          if (data.user?.identities?.length) captureAnalytics("signup_confirmation_requested", analytics);
          form.reset();
          setMessage({ kind: "status", text: "Check your inbox for the link to confirm your email." });
        }
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (!error) {
          captureAnalytics("account_signed_in", { auth_method: "email" });
          router.replace("/");
        } else {
          captureAnalytics("auth_failed", { ...analytics, failure_stage: "request" });
          setMessage({
            kind: "error",
            text: error.code === "email_not_confirmed"
              ? "Open the link in your confirmation email before signing in."
              : "We couldn’t sign you in. Check your email and password and try again.",
          });
        }
      }
    } catch {
      captureAnalytics("auth_failed", { ...analytics, failure_stage: "network" });
      setMessage({ kind: "error", text: "We couldn’t connect. Try again in a moment." });
    } finally {
      setPending(null);
    }
  }

  async function continueWithGoogle() {
    if (pending) return;

    const supabase = getSupabaseBrowserClient();
    if (!supabase) return;

    setPending("google");
    setMessage(null);
    const errorText = "We couldn’t start Google sign-in. Try again in a moment.";
    const analytics = { auth_intent: mode, auth_method: "google" } as const;
    captureAnalytics("auth_submitted", analytics, authSubmissionOptions);

    try {
      rememberAuthAnalytics("google", mode);
      const { error } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: { redirectTo: new URL("/auth/confirm", window.location.origin).href },
      });
      if (error) {
        captureAnalytics("auth_failed", { ...analytics, failure_stage: "request" });
        setMessage({ kind: "error", text: errorText });
      }
    } catch {
      captureAnalytics("auth_failed", { ...analytics, failure_stage: "network" });
      setMessage({ kind: "error", text: errorText });
    } finally {
      setPending(null);
    }
  }

  return (
    <div className={styles.page}>
      <div aria-hidden="true" className={styles.scene}>
        <div className={`${styles.card} ${styles.leftUnder}`}><div className={styles.cardFace} /></div>
        <div className={`${styles.card} ${styles.leftFront}`}><div className={styles.cardFace} /></div>
        <div className={`${styles.card} ${styles.rightUnder}`}><div className={styles.cardFace} /></div>
        <div className={`${styles.card} ${styles.rightFront}`}><div className={styles.cardFace} /></div>
      </div>
      <main className={styles.main}>
        <section aria-labelledby="auth-title" className={styles.panel}>
          <header className={styles.header}>
            <Link className={`ui-focus-ring ${styles.back}`} href="/">
              <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
                <path d="M19 12H5m7-7-7 7 7 7" />
              </svg>
              Back to binder
            </Link>
            <div className={styles.brand}>
              <span>OPTCG Binder</span>
              <span aria-hidden="true" className={styles.brandLogo} />
            </div>
          </header>
          <h1 className={styles.title} id="auth-title">{title}</h1>
          <form className={styles.form} data-ph-no-autocapture="" method="post" onSubmit={submit}>
            <div className={styles.field}>
              <label htmlFor="auth-email">Email</label>
              <input
                autoComplete="email"
                className={`ui-focus-ring ${styles.input}`}
                id="auth-email"
                name="email"
                placeholder="you@example.com"
                required
                type="email"
              />
            </div>
            <div className={styles.field}>
              <label htmlFor="auth-password">Password</label>
              <input
                aria-describedby={isSignup ? "auth-password-hint" : undefined}
                autoComplete={isSignup ? "new-password" : "current-password"}
                className={`ui-focus-ring ${styles.input}`}
                id="auth-password"
                minLength={isSignup ? minimumPasswordLength : undefined}
                name="password"
                placeholder={isSignup ? "Choose a password" : "Your password"}
                required
                type="password"
              />
              {isSignup ? <p className="caption-2 text-[#A3A3A3]" id="auth-password-hint">Use at least 6 characters.</p> : null}
            </div>
            <button
              className={`ui-focus-ring ${styles.button} ${styles.primary}`}
              disabled={pending !== null || !configured}
              type="submit"
            >
              {pending === "email" ? (isSignup ? "Creating account…" : "Signing in…") : title}
            </button>
          </form>
          <div aria-hidden="true" className={styles.separator}>or</div>
          <button
            className={`ui-focus-ring ${styles.button} ${styles.google}`}
            disabled={pending !== null || !configured}
            onClick={continueWithGoogle}
            type="button"
          >
            <svg aria-hidden="true" viewBox="0 0 48 48">
              <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
              <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.17 5.48-4.73 7.18l7.73 6C44.45 38.03 46.98 31.86 46.98 24.55z" />
              <path fill="#FBBC05" d="M10.53 28.59C10.05 27.14 9.78 25.6 9.78 24s.27-3.14.76-4.59l-7.98-6.19C.93 16.46 0 20.12 0 24s.93 7.54 2.56 10.78l7.97-6.19z" />
              <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.91-5.8l-7.73-6c-2.15 1.45-4.92 2.3-8.18 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
            </svg>
            {pending === "google" ? "Opening Google…" : "Continue with Google"}
          </button>
          {message ? (
            <p className={`body-6 text-pretty ${message.kind === "error" ? "text-rose-300" : "text-emerald-300"}`} role={message.kind === "error" ? "alert" : "status"}>
              {message.text}
            </p>
          ) : null}
          {!configured ? <p className="body-6 text-[#A3A3A3]" role="status">Authentication is unavailable right now.</p> : null}
          <p className={styles.account}>
            {isSignup ? "Already have an account? " : "New to OPTCG Binder? "}
            <Link
              className="ui-focus-ring"
              href={isSignup ? "/login" : "/signup"}
              onClick={isSignup ? undefined : () => captureAnalytics("signup_cta_clicked", { entry_point: "login_page" })}
            >
              {isSignup ? "Sign in" : "Create an account"}
            </Link>
          </p>
        </section>
      </main>
      <footer className={styles.legal}>
        <Link className="ui-focus-ring" href="/privacy">Privacy policy</Link>
        <Link className="ui-focus-ring" href="/terms">Terms of use</Link>
      </footer>
    </div>
  );
}
