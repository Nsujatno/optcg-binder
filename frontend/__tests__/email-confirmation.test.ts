// @vitest-environment node

import { NextRequest } from "next/server";
import { afterEach, expect, it, vi } from "vitest";
import { GET } from "@/app/auth/confirm/route";
import { AUTH_ANALYTICS_COOKIE } from "@/lib/auth-analytics";

const { after } = vi.hoisted(() => ({ after: vi.fn<(callback: () => Promise<void>) => void>() }));
vi.mock("next/server", async (load) => ({ ...await load<typeof import("next/server")>(), after }));

vi.mock("@/lib/supabase/config", () => ({
  supabaseUrl: "https://project.supabase.co",
  supabasePublishableKey: "sb_publishable_test",
}));

const appOrigin = "https://binder.example";
const testSession = {
  access_token: "test-access-token",
  refresh_token: "test-refresh-token",
  expires_in: 3600,
  token_type: "bearer",
  user: { id: "test-user", email: "tester@example.com" },
};

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

it("verifies the email token, sets a session cookie, and redirects to the binder", async () => {
  const fetchSpy = vi.fn().mockResolvedValue(Response.json(testSession));
  vi.stubGlobal("fetch", fetchSpy);

  const result = await GET(new NextRequest(`${appOrigin}/auth/confirm?type=email&token_hash=test-token`));

  expect(fetchSpy).toHaveBeenCalledWith("https://project.supabase.co/auth/v1/verify", expect.objectContaining({ method: "POST" }));
  expect(JSON.parse(String(fetchSpy.mock.calls[0][1].body))).toMatchObject({ type: "email", token_hash: "test-token" });
  expect(result.status).toBe(303);
  expect(result.headers.get("Location")).toBe("/");
  expect(result.headers.get("Cache-Control")).toContain("no-store");
  expect(result.headers.get("Referrer-Policy")).toBe("no-referrer");
  expect(result.cookies.get("sb-project-auth-token")?.value).toBeTruthy();
  expect(result.cookies.get("sb-project-auth-token")?.secure).toBe(true);
});

it("exchanges a sign-in or signup code using the browser's verifier", async () => {
  const fetchSpy = vi.fn().mockResolvedValue(Response.json(testSession));
  vi.stubGlobal("fetch", fetchSpy);
  const verifier = encodeURIComponent(JSON.stringify("test-code-verifier"));
  const request = new NextRequest(`${appOrigin}/auth/confirm?code=test-code`, {
    headers: { Cookie: `sb-project-auth-token-code-verifier=${verifier}` },
  });

  const result = await GET(request);

  expect(fetchSpy).toHaveBeenCalledWith("https://project.supabase.co/auth/v1/token?grant_type=pkce", expect.objectContaining({ method: "POST" }));
  expect(JSON.parse(String(fetchSpy.mock.calls[0][1].body))).toEqual({
    auth_code: "test-code",
    code_verifier: "test-code-verifier",
  });
  expect(result.headers.get("Location")).toBe("/");
  expect(result.cookies.get("sb-project-auth-token")?.value).toBeTruthy();
});

it("returns to sign-in when the OAuth provider denies access", async () => {
  const fetchSpy = vi.fn();
  vi.stubGlobal("fetch", fetchSpy);

  const result = await GET(new NextRequest(`${appOrigin}/auth/confirm?error=access_denied`));

  expect(result.headers.get("Location")).toBe("/login?error=sign_in");
  expect(result.cookies.getAll()).toEqual([]);
  expect(fetchSpy).not.toHaveBeenCalled();
});

it("sends a user with an expired confirmation link back to sign in", async () => {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json({ code: "otp_expired", msg: "Token expired" }, { status: 403 })));

  const result = await GET(new NextRequest(`${appOrigin}/auth/confirm?type=email&token_hash=expired`));

  expect(result.headers.get("Location")).toBe("/login?error=confirmation");
  expect(result.cookies.getAll()).toEqual([]);
});

it("requires an email confirmation token before contacting Supabase", async () => {
  const fetchSpy = vi.fn();
  vi.stubGlobal("fetch", fetchSpy);

  const result = await GET(new NextRequest(`${appOrigin}/auth/confirm?type=email`));

  expect(result.headers.get("Location")).toBe("/login?error=confirmation");
  expect(fetchSpy).not.toHaveBeenCalled();
});

it("shows a temporary error when Supabase cannot verify the link", async () => {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json({ message: "Service unavailable" }, { status: 503 })));

  const result = await GET(new NextRequest(`${appOrigin}/auth/confirm?type=email&token_hash=test-token`));

  expect(result.headers.get("Location")).toBe("/login?error=confirmation_unavailable");
  expect(result.cookies.getAll()).toEqual([]);
});

it.each(["verified", "expired"] as const)("queues %s confirmation events after the redirect", async (outcome) => {
  vi.stubEnv("NODE_ENV", "production");
  vi.stubEnv("NEXT_PUBLIC_POSTHOG_KEY", "phc_offline_test");
  vi.stubEnv("NEXT_PUBLIC_POSTHOG_HOST", "https://analytics.example");
  const verified = outcome === "verified";
  const fetchSpy = vi.fn()
    .mockResolvedValueOnce(verified ? Response.json(testSession) : Response.json({ code: "otp_expired" }, { status: 403 }))
    .mockResolvedValueOnce(Response.json({ status: 1 }));
  vi.stubGlobal("fetch", fetchSpy);
  const distinctId = "018daf23-89b3-7cf8-a4f1-94064c96df90";
  const sessionId = "018daf24-89b3-7cf8-a4f1-94064c96df90";
  const request = new NextRequest(`${appOrigin}/auth/confirm?type=email&token_hash=sensitive-token`, {
    headers: { Cookie: `${AUTH_ANALYTICS_COOKIE}=${distinctId}.${sessionId}.email.signup` },
  });

  const response = await GET(request);
  expect(response.headers.get("Location")).toBe(verified ? "/" : "/login?error=confirmation");
  expect(response.cookies.get(AUTH_ANALYTICS_COOKIE)?.maxAge).toBe(0);
  expect(fetchSpy).toHaveBeenCalledTimes(1);
  await after.mock.calls[0][0]();

  const [url, options] = fetchSpy.mock.calls[1];
  expect(String(url)).toBe("https://analytics.example/batch/");
  const { batch } = JSON.parse(String(options.body));
  expect(batch.map(({ event }: { event: string }) => event)).toEqual([
    "auth_callback_opened", verified ? "auth_callback_completed" : "auth_callback_failed",
  ]);
  expect(batch[1].properties).toMatchObject({
    distinct_id: distinctId, $session_id: sessionId, $process_person_profile: false, same_browser: true,
    auth_method: "email", auth_intent: "signup", callback_result: verified ? "completed" : "rejected",
  });
  expect(options.body).not.toMatch(/sensitive-token|tester@example|test-user|test-access-token/);
});
