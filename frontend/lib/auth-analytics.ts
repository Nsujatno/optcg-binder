import { analyticsBrowserContext, type AuthIntent, type AuthMethod } from "@/lib/analytics";

export const AUTH_ANALYTICS_COOKIE = "binder-auth-analytics";
export const AUTH_CALLBACK_PATH = "/auth/confirm";
const anonymousId = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;

export function readAuthAnalyticsCookie(value: string | undefined) {
  if (!value || value.length > 100) return undefined;
  const [distinctId, sessionId, method, intent] = value.split(".");
  if (!anonymousId.test(distinctId) || (sessionId && !anonymousId.test(sessionId))) return undefined;
  if ((method !== "email" && method !== "google") || (intent !== "signup" && intent !== "login")) return undefined;
  return { distinctId, sessionId: sessionId || undefined, method, intent } as const;
}

export function rememberAuthAnalytics(method: AuthMethod, intent: AuthIntent) {
  try {
    const context = analyticsBrowserContext();
    if (!context || !anonymousId.test(context.distinctId)) return;
    const sessionId = context.sessionId && anonymousId.test(context.sessionId) ? context.sessionId : "";
    const value = [context.distinctId, sessionId, method, intent].join(".");
    const secure = window.location.protocol === "https:" ? "; Secure" : "";
    document.cookie = `${AUTH_ANALYTICS_COOKIE}=${value}; Path=${AUTH_CALLBACK_PATH}; Max-Age=86400; SameSite=Lax${secure}`;
  } catch {
    // OAuth and confirmation should work even when analytics storage is blocked.
  }
}
