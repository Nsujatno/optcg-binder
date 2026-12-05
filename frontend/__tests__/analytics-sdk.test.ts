import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import posthog, { type CaptureResult } from "posthog-js";

const appUrl = "https://binder.example.test/";
const testBrowser = (globalThis as typeof globalThis & {
  jsdom: { reconfigure(options: { url: string }): void };
}).jsdom;

beforeEach(() => {
  vi.resetModules();
  vi.stubEnv("NODE_ENV", "production");
  vi.stubEnv("NEXT_PUBLIC_POSTHOG_KEY", "phc_offline_test");
  vi.stubEnv("NEXT_PUBLIC_POSTHOG_HOST", "http://127.0.0.1:1");
  testBrowser.reconfigure({ url: appUrl });
});

afterEach(() => {
  document.body.replaceChildren();
  vi.unstubAllEnvs();
});

describe("PostHog browser instrumentation", () => {
  it.each(["development", "missing key", "missing host", "loopback"])("skips initialization in %s", async (scenario) => {
    if (scenario === "development") vi.stubEnv("NODE_ENV", "development");
    if (scenario === "missing key") vi.stubEnv("NEXT_PUBLIC_POSTHOG_KEY", undefined);
    if (scenario === "missing host") vi.stubEnv("NEXT_PUBLIC_POSTHOG_HOST", undefined);
    if (scenario === "loopback") testBrowser.reconfigure({ url: "http://localhost:3000/" });

    const init = vi.spyOn(posthog, "init");
    await import("@/instrumentation-client");
    const { captureAnalytics } = await import("@/lib/analytics");
    expect(() => captureAnalytics("card_searched", { action_source: "bulk_catalog", result_count: 0 })).not.toThrow();
    expect(init).not.toHaveBeenCalled();
  });

  it("captures anonymous routes, exits, and click labels once with the installed SDK", async () => {
    testBrowser.reconfigure({ url: `${appUrl}?utm_source=tiktok&utm_medium=social&utm_campaign=launch&utm_content=private%40example.com&utm_term=private_search&gclid=private_click&email=private_email#private_hash` });
    vi.spyOn(document, "referrer", "get").mockReturnValue("https://www.google.com/private_path?q=private_keyword#private_referrer_hash");
    const send = vi.spyOn(posthog, "_send_request").mockImplementation(() => {});
    const init = vi.spyOn(posthog, "init");
    const events: CaptureResult[] = [];
    const unsubscribe = posthog.on("eventCaptured", (event) => {
      if (event) events.push(event);
    });

    try {
      await import("@/instrumentation-client");
      const { analyticsAttributes, captureAnalytics } = await import("@/lib/analytics");
      const button = document.createElement("button");
      Object.entries(analyticsAttributes("create-binder")).forEach(([name, value]) => button.setAttribute(name, value));
      button.title = "private_filename.png";
      button.setAttribute("aria-label", "private_name");
      button.style.color = "#123456";
      button.innerHTML = '<span>private_binder_title</span><img src="data:image/png;base64,cHJpdmF0ZQ==">';
      const link = document.createElement("a");
      link.href = "/privacy?secret=private_link";
      link.addEventListener("click", (event) => event.preventDefault());
      const input = document.createElement("input");
      input.setAttribute("data-ph-no-autocapture", "");
      input.value = "private_input";
      document.body.append(button, link, input);
      button.querySelector("span")?.click();
      link.click();
      input.click();
      input.dispatchEvent(new Event("change", { bubbles: true }));

      await vi.waitFor(() => expect(events.filter(({ event }) => event === "$autocapture")).toHaveLength(2));
      expect(events.find(({ event }) => event === "$autocapture")?.properties.ui_action).toBe("create-binder");

      captureAnalytics("card_searched", { action_source: "bulk_catalog", result_count: 0 });
      captureAnalytics("onboarding_selection_clicked", { question: "source", option: "tiktok" });
      posthog.capture("onboarding_completed", {
        onboarding_source: "private_source", onboarding_intent: "binders", email: "private_email",
        binder_count: "private_binder_count",
      });
      window.history.pushState({}, "", "/privacy?secret=private_navigation");
      window.history.replaceState({}, "", "/privacy?secret=private_replacement#private_hash");

      await vi.waitFor(() => expect(events.filter(({ event }) => event === "$pageview")).toHaveLength(2));
      vi.resetModules();
      await import("@/instrumentation-client");
      window.dispatchEvent(new Event("pagehide"));
      await vi.waitFor(() => expect(events.filter(({ event }) => event === "$pageleave")).toHaveLength(1));

      expect(init).toHaveBeenCalledTimes(1);
      expect(events.filter(({ event }) => event === "$pageview").map(({ properties }) => properties.$current_url))
        .toEqual([appUrl, `${appUrl}privacy`]);
      expect(events.filter(({ event }) => event === "card_searched")).toHaveLength(1);
      expect(new Set(events.map(({ properties }) => properties.distinct_id)).size).toBe(1);
      expect(new Set(events.map(({ properties }) => properties.$session_id)).size).toBe(1);
      expect(events[0].properties).toMatchObject({
        distinct_id: expect.any(String),
        $session_id: expect.any(String),
        $process_person_profile: false,
        $geoip_disable: true,
        $referrer: "https://www.google.com",
        $referring_domain: "www.google.com",
        utm_source: "tiktok",
        utm_medium: "social",
        utm_campaign: "launch",
        $session_entry_utm_source: "tiktok",
      });
      expect(events.find(({ event }) => event === "card_searched")?.properties).toMatchObject({
        $session_entry_utm_source: "tiktok",
        result_count: 0,
      });
      expect(events.find(({ event }) => event === "onboarding_selection_clicked")?.properties).toMatchObject({
        question: "source", option: "tiktok",
      });
      expect(events.find(({ event }) => event === "onboarding_completed")?.properties.onboarding_intent).toBe("binders");
      expect(JSON.stringify(events)).not.toMatch(/private|cHJpdmF0ZQ|gclid|ph_keyword|\$set_once|\$raw_user_agent|attr__|\$el_text/);
      expect(send).toHaveBeenCalled();
    } finally {
      unsubscribe();
    }
  });
});
