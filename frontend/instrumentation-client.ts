import posthog, { type CaptureResult } from "posthog-js";
import { setAnalyticsClient } from "@/lib/analytics";

const sdkProperties = [
  "token", "distinct_id", "$device_id", "$session_id", "$window_id", "$pageview_id",
  "$process_person_profile", "$lib", "$lib_version", "$browser", "$device_type", "$os",
  "$event_type", "$ce_version", "$elements_chain", "$prev_pageview_id",
  "$prev_pageview_duration", "navigation_type", "$search_engine",
];
const plannerProperties = [
  "quantity", "is_bulk", "action_source", "binder_layout", "page_layout", "previous_page_layout",
  "page_count", "card_count", "art_count", "card_id", "card_ids", "card_set", "card_rarity", "card_type",
  "move_type", "result_count", "filter_type", "filter_value", "customization_type", "color_source",
  "preset_color", "row_span", "column_span", "fit_mode", "export_format", "export_scope",
  "export_status", "import_format",
];
const accountProperties: Record<string, readonly (string | boolean)[]> = {
  auth_intent: ["signup", "login"],
  auth_method: ["email", "google", "unknown"],
  entry_point: ["guest_banner", "login_page"],
  failure_stage: ["validation", "request", "network"],
  question: ["source", "intent"],
  option: ["google_search", "tiktok", "instagram", "twitter", "other", "collection", "binders", "ranked_matchups"],
  onboarding_action: ["continue", "skip"],
  onboarding_source: ["google_search", "tiktok", "instagram", "twitter", "other"],
  onboarding_intent: ["collection", "binders", "ranked_matchups"],
  skip_saved: [true, false],
};
const campaignProperties = ["utm_source", "utm_medium", "utm_campaign", "utm_content"];

function routePath(path: unknown) {
  return path === "/" || path === "/privacy" || path === "/terms" || path === "/signup" || path === "/login"
    || path === "/auth/confirm" ? path : "/other";
}

function cleanUrl(value: unknown, originOnly = false) {
  if (value === "$direct") return value;
  if (typeof value !== "string") return undefined;
  try {
    const url = new URL(value);
    if (url.protocol === "https:" || url.protocol === "http:") {
      return originOnly ? url.origin : `${url.origin}${routePath(url.pathname)}`;
    }
  } catch {
    return undefined;
  }
}

function sanitizeEvent(event: CaptureResult): CaptureResult | null {
  const isSdkEvent = event.event.startsWith("$");
  if (isSdkEvent && !["$pageview", "$pageleave", "$autocapture"].includes(event.event)) return null;

  const incoming = event.properties;
  const properties: CaptureResult["properties"] = { $geoip_disable: true };
  const allowedProperties = isSdkEvent ? sdkProperties : [...sdkProperties, ...plannerProperties];
  for (const key of allowedProperties) {
    if (incoming[key] !== undefined) properties[key] = incoming[key];
  }
  if (!isSdkEvent) {
    for (const [key, values] of Object.entries(accountProperties)) {
      if (values.includes(incoming[key])) properties[key] = incoming[key];
    }
    if (Number.isSafeInteger(incoming.binder_count) && incoming.binder_count >= 0) {
      properties.binder_count = incoming.binder_count;
    }
  }

  if (event.event === "$autocapture" && typeof incoming.ui_action === "string") {
    properties.ui_action = incoming.ui_action;
  }
  for (const key of ["$current_url", "$session_entry_url"]) {
    if (incoming[key] !== undefined) properties[key] = cleanUrl(incoming[key]);
  }
  for (const key of ["$pathname", "$prev_pageview_pathname", "$session_entry_pathname"]) {
    if (incoming[key] !== undefined) properties[key] = routePath(incoming[key]);
  }
  for (const prefix of ["$", "$session_entry_"]) {
    const referrer = cleanUrl(incoming[`${prefix}referrer`], true);
    if (referrer) {
      properties[`${prefix}referrer`] = referrer;
      properties[`${prefix}referring_domain`] = referrer === "$direct" ? referrer : new URL(referrer).hostname;
    }
  }
  for (const prefix of ["", "$session_entry_"]) {
    for (const key of campaignProperties) {
      const name = `${prefix}${key}`;
      const value = incoming[name];
      if (typeof value === "string" && /^[a-z0-9][a-z0-9_-]{0,63}$/i.test(value) && !/(?:\d[-_]?){7}/.test(value)) {
        properties[name] = value;
      }
    }
  }

  return { event: event.event, uuid: event.uuid, timestamp: event.timestamp, properties };
}

const key = process.env.NEXT_PUBLIC_POSTHOG_KEY?.trim();
const host = process.env.NEXT_PUBLIC_POSTHOG_HOST?.trim();

if (
  process.env.NODE_ENV === "production" &&
  typeof window !== "undefined" && key && host &&
  !/(^|\.)localhost$|^127\.|^\[::1\]$|^0\.0\.0\.0$/i.test(window.location.hostname)
) {
  try {
    if (!posthog.__loaded) {
      posthog.init(key, {
        api_host: host,
        defaults: "2026-08-30",
        capture_pageview: false,
        capture_pageleave: true,
        autocapture: {
          dom_event_allowlist: ["click"],
          element_allowlist: ["button", "a"],
          capture_copied_text: false,
          capture_value_css_selector_allowlist: [],
        },
        mask_all_text: true,
        mask_all_element_attributes: true,
        mask_personal_data_properties: true,
        disable_capture_url_hashes: true,
        disable_scroll_properties: true,
        disable_session_recording: true,
        capture_heatmaps: false,
        capture_performance: false,
        capture_exceptions: false,
        capture_dead_clicks: false,
        rageclick: false,
        advanced_disable_flags: true,
        disable_surveys: true,
        disable_product_tours: true,
        disable_conversations: true,
        disable_external_dependency_loading: true,
        persistence: "localStorage",
        person_profiles: "never",
        save_campaign_params: true,
        save_referrer: true,
        get_current_url: (url) => cleanUrl(url) ?? `${window.location.origin}/other`,
        before_send: sanitizeEvent,
      });
      // The SDK defers its initial pageview, which can race the first history change.
      posthog.capture("$pageview", undefined, { send_instantly: true });
      posthog.set_config({ capture_pageview: "history_change" });
    }
    setAnalyticsClient(posthog);
  } catch {
    // Missing or blocked browser storage and SDK failures must leave the app usable.
  }
}
