import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { PlannerApp } from "@/components/planner-app";
import { setAnalyticsClient } from "@/lib/analytics";

const auth = vi.hoisted(() => ({
  onAuthStateChange: vi.fn(),
  handlers: new Set<(event: string, session: { user: { id: string } } | null) => void>(),
}));
const onboarding = vi.hoisted(() => ({
  find: vi.fn(),
  update: vi.fn(),
  claim: vi.fn(),
}));
const capture = vi.fn();

vi.mock("@/lib/supabase/config", () => ({
  supabaseUrl: "https://project.supabase.co",
  supabasePublishableKey: "test-key",
}));
vi.mock("@/lib/supabase/browser", () => ({
  getSupabaseBrowserClient: () => ({
    auth,
    storage: { from: vi.fn() },
    from: () => ({
      select: () => ({ eq: (_column: string, owner: string) => ({ maybeSingle: () => onboarding.find(owner) }) }),
      update: (answers: unknown) => ({
        eq: (_column: string, owner: string) => ({ select: () => ({ maybeSingle: () => onboarding.update(owner, answers) }) }),
      }),
    }),
    rpc: onboarding.claim,
  }),
}));

beforeEach(() => {
  setAnalyticsClient({ capture });
  onboarding.find.mockResolvedValue({ data: null, error: null });
  onboarding.update.mockResolvedValue({ data: { completed_at: "2026-12-04T18:00:00Z" }, error: null });
  vi.stubGlobal("fetch", vi.fn(async (url, options) => {
    if (url === "/api/binders") {
      if (options?.method === "POST") return Response.json({ binder: { revision: 1 } });
      return Response.json([]);
    }
    return Response.json({ sets: [] });
  }));
});

afterEach(() => {
  cleanup();
  auth.handlers.clear();
  window.localStorage.clear();
  vi.unstubAllGlobals();
});

it("opens the guest editor immediately with a local save notice and a signup link", () => {
  auth.onAuthStateChange.mockImplementation((handler) => {
    handler("INITIAL_SESSION", null);
    return { data: { subscription: { unsubscribe: vi.fn() } } };
  });

  render(<PlannerApp />);
  expect(screen.getByRole("button", { name: "Go to Page 1" })).not.toBeNull();
  expect(screen.getByRole("region", { name: "Guest mode" })).not.toBeNull();
  expect(screen.getByText("Your binder is saved on this browser only.")).not.toBeNull();
  expect(screen.getByRole("link", { name: "Create an account to save across devices" }).getAttribute("href")).toBe("/signup");
  expect(onboarding.find).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Add page" }));
  fireEvent.click(screen.getByRole("button", { name: "Add page" }));
  const signup = screen.getByRole("link", { name: "Create an account to save across devices" });
  signup.addEventListener("click", (event) => event.preventDefault());
  fireEvent.click(signup);
  expect(capture).toHaveBeenCalledWith("guest_editor_opened", {});
  expect(capture.mock.calls.filter(([event]) => event === "guest_edit_started")).toHaveLength(1);
  expect(capture).toHaveBeenCalledWith("signup_cta_clicked", { entry_point: "guest_banner" });
});

function sessionFor(owner: string) {
  auth.onAuthStateChange.mockImplementation((handler) => {
    handler("INITIAL_SESSION", { user: { id: owner } });
    return { data: { subscription: { unsubscribe: vi.fn() } } };
  });
}

it("saves both onboarding answers for a newly created account before opening the binder", async () => {
  sessionFor("new-owner");
  onboarding.find.mockResolvedValue({ data: { completed_at: null }, error: null });

  render(<PlannerApp />);
  fireEvent.click(await screen.findByRole("radio", { name: "TikTok" }));
  fireEvent.click(screen.getByRole("radio", { name: "TikTok" }));
  fireEvent.click(screen.getByRole("radio", { name: "Explore ranked matchups" }));
  expect(screen.queryByRole("button", { name: "Add page" })).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Continue" }));

  expect(await screen.findByRole("button", { name: "Go to Page 1" })).not.toBeNull();
  expect(onboarding.find).toHaveBeenCalledWith("new-owner");
  expect(onboarding.update).toHaveBeenCalledWith("new-owner", {
    source: "tiktok", intent: "ranked_matchups", completed_at: expect.any(String),
  });
  expect(capture).toHaveBeenCalledWith("onboarding_started", {});
  expect(capture.mock.calls.filter(([event, properties]) => event === "onboarding_selection_clicked" && properties.option === "tiktok"))
    .toHaveLength(2);
  expect(capture).toHaveBeenCalledWith("onboarding_completed", {
    onboarding_source: "tiktok", onboarding_intent: "ranked_matchups",
  });
});

