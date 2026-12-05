// @vitest-environment node

import { expect, it, vi } from "vitest";
import { GET, POST } from "@/app/api/binders/route";
import { makeLayout } from "@/__tests__/fixtures";

const { rpc, getUser, from } = vi.hoisted(() => ({ rpc: vi.fn(), getUser: vi.fn(), from: vi.fn() }));
vi.mock("@supabase/ssr", () => ({ createServerClient: () => ({ auth: { getUser }, rpc, from }) }));
vi.mock("next/headers", () => ({ cookies: async () => ({ getAll: () => [], set: vi.fn() }) }));
vi.mock("@/lib/supabase/config", () => ({ supabaseUrl: "https://project.supabase.co", supabasePublishableKey: "sb_publishable_test" }));

function request(owner: string, body?: unknown) {
  return new Request("https://binder.example/api/binders", {
    headers: { "X-Binder-Owner": owner },
    method: body ? "POST" : "GET",
    body: body ? JSON.stringify(body) : undefined,
  });
}

it("rejects a guest or a request created by the previous account", async () => {
  getUser.mockResolvedValueOnce({ data: { user: null } }).mockResolvedValueOnce({ data: { user: { id: "new-owner" } } });
  expect((await GET(request("old-owner"))).status).toBe(401);
  expect((await POST(request("old-owner", { action: "delete" }))).status).toBe(401);
  expect(from).not.toHaveBeenCalled();
  expect(rpc).not.toHaveBeenCalled();
});

it("checks revisions via the authenticated RPC and reports conflicts without caching", async () => {
  getUser.mockResolvedValue({ data: { user: { id: "owner" } } });
  rpc.mockResolvedValue({ data: { conflict: true } });
  const { id, name, pages, assets, templateId, theme, createdAt, schemaVersion } = makeLayout();
  const document = { pages, assets, templateId, theme, createdAt, schemaVersion, cardSnapshots: [] };
  const response = await POST(request("owner", { action: "save", id, name, document, revision: 4 }));

  expect(rpc).toHaveBeenCalledWith("mutate_binder", {
    expected_owner: "owner", binder_id: id, action: "save", binder_name: name, binder_document: document, expected_revision: 4,
  });
  expect(response.status).toBe(409);
  expect(response.headers.get("Cache-Control")).toContain("no-store");
});

it("returns the account copy saved by the import RPC", async () => {
  getUser.mockResolvedValue({ data: { user: { id: "owner" } } });
  const id = `browser-${"a".repeat(64)}`;
  const { name, pages, assets, templateId, theme, createdAt, schemaVersion } = makeLayout();
  const document = { pages, assets, templateId, theme, createdAt, schemaVersion, cardSnapshots: [] };
  const binder = { id, name, document, revision: 1, updated_at: createdAt };
  rpc.mockResolvedValue({ data: { binder } });

  const response = await POST(request("owner", { action: "import", id, name, document, revision: null }));

  expect(response.status).toBe(200);
  expect(await response.json()).toEqual({ binder });
  expect(rpc).toHaveBeenCalledWith("mutate_binder", {
    expected_owner: "owner", binder_id: id, action: "import", binder_name: name, binder_document: document, expected_revision: null,
  });
});
