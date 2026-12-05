import { act, renderHook, waitFor } from "@testing-library/react";
import { webcrypto } from "node:crypto";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { makeArtRegion, makeAsset, makeCard, makeLayout, makePage } from "@/__tests__/fixtures";
import { useBrowserBinderImport } from "@/hooks/use-browser-binder-import";
import { useLayoutManager } from "@/hooks/use-layout-manager";
import { CloudSaveError, createBinderCloud, getPendingBinderWorkspace, portableLayouts, readBrowserBinders, type BinderCloud, type BinderWorkspace } from "@/lib/binder-cloud";
import type { BinderMutation } from "@/lib/binder-cloud-types";
import { STORAGE_KEY } from "@/lib/planner";

vi.mock("@vercel/analytics", () => ({ track: vi.fn() }));

beforeEach(() => window.localStorage.clear());
afterEach(() => vi.unstubAllGlobals());

function workspaceWith(layouts = [makeLayout()], revisions = new Map([[layouts[0].id, 1]])) {
  const cloud = {
    save: vi.fn<BinderCloud["save"]>().mockResolvedValue(2),
    remove: vi.fn<BinderCloud["remove"]>().mockResolvedValue(undefined),
    importBinder: vi.fn<BinderCloud["importBinder"]>(),
    load: vi.fn<BinderCloud["load"]>(),
    rememberSelection: vi.fn<BinderCloud["rememberSelection"]>(),
    close: vi.fn<BinderCloud["close"]>(),
  };
  const state = { layouts, activeLayoutId: layouts[0].id, cardSnapshots: [] };
  return { owner: crypto.randomUUID(), state, revisions, cloud } satisfies BinderWorkspace;
}

it("saves only the edited account binder with its revision and keeps guest storage separate", async () => {
  const guest = makeLayout({ id: "guest" });
  const raw = JSON.stringify({ layouts: [guest], activeLayoutId: guest.id });
  window.localStorage.setItem(STORAGE_KEY, raw);
  const first = makeLayout();
  const second = makeLayout({ id: "second" });
  const workspace = workspaceWith([first, second], new Map([[first.id, 4], [second.id, 7]]));
  workspace.cloud.save.mockResolvedValue(5);
  const card = makeCard("alt-printing");
  const { result } = renderHook(() => useLayoutManager([card], undefined, workspace));

  expect(result.current.layouts.map(({ id }) => id)).toEqual([first.id, second.id]);
  act(() => result.current.placeCardInSlot("0-1", card.id));
  await waitFor(() => expect(workspace.cloud.save).toHaveBeenCalledTimes(1));
  expect(workspace.cloud.save).toHaveBeenCalledWith(expect.objectContaining({
    id: first.id, pages: [expect.objectContaining({ placements: { "0-1": card.id } })],
  }), [card], 4);

  act(() => result.current.addPage());
  await waitFor(() => expect(workspace.cloud.save).toHaveBeenCalledTimes(2));
  expect(workspace.cloud.save.mock.calls[1][2]).toBe(5);
  expect(window.localStorage.getItem(STORAGE_KEY)).toBe(raw);
});

it("restores pending account edits when the editor is reopened after leaving", async () => {
  const workspace = workspaceWith();
  const editor = renderHook(() => useLayoutManager([], undefined, workspace));
  act(() => editor.result.current.addPage());
  expect(editor.result.current.cloudSave.dirty).toBe(true);
  editor.unmount();

  expect(getPendingBinderWorkspace("another-owner")).toBeUndefined();
  const pending = getPendingBinderWorkspace(workspace.owner);
  const reopened = renderHook(() => useLayoutManager([], undefined, pending));
  expect(reopened.result.current.activeLayout?.pages).toHaveLength(2);
  await waitFor(() => expect(reopened.result.current.cloudSave.dirty).toBe(false));
  expect(workspace.cloud.save).toHaveBeenCalledTimes(1);
  expect(workspace.cloud.save.mock.calls[0][0].pages).toHaveLength(2);
  expect(getPendingBinderWorkspace(workspace.owner)).toBeUndefined();
});

it("keeps one in-flight save when the account editor is reopened", async () => {
  const workspace = workspaceWith();
  const originalSave = Promise.withResolvers<number>();
  workspace.cloud.save.mockReturnValueOnce(originalSave.promise).mockResolvedValue(3);
  const editor = renderHook(() => useLayoutManager([], undefined, workspace));
  act(() => editor.result.current.addPage());
  await waitFor(() => expect(workspace.cloud.save).toHaveBeenCalledTimes(1));
  editor.unmount();

  const pending = getPendingBinderWorkspace(workspace.owner);
  const reopened = renderHook(() => useLayoutManager([], undefined, pending));
  expect(reopened.result.current.activeLayout?.pages).toHaveLength(2);
  act(() => reopened.result.current.addPage());
  await act(async () => originalSave.resolve(2));

  await waitFor(() => expect(reopened.result.current.cloudSave.dirty).toBe(false));
  expect(workspace.cloud.save).toHaveBeenCalledTimes(2);
  expect(workspace.cloud.save.mock.calls[1][0].pages).toHaveLength(3);
  expect(workspace.cloud.save.mock.calls[1][2]).toBe(2);
});