it("skips without saving answers and goes straight to the binder on the next sign-in", async () => {
  sessionFor("skip-owner");
  onboarding.find
    .mockResolvedValueOnce({ data: { completed_at: null }, error: null })
    .mockResolvedValue({ data: { completed_at: "2026-12-04T18:00:00Z" }, error: null });

  const firstVisit = render(<PlannerApp />);
  fireEvent.click(await screen.findByRole("radio", { name: "Other" }));
  fireEvent.click(screen.getByRole("button", { name: "Skip" }));
  await screen.findByRole("button", { name: "Go to Page 1" });
  expect(onboarding.update).toHaveBeenCalledWith("skip-owner", {
    source: null, intent: null, completed_at: expect.any(String),
  });
  firstVisit.unmount();

  render(<PlannerApp />);
  await screen.findByRole("button", { name: "Go to Page 1" });
  expect(screen.queryByRole("heading", { name: "Welcome to OPTCG Binder" })).toBeNull();
  expect(onboarding.update).toHaveBeenCalledTimes(1);
  expect(capture).toHaveBeenCalledWith("onboarding_skipped", { skip_saved: true });
  expect(capture.mock.calls.filter(([event]) => event === "onboarding_started")).toHaveLength(1);
});

it("records an activated account only when Supabase claims its first activation", async () => {
  setAnalyticsClient({ capture, get_distinct_id: () => "018daf23-89b3-7cf8-a4f1-94064c96df90" });
  sessionFor("activation-owner");
  onboarding.claim.mockResolvedValueOnce({ data: "google", error: null }).mockResolvedValue({ data: null, error: null });

  const firstVisit = render(<PlannerApp />);
  await screen.findByRole("button", { name: "Go to Page 1" });
  firstVisit.unmount();
  render(<PlannerApp />);
  await screen.findByRole("button", { name: "Go to Page 1" });

  expect(onboarding.claim).toHaveBeenCalledTimes(2);
  expect(onboarding.claim).toHaveBeenCalledWith("claim_signup_analytics");
  expect(capture.mock.calls.filter(([event]) => event === "account_creation_completed"))
    .toEqual([["account_creation_completed", { auth_method: "google" }]]);
});

it("prompts for reauthentication and restores the account draft when the same user signs in", async () => {
  const session = { user: { id: "owner" } };
  let currentSession: typeof session | null = session;
  auth.onAuthStateChange.mockImplementation((handler) => {
    auth.handlers.add(handler);
    handler("INITIAL_SESSION", currentSession);
    return { data: { subscription: { unsubscribe: () => auth.handlers.delete(handler) } } };
  });

  render(<PlannerApp />);
  await screen.findByRole("button", { name: "Go to Page 1" });
  fireEvent.click(screen.getByRole("button", { name: "Add page" }));
  expect(screen.getByRole("button", { name: "Go to Page 2" })).not.toBeNull();

  currentSession = null;
  act(() => auth.handlers.forEach((handler) => handler("SIGNED_OUT", currentSession)));
  expect(screen.getByRole("region", { name: "Guest mode" })).not.toBeNull();
  expect(screen.queryByRole("button", { name: "Go to Page 2" })).toBeNull();
  expect(screen.getByRole("link", { name: "Sign in again" }).getAttribute("target")).toBe("_blank");

  currentSession = session;
  act(() => auth.handlers.forEach((handler) => handler("SIGNED_IN", currentSession)));
  expect(await screen.findByRole("button", { name: "Go to Page 2" })).not.toBeNull();
});
