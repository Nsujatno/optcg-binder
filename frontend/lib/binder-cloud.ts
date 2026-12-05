import { BINDER_ART_BUCKET, type BinderDocument, type BinderMutation, type BinderMutationResult, type CloudAsset, type CloudBinder } from "@/lib/binder-cloud-types";
import { MAX_MICHI_STORED_BYTES, michiArtDataUrl, optimizeMichiArt } from "@/lib/michi-art";
import { getPlacementCardSnapshots } from "@/lib/planner-layout-selectors";
import { createLayout, loadPersistedState, STORAGE_KEY, type PersistedState } from "@/lib/planner";
import type { getSupabaseBrowserClient } from "@/lib/supabase/browser";
import { DEFAULT_THEME, type BinderLayout, type CardRecord, type UploadedAsset } from "@/lib/types";

export class CloudSaveError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

export function readBrowserBinders() {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const state = loadPersistedState();
    const starter = state.layouts[0];
    const untouched = state.layouts.length === 1 && starter.name === "Starter Binder"
      && starter.templateId === "3x3" && starter.pages.length === 1
      && !Object.keys(starter.pages[0].placements).length && !starter.pages[0].artRegions.length
      && Object.entries(DEFAULT_THEME).every(([key, color]) => starter.theme[key as keyof typeof DEFAULT_THEME] === color);
    return untouched ? null : { state };
  } catch {
    return null;
  }
}

export async function portableLayouts(layouts: BinderLayout[]) {
  return Promise.all(layouts.map(async (layout) => ({
    ...layout,
    assets: await Promise.all(layout.assets.map(async ({ storageKey, ...asset }) => {
      if (!storageKey) return asset;
      const blob = await (await fetch(asset.src)).blob();
      const src = await michiArtDataUrl(blob);
      return { ...asset, src };
    })),
  })));
}