it("keeps local edits visible after a conflicting cloud save", async () => {
  const workspace = workspaceWith();
  workspace.cloud.save.mockRejectedValue(new CloudSaveError("This binder changed on another device or tab.", 409));
  const { result } = renderHook(() => useLayoutManager([], undefined, workspace));

  act(() => result.current.addPage());
  await waitFor(() => expect(result.current.cloudSave.status).toBe("conflict"));
  expect(result.current.cloudSave.dirty).toBe(true);
  expect(result.current.activeLayout?.pages).toHaveLength(2);
  expect(workspace.cloud.save).toHaveBeenCalledTimes(1);
});

it("continues saving other binders when one binder has a conflict", async () => {
  const first = makeLayout();
  const second = makeLayout({ id: "second" });
  const workspace = workspaceWith([first, second], new Map([[first.id, 1], [second.id, 3]]));
  workspace.cloud.save.mockRejectedValueOnce(new CloudSaveError("This binder changed on another device or tab.", 409));
  const { result } = renderHook(() => useLayoutManager([], undefined, workspace));

  act(() => result.current.addPage());
  await waitFor(() => expect(result.current.cloudSave.status).toBe("conflict"));
  act(() => result.current.setActiveLayoutId(second.id));
  act(() => result.current.addPage());

  await waitFor(() => expect(workspace.cloud.save).toHaveBeenCalledTimes(2));
  expect(workspace.cloud.save.mock.calls[1][0]).toMatchObject({ id: second.id, pages: expect.any(Array) });
  expect(workspace.cloud.save.mock.calls[1][0].pages).toHaveLength(2);
  expect(workspace.cloud.save.mock.calls[1][2]).toBe(3);
  expect(result.current.cloudSave.status).toBe("conflict");
});

it("replays a committed save whose response was lost before saving newer edits", async () => {
  const workspace = workspaceWith();
  const { result } = renderHook(() => useLayoutManager([], undefined, workspace));
  workspace.cloud.save
    .mockRejectedValueOnce(new Error("Connection lost after commit"))
    .mockImplementationOnce(async (layout, _snapshots, revision) => {
      if (layout.pages.length === 2 && revision === 1) return 2;
      throw new CloudSaveError("This binder changed on another device or tab.", 409);
    })
    .mockResolvedValueOnce(3);

  act(() => result.current.addPage());
  await waitFor(() => expect(result.current.cloudSave.status).toBe("error"));
  act(() => result.current.addPage());
  act(() => result.current.cloudSave.retry());

  await waitFor(() => expect(result.current.cloudSave.dirty).toBe(false), { timeout: 2000 });
  const [original, replay, newer] = workspace.cloud.save.mock.calls;
  expect(replay).toEqual(original);
  expect(newer[0].pages).toHaveLength(3);
  expect(newer[2]).toBe(2);
});

it("saves the corrected edit after a definitively rejected write", async () => {
  const workspace = workspaceWith();
  workspace.cloud.save.mockRejectedValueOnce(new CloudSaveError("The binder could not be read.", 400));
  const { result } = renderHook(() => useLayoutManager([], undefined, workspace));
  act(() => result.current.addPage());
  await waitFor(() => expect(result.current.cloudSave.status).toBe("error"));

  act(() => result.current.addPage());
  act(() => result.current.cloudSave.retry());
  await waitFor(() => expect(result.current.cloudSave.dirty).toBe(false));
  expect(workspace.cloud.save).toHaveBeenCalledTimes(2);
  expect(workspace.cloud.save.mock.calls[1][0].pages).toHaveLength(3);
  expect(workspace.cloud.save.mock.calls[1][2]).toBe(1);
});

