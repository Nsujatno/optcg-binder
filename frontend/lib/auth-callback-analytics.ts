import { after, type NextRequest, type NextResponse } from "next/server";
import { AUTH_ANALYTICS_COOKIE, AUTH_CALLBACK_PATH, readAuthAnalyticsCookie } from "@/lib/auth-analytics";
import type { AuthMethod } from "@/lib/analytics";

export function recordAuthCallback(
  request: NextRequest,
  response: NextResponse,
  openedAt: string,
  kind: "email_token" | "code" | "provider_error",
  result: "completed" | "rejected" | "unavailable",
  method?: AuthMethod,
) {
  const apiKey = process.env.NEXT_PUBLIC_POSTHOG_KEY?.trim();
  const host = process.env.NEXT_PUBLIC_POSTHOG_HOST?.trim();
  if (process.env.NODE_ENV !== "production" || !apiKey || !host ||
    /(^|\.)localhost$|^127\.|^\[::1\]$|^0\.0\.0\.0$/i.test(request.nextUrl.hostname)) return;

  try {
    const cookie = request.cookies.get(AUTH_ANALYTICS_COOKIE)?.value;
    const context = readAuthAnalyticsCookie(cookie);
    if (cookie) {
      response.cookies.set(AUTH_ANALYTICS_COOKIE, "", {
        path: AUTH_CALLBACK_PATH, maxAge: 0, sameSite: "lax", secure: request.nextUrl.protocol === "https:",
      });
    }
    const properties = {
      distinct_id: context?.distinctId ?? crypto.randomUUID(),
      $session_id: context?.sessionId,
      $process_person_profile: false,
      $geoip_disable: true,
      auth_method: method ?? (kind === "email_token" ? "email" : context?.method ?? "unknown"),
      auth_intent: kind === "email_token" ? "signup" : context?.intent,
      callback_kind: kind,
      same_browser: Boolean(context),
    };
    const batch = [
      { event: "auth_callback_opened", timestamp: openedAt, properties },
      {
        event: result === "completed" ? "auth_callback_completed" : "auth_callback_failed",
        timestamp: new Date().toISOString(),
        properties: { ...properties, callback_result: result },
      },
    ];
    after(async () => {
      try {
        await fetch(`${host.replace(/\/+$/, "")}/batch/`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ api_key: apiKey, batch }),
          signal: AbortSignal.timeout(2500),
        });
      } catch {
        // PostHog delivery is independent of the authentication response.
      }
    });
  } catch {
    // Invalid or unavailable analytics context must not change authentication.
  }
}
