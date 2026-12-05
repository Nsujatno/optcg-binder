import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AccountControl } from "@/components/auth/account-control";
import { EmailAuthPage } from "@/components/auth/email-auth-page";
import { setAnalyticsClient } from "@/lib/analytics";

const { replace, signInWithPassword, signInWithOAuth, signUp, onAuthStateChange, signOut, unsubscribe } = vi.hoisted(() => ({
  replace: vi.fn(),
  signInWithPassword: vi.fn(),
  signInWithOAuth: vi.fn(),
  signUp: vi.fn(),
  onAuthStateChange: vi.fn(),
  signOut: vi.fn(),
  unsubscribe: vi.fn(),
}));
const capture = vi.fn();

vi.mock("next/navigation", () => ({ useRouter: () => ({ replace }) }));
vi.mock("@/lib/supabase/config", () => ({
  supabaseUrl: "https://project.supabase.co",
  supabasePublishableKey: "sb_publishable_test",
}));
vi.mock("@/lib/supabase/browser", () => ({
  getSupabaseBrowserClient: () => ({ auth: { signInWithPassword, signInWithOAuth, signUp, onAuthStateChange, signOut } }),
}));

beforeEach(() => setAnalyticsClient({ capture }));

afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});

function submitCredentials(password: string) {
  fireEvent.change(screen.getByLabelText("Email"), { target: { value: "tester@example.com" } });
  const passwordInput = screen.getByLabelText<HTMLInputElement>("Password");
  fireEvent.change(passwordInput, { target: { value: password } });
  fireEvent.submit(passwordInput.form!);
}

describe("Email auth pages", () => {
  it.each([
    { mode: "login", title: "Sign in", otherTitle: "Create an account", href: "/signup" },
    { mode: "signup", title: "Create an account", otherTitle: "Sign in", href: "/login" },
  ] as const)("renders the shared auth header and account links on $mode", ({ mode, title, otherTitle, href }) => {
    render(<EmailAuthPage mode={mode} />);

    expect(screen.getByRole("heading", { name: title })).toBeTruthy();
    expect(screen.getByText("OPTCG Binder")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Back to binder" }).getAttribute("href")).toBe("/");
    expect(screen.getByRole("link", { name: otherTitle }).getAttribute("href")).toBe(href);
  });

  it("rejects signup passwords shorter than six characters", async () => {
    render(<EmailAuthPage mode="signup" />);

    submitCredentials("12345");

    expect((await screen.findByRole("alert")).textContent).toContain("at least 6 characters");
    expect(signUp).not.toHaveBeenCalled();
  });

  it("accepts a six character password and points confirmation back to the signup origin", async () => {
    signUp.mockResolvedValue({ data: { session: null, user: { identities: [{}] } }, error: null });
    render(<EmailAuthPage mode="signup" />);

    submitCredentials("123456");

    expect((await screen.findByRole("status")).textContent).toContain("Check your inbox");
    expect(signUp).toHaveBeenCalledWith({
      email: "tester@example.com",
      password: "123456",
      options: { emailRedirectTo: `${window.location.origin}/auth/confirm` },
    });
    expect(screen.getByLabelText<HTMLInputElement>("Password").value).toBe("");
    expect(replace).not.toHaveBeenCalled();
    expect(capture.mock.calls).toEqual([
      ["auth_flow_started", { auth_intent: "signup" }],
      ["auth_submitted", { auth_intent: "signup", auth_method: "email" }, { transport: "sendBeacon", send_instantly: true }],
      ["signup_confirmation_requested", { auth_intent: "signup", auth_method: "email" }],
    ]);
  });

  it("keeps the signup response private without counting an existing account as a confirmation request", async () => {
    signUp.mockResolvedValue({ data: { session: null, user: { identities: [] } }, error: null });
    render(<EmailAuthPage mode="signup" />);
    submitCredentials("123456");

    await screen.findByText("Check your inbox for the link to confirm your email.");
    expect(capture.mock.calls.some(([event]) => event === "signup_confirmation_requested")).toBe(false);
  });

  it("opens the binder after signing in", async () => {
    signInWithPassword.mockResolvedValue({ error: null });
    render(<EmailAuthPage mode="login" />);

    submitCredentials("123456");

    await waitFor(() => expect(replace).toHaveBeenCalledWith("/"));
    expect(signInWithPassword).toHaveBeenCalledWith({ email: "tester@example.com", password: "123456" });
  });

  it("directs an unconfirmed user back to their email", async () => {
    signInWithPassword.mockResolvedValue({ error: { code: "email_not_confirmed" } });
    render(<EmailAuthPage mode="login" />);

    submitCredentials("123456");

    expect((await screen.findByRole("alert")).textContent).toContain("confirmation email");
    expect(replace).not.toHaveBeenCalled();
  });
});

describe("Google sign-in", () => {
  it.each(["login", "signup"] as const)("starts OAuth from %s with the same-origin callback", async (mode) => {
    signInWithOAuth.mockResolvedValue({ error: null });
    render(<EmailAuthPage mode={mode} />);

    fireEvent.click(screen.getByRole("button", { name: "Continue with Google" }));

    await waitFor(() => expect(signInWithOAuth).toHaveBeenCalledWith({
      provider: "google",
      options: { redirectTo: `${window.location.origin}/auth/confirm` },
    }));
    expect(capture).toHaveBeenCalledWith(
      "auth_submitted",
      { auth_intent: mode, auth_method: "google" },
      { transport: "sendBeacon", send_instantly: true },
    );
    const submission = capture.mock.calls.findIndex(([event]) => event === "auth_submitted");
    expect(capture.mock.invocationCallOrder[submission]).toBeLessThan(signInWithOAuth.mock.invocationCallOrder[0]);
    expect(signUp).not.toHaveBeenCalled();
    expect(signInWithPassword).not.toHaveBeenCalled();
  });

  it("disables both actions while starting OAuth and lets the user retry on failure", async () => {
    let finishRequest!: (result: { error: Error }) => void;
    signInWithOAuth.mockReturnValue(new Promise((resolve) => { finishRequest = resolve; }));
    render(<EmailAuthPage mode="login" />);

    fireEvent.click(screen.getByRole("button", { name: "Continue with Google" }));

    expect(screen.getByRole<HTMLButtonElement>("button", { name: "Opening Google…" }).disabled).toBe(true);
    expect(screen.getByRole<HTMLButtonElement>("button", { name: "Sign in" }).disabled).toBe(true);

    await act(async () => finishRequest({ error: new Error("Sign-in unavailable") }));

    expect(screen.getByRole("alert").textContent).toContain("couldn’t start Google sign-in");
    expect(screen.getByRole<HTMLButtonElement>("button", { name: "Continue with Google" }).disabled).toBe(false);
  });
});

it("opens the login page for guests and offers local sign out once signed in", async () => {
  onAuthStateChange.mockReturnValue({ data: { subscription: { unsubscribe } } });
  signOut.mockResolvedValue({ error: null });
  const view = render(<AccountControl />);
  const updateSession = onAuthStateChange.mock.calls[0][0];

  act(() => updateSession("INITIAL_SESSION", null));
  expect(screen.getByRole("link", { name: "Sign in" }).getAttribute("href")).toBe("/login");

  act(() => updateSession("SIGNED_IN", { user: { id: "test-user" } }));
  fireEvent.click(screen.getByRole("button", { name: "Sign out" }));
  await waitFor(() => expect(signOut).toHaveBeenCalledWith({ scope: "local" }));

  view.unmount();
  expect(unsubscribe).toHaveBeenCalled();
});