it("skips an untouched starter and offers to copy edited guest binders only on request", async () => {
  vi.stubGlobal("crypto", webcrypto);
  const starter = makeLayout({ name: "Starter Binder" });
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify({ layouts: [starter], activeLayoutId: starter.id }));
  expect(readBrowserBinders()).toBeNull();

  const guest = makeLayout({ id: "guest" });
  const raw = JSON.stringify({ layouts: [guest], activeLayoutId: guest.id });
  window.localStorage.setItem(STORAGE_KEY, raw);
  const workspace = workspaceWith();
  const add = vi.fn();
  const imported = { layout: { ...guest, id: "imported" }, cardSnapshots: [], revision: 1 };
  workspace.cloud.importBinder.mockRejectedValueOnce(new Error("Connection lost")).mockResolvedValueOnce(imported);
  const { result } = renderHook(() => useBrowserBinderImport("owner", workspace, add));

  await waitFor(() => expect(result.current.count).toBe(1));
  expect(workspace.cloud.importBinder).not.toHaveBeenCalled();
  act(() => result.current.later());
  expect(result.current.deferred).toBe(true);
  await act(async () => result.current.save());
  expect(result.current.error).toBe("Connection lost");
  expect(window.localStorage.getItem(STORAGE_KEY)).toBe(raw);
  expect(add).not.toHaveBeenCalled();
  await act(async () => result.current.save());
  expect(add).toHaveBeenCalledWith([imported]);
  expect(window.localStorage.getItem(STORAGE_KEY)).toBe(raw);
  expect(result.current.count).toBe(0);
  expect(result.current.copied).toBe(true);

  const readStorage = vi.spyOn(Storage.prototype, "getItem");
  const reopened = renderHook(() => useBrowserBinderImport("owner", workspace, add));
  await waitFor(() => expect(readStorage).toHaveBeenCalledWith("one-piece-binder.imported.owner"));
  expect(reopened.result.current.count).toBe(0);

  const differentAccount = renderHook(() => useBrowserBinderImport("other-owner", workspace, add));
  await waitFor(() => expect(differentAccount.result.current.count).toBe(1));
});

it("uploads art separately, keeps crop and printing data, and retries import with the same ID", async () => {
  vi.stubGlobal("crypto", webcrypto);
  const nativeFetch = globalThis.fetch;
  const mutations: BinderMutation[] = [];
  const file = makeAsset("asset-1", { src: "data:image/png;base64,AA==" });
  const layout = makeLayout({ assets: [file], pages: [makePage("first", {
    placements: { "0-1": "print-alt" },
    artRegions: [makeArtRegion({ crop: { x: 0.2, y: 0.4 }, rotation: 90 })],
  }), makePage("second")] });
  const card = makeCard("print-alt");
  const blob = new Blob(["optimized artwork"], { type: "image/webp" });
  vi.stubGlobal("Image", class {
    naturalWidth = 4096;
    naturalHeight = 2048;
    async decode() {}
  });
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({ drawImage: vi.fn() } as unknown as CanvasRenderingContext2D);
  vi.spyOn(HTMLCanvasElement.prototype, "toBlob").mockImplementation((callback) => callback(blob));
  vi.stubGlobal("URL", class extends URL {
    static createObjectURL = vi.fn(() => "blob:private-art");
    static revokeObjectURL = vi.fn();
  });
  vi.stubGlobal("fetch", vi.fn(async (url, options) => {
    if (url === file.src) return nativeFetch(url);
    expect(url).toBe("/api/binders");
    expect(options.headers["X-Binder-Owner"]).toBe("owner");
    const mutation = JSON.parse(options.body) as BinderMutation;
    if (mutation.action === "delete") throw new Error("Unexpected delete");
    mutations.push(mutation);
    return Response.json({ binder: { ...mutation, revision: 1, updated_at: layout.updatedAt } });
  }));

  const bucket = { upload: vi.fn().mockResolvedValue({ error: null }), download: vi.fn().mockResolvedValue({ data: blob }) };
  const cloud = createBinderCloud("owner", { storage: { from: () => bucket } } as unknown as Parameters<typeof createBinderCloud>[1]);
  const imported = await cloud.importBinder(layout, [card]);
  await cloud.importBinder(layout, [card]);

  expect(mutations[0]).toEqual(mutations[1]);
  expect(mutations[0]).toMatchObject({ id: expect.stringMatching(/^browser-[a-f0-9]{64}$/), document: { pages: layout.pages, cardSnapshots: [card] } });
  expect(JSON.stringify(mutations[0])).not.toContain("data:image");
  expect(bucket.upload).toHaveBeenCalledWith(expect.stringMatching(/^owner\/[a-f0-9]{64}$/), blob, { contentType: "image/webp", upsert: false });
  expect(imported.layout.assets[0]).toMatchObject({ width: 2048, height: 1024 });
  expect(imported.layout.assets[0].src).toBe("blob:private-art");
  expect(imported.layout.pages).toEqual(layout.pages);
  expect(bucket.download).toHaveBeenCalledTimes(1);
  cloud.close();
  expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:private-art");
});

it("embeds private art in JSON backups for import without an account", async () => {
  const asset = makeAsset("asset-1", { src: "blob:private-art", storageKey: "a".repeat(64) });
  const image = new Blob([new Uint8Array([0])], { type: "image/png" });
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ blob: async () => image }));

  const [layout] = await portableLayouts([makeLayout({ assets: [asset] })]);
  expect(layout.assets).toEqual([makeAsset("asset-1", { src: "data:image/png;base64,AA==" })]);
});