async function digest(input: ArrayBuffer) {
  const bytes = await crypto.subtle.digest("SHA-256", input);
  return Array.from(new Uint8Array(bytes), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

export function browserBinderCopySignature({ layouts, cardSnapshots }: PersistedState) {
  return digest(new TextEncoder().encode(JSON.stringify([layouts, cardSnapshots])).buffer);
}

export function createBinderCloud(owner: string, supabase: NonNullable<ReturnType<typeof getSupabaseBrowserClient>>) {
  const bucket = supabase.storage.from(BINDER_ART_BUCKET);
  const controller = new AbortController();
  const images = new Map<string, Promise<string>>();
  const urls = new Set<string>();
  const uploaded = new WeakMap<UploadedAsset, CloudAsset>();
  const selectionKey = `one-piece-binder.active-layout.${owner}`;

  async function request<T>(mutation?: BinderMutation): Promise<T> {
    const response = await fetch("/api/binders", {
      method: mutation ? "POST" : "GET",
      headers: { "X-Binder-Owner": owner, ...(mutation ? { "Content-Type": "application/json" } : {}) },
      body: mutation ? JSON.stringify(mutation) : undefined,
      signal: controller.signal,
    });
    if (!response.ok) {
      const body = await response.json().catch(() => null);
      throw new CloudSaveError(body?.error || "Your account binders could not be reached.", response.status);
    }
    return response.json();
  }

  function imageUrl(key: string) {
    const cached = images.get(key);
    if (cached) return cached;
    const task = (async () => {
      const { data, error } = await bucket.download(`${owner}/${key}`, undefined, { signal: controller.signal });
      if (error) throw new Error("A Michi image could not be loaded. Please retry.");
      controller.signal.throwIfAborted();
      const url = URL.createObjectURL(data);
      urls.add(url);
      return url;
    })();
    images.set(key, task);
    void task.catch(() => images.delete(key));
    return task;
  }

  async function unpack(row: CloudBinder) {
    const { assets, cardSnapshots, ...document } = row.document;
    const layout: BinderLayout = {
      ...document,
      id: row.id,
      name: row.name,
      updatedAt: row.updated_at,
      assets: await Promise.all(assets.map(async (asset) => ({ ...asset, src: await imageUrl(asset.storageKey) }))),
    };
    return { layout, cardSnapshots, revision: row.revision };
  }

  async function upload(asset: UploadedAsset, force: boolean) {
    const { src, storageKey, ...metadata } = asset;
    const known = uploaded.get(asset) ?? (storageKey ? { ...metadata, storageKey } : undefined);
    if (known && !force) return known;
    if (!src.startsWith("data:") && !(storageKey && src.startsWith("blob:"))) {
      throw new Error("This Michi image could not be read. Re-upload the image to save it to your account.");
    }
    const original = await (await fetch(src, { signal: controller.signal })).blob();
    const { blob, width, height } = storageKey && original.size <= MAX_MICHI_STORED_BYTES
      ? { blob: original, width: asset.width, height: asset.height }
      : await optimizeMichiArt(original);
    const key = await digest(await blob.arrayBuffer());
    const path = `${owner}/${key}`;
    controller.signal.throwIfAborted();
    const { error } = await bucket.upload(path, blob, { contentType: blob.type, upsert: false });
    if (error && !(await bucket.exists(path)).data) {
      throw new Error("A Michi image could not be uploaded. Check the file type, size, or your connection and retry.");
    }
    const saved = { ...metadata, width, height, storageKey: key };
    uploaded.set(asset, saved);
    return saved;
  }

  async function pack(layout: BinderLayout, snapshots: CardRecord[], force = false): Promise<BinderDocument> {
    const { pages, templateId, theme, createdAt, schemaVersion } = layout;
    const usedIds = new Set(pages.flatMap((page) => page.artRegions.map((region) => region.assetId)));
    const assets = [];
    for (const asset of layout.assets) {
      if (!usedIds.has(asset.id)) continue;
      try {
        assets.push(await upload(asset, force));
      } catch (error) {
        const message = error instanceof Error ? error.message : "The image could not be saved.";
        throw new Error(`Artwork “${asset.name}” in “${layout.name}” could not be saved. ${message}`);
      }
    }
    return { pages, assets, templateId, theme, createdAt, schemaVersion, cardSnapshots: getPlacementCardSnapshots([layout], snapshots) };
  }

  async function mutate(mutation: BinderMutation) {
    const result = await request<BinderMutationResult>(mutation);
    if (result.unusedKeys?.length) {
      // Storage checks references again before each delete. Failed cleanup can be retried by a later save.
      void bucket.remove(result.unusedKeys.map((key) => `${owner}/${key}`)).catch(() => {});
    }
    return result.binder;
  }

  return {
    async load() {
      const rows = await request<CloudBinder[]>();
      const binders = await Promise.all(rows.map(unpack));
      const layouts = binders.length ? binders.map(({ layout }) => layout) : [createLayout()];
      let activeLayoutId = layouts[0].id;
      try {
        const selected = window.localStorage.getItem(selectionKey);
        if (selected && layouts.some(({ id }) => id === selected)) activeLayoutId = selected;
      } catch { /* Selection is optional when browser storage is unavailable. */ }
      const state: PersistedState = {
        layouts,
        activeLayoutId,
        cardSnapshots: binders.flatMap(({ cardSnapshots }) => cardSnapshots),
      };
      const revisions = new Map(binders.map(({ layout, revision }) => [layout.id, revision]));
      return { owner, state, revisions };
    },
    rememberSelection(id: string) {
      try { window.localStorage.setItem(selectionKey, id); }
      catch { /* Account saves can continue without browser preferences. */ }
    },
    async save(layout: BinderLayout, snapshots: CardRecord[], revision: number | null) {
      const input = { action: "save" as const, id: layout.id, name: layout.name, revision };
      async function packForSave(force = false) {
        try {
          return await pack(layout, snapshots, force);
        } catch (error) {
          // Packing and artwork uploads happen before a binder mutation is sent.
          throw new CloudSaveError(error instanceof Error ? error.message : "A binder image could not be saved.", 422);
        }
      }
      const document = await packForSave();
      try {
        return (await mutate({ ...input, document }))!.revision;
      } catch (error) {
        if (!(error instanceof CloudSaveError) || error.status !== 422) throw error;
        return (await mutate({ ...input, document: await packForSave(true) }))!.revision;
      }
    },
    async remove(id: string, revision: number) {
      await mutate({ action: "delete", id, revision });
    },
    async importBinder(layout: BinderLayout, snapshots: CardRecord[]) {
      const document = await pack(layout, snapshots);
      // Use the original binder identity and its content to make a retry deterministic.
      const key = await digest(new TextEncoder().encode(JSON.stringify([layout.id, layout.name, document])).buffer);
      const row = await mutate({ action: "import", id: `browser-${key}`, revision: null, name: layout.name, document });
      return unpack(row!);
    },
    close() {
      controller.abort();
      urls.forEach((url) => URL.revokeObjectURL(url));
      urls.clear();
      images.clear();
    },
  };
}

export type BinderCloud = ReturnType<typeof createBinderCloud>;
type BinderDraft = { state: PersistedState; sync: ReturnType<typeof createBinderSyncStore> };
export type BinderWorkspace = Awaited<ReturnType<BinderCloud["load"]>> & { cloud: BinderCloud; draft?: BinderDraft };

export type PendingBinderWrite =
  | { id: string; layout: BinderLayout; revision: number | null; snapshots: CardRecord[] }
  | { id: string; layout: null; revision: number };

type BinderSyncSnapshot = {
  saved: Map<string, { layout: BinderLayout; revision: number | null }>;
  conflicts: Map<string, string>;
  pending: PendingBinderWrite | null;
  saving: boolean;
  error?: string;
  needsSignIn?: boolean;
  savedOnce: boolean;
};

export function createBinderSyncStore(workspace?: BinderWorkspace) {
  let snapshot: BinderSyncSnapshot = {
    saved: new Map(workspace?.state.layouts.map((layout) => [
      layout.id, { layout, revision: workspace.revisions.get(layout.id) ?? null },
    ])),
    conflicts: new Map(),
    pending: null,
    saving: false,
    savedOnce: false,
  };
  const listeners = new Set<() => void>();

  return {
    getSnapshot: () => snapshot,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
    update(changes: Partial<BinderSyncSnapshot>) {
      snapshot = { ...snapshot, ...changes };
      listeners.forEach((listener) => listener());
    },
  };
}

// Keep pending account work in this tab across route and authentication changes.
const pendingWorkspaces = new Map<string, BinderWorkspace>();

export function getPendingBinderWorkspace(owner: string) {
  return pendingWorkspaces.get(owner);
}

export function rememberBinderDraft(workspace: BinderWorkspace, draft?: BinderDraft) {
  workspace.draft = draft;
  if (draft) pendingWorkspaces.set(workspace.owner, workspace);
  else if (pendingWorkspaces.get(workspace.owner) === workspace) pendingWorkspaces.delete(workspace.owner);
}
