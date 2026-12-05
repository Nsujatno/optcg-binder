"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { captureAnalytics } from "@/lib/analytics";
import { getSupabaseBrowserClient } from "@/lib/supabase/browser";
import styles from "./email-auth-page.module.css";

const questions = [
  {
    name: "source",
    legend: "How did you hear about us?",
    options: [
      ["google_search", "Google Search"],
      ["tiktok", "TikTok"],
      ["instagram", "Instagram"],
      ["twitter", "X (Twitter)"],
      ["other", "Other"],
    ],
  },
  {
    name: "intent",
    legend: "What are you here for?",
    options: [
      ["collection", "Track my card collection"],
      ["binders", "Create binders"],
      ["ranked_matchups", "Explore ranked matchups"],
    ],
  },
] as const;

export function OnboardingSurvey({ owner, onDone }: { owner: string; onDone: () => void }) {
  const [pending, setPending] = useState<"continue" | "skip" | null>(null);
  const [error, setError] = useState(false);
  const started = useRef(false);
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    captureAnalytics("onboarding_started", {});
  }, []);

  async function finish(kind: "continue" | "skip", answers?: FormData) {
    if (pending) return;
    setPending(kind);
    setError(false);
    captureAnalytics("onboarding_submit_clicked", { onboarding_action: kind });
    const source = questions[0].options.find(([value]) => value === answers?.get("source"))?.[0];
    const intent = questions[1].options.find(([value]) => value === answers?.get("intent"))?.[0];

    try {
      const supabase = getSupabaseBrowserClient();
      if (!supabase) throw new Error("Authentication unavailable");
      const { data, error } = await supabase.from("account_onboarding").update({
        source: source ?? null,
        intent: intent ?? null,
        completed_at: new Date().toISOString(),
      }).eq("user_id", owner).select("completed_at").maybeSingle();
      if (error) throw error;
      if (data) {
        if (kind === "skip") captureAnalytics("onboarding_skipped", { skip_saved: true });
        else if (source && intent) captureAnalytics("onboarding_completed", { onboarding_source: source, onboarding_intent: intent });
      }
      onDone();
    } catch {
      captureAnalytics("onboarding_save_failed", { onboarding_action: kind });
      if (kind === "skip") {
        captureAnalytics("onboarding_skipped", { skip_saved: false });
        onDone();
      } else setError(true);
    } finally {
      setPending(null);
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void finish("continue", new FormData(event.currentTarget));
  }

  return (
    <div className={styles.page}>
      <main className={styles.main}>
        <section aria-labelledby="onboarding-title" className={styles.panel}>
          <header className="grid gap-2">
            <h1 id="onboarding-title" className={`${styles.title} text-balance`}>Welcome to OPTCG Binder</h1>
            <p className="body-6 text-pretty text-[#A3A3A3]">Two optional questions to help us improve the binder.</p>
          </header>
          <form className="grid gap-6" data-ph-no-autocapture="" method="post" onSubmit={submit}>
            {questions.map(({ name, legend, options }) => (
              <fieldset key={name} className="grid gap-2" disabled={pending !== null}>
                <legend className="mb-2 title-3">{legend}</legend>
                {options.map(([value, label]) => (
                  <label
                    key={value}
                    className="flex cursor-pointer items-center gap-2 rounded-md border border-[#313131] bg-[#1F1F1F] px-3 py-2 body-6 hover:bg-[#272727] has-checked:border-[#A3A3A3]"
                  >
                    <input
                      className="ui-focus-ring accent-white"
                      name={name}
                      onClick={() => captureAnalytics("onboarding_selection_clicked", { question: name, option: value })}
                      required
                      type="radio"
                      value={value}
                    />
                    {label}
                  </label>
                ))}
              </fieldset>
            ))}
            {error && <p className="body-6 text-rose-300" role="alert">Your answers could not be saved. Try again or skip.</p>}
            <div className="grid grid-cols-2 gap-3">
              <button
                className={`ui-focus-ring ${styles.button} ${styles.google}`}
                disabled={pending !== null}
                onClick={() => void finish("skip")}
                type="button"
              >
                {pending === "skip" ? "Skipping…" : "Skip"}
              </button>
              <button className={`ui-focus-ring ${styles.button} ${styles.primary}`} disabled={pending !== null} type="submit">
                {pending === "continue" ? "Saving…" : "Continue"}
              </button>
            </div>
          </form>
        </section>
      </main>
    </div>
  );
}
