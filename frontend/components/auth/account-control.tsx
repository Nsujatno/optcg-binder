"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { getSupabaseBrowserClient } from "@/lib/supabase/browser";

const controlClassName = "ui-focus-ring ui-transition inline-flex shrink-0 items-center whitespace-nowrap rounded-md border border-[#313131] bg-[#1F1F1F] px-3 py-1 button-xsm text-[#F5F5F5] hover:bg-[#272727] disabled:opacity-45";

export function AccountControl({ canSignOut, signInInNewTab }: { canSignOut?: () => boolean; signInInNewTab?: boolean } = {}) {
  const [signedIn, setSignedIn] = useState<boolean | null>(null);
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const supabase = getSupabaseBrowserClient();
    if (!supabase) return;

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      setSignedIn(Boolean(session));
    });
    return () => subscription.unsubscribe();
  }, []);

  async function signOut() {
    const supabase = getSupabaseBrowserClient();
    if (!supabase || canSignOut?.() === false) return;

    setPending(true);
    setFailed(false);
    try {
      const { error } = await supabase.auth.signOut({ scope: "local" });
      setFailed(Boolean(error));
    } catch {
      setFailed(true);
    } finally {
      setPending(false);
    }
  }

  if (signedIn === null) return null;
  if (!signedIn) return (
    <Link className={controlClassName} href="/login" target={signInInNewTab ? "_blank" : undefined} rel={signInInNewTab ? "noopener" : undefined}>
      Sign in
    </Link>
  );

  return (
    <button className={controlClassName} disabled={pending} onClick={signOut} type="button">
      {pending ? "Signing out…" : failed ? "Try again" : "Sign out"}
    </button>
  );
}
