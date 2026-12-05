"use client";

import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { CloudSaveError, createBinderSyncStore, type BinderWorkspace, type PendingBinderWrite } from "@/lib/binder-cloud";
import type { BinderLayout, CardRecord } from "@/lib/types";

export function useBinderSync(workspace: BinderWorkspace | undefined, layouts: BinderLayout[], snapshots: CardRecord[]) {
  const [store] = useState(() => workspace?.draft?.sync ?? createBinderSyncStore(workspace));
  const { saved, conflicts, pending, saving, error, needsSignIn, savedOnce } = useSyncExternalStore(
    store.subscribe, store.getSnapshot, store.getSnapshot,
  );
  const mounted = useRef(false);
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  const activeIds = useMemo(() => new Set(layouts.map(({ id }) => id)), [layouts]);
  const dirty = Boolean(workspace && layouts.length && (
    pending || layouts.some((layout) => saved.get(layout.id)?.layout !== layout)
    || [...saved].some(([id, { revision }]) => revision !== null && !activeIds.has(id))
  ));

  useEffect(() => {
    if (!workspace || !dirty || saving || error) return;

    const writes: PendingBinderWrite[] = [];
    if (pending) {
      // Replay the original write before building new writes with its revision.
      writes.push(pending);
    } else {
      for (const layout of layouts) {
        const previous = saved.get(layout.id);
        if (layout === previous?.layout && (previous.revision !== null || layouts.length === 1)) continue;
        if (!conflicts.has(layout.id)) writes.push({ id: layout.id, layout, revision: previous?.revision ?? null, snapshots });
      }
      for (const [id, { revision }] of saved) {
        if (!activeIds.has(id) && revision !== null && !conflicts.has(id)) writes.push({ id, layout: null, revision });
      }
    }
    if (!writes.length) return;

    const timer = window.setTimeout(async () => {
      if (store.getSnapshot().saving) return;
      store.update({ saving: true });
      try {
        for (const write of writes) {
          if (!mounted.current) break;
          store.update({ pending: write });
          const { id, layout, revision } = write;
          try {
            let acknowledged;
            if (layout) {
              acknowledged = { layout, revision: await workspace.cloud.save(layout, write.snapshots, revision) };
            } else {
              await workspace.cloud.remove(id, revision);
            }
            const nextSaved = new Map(store.getSnapshot().saved);
            if (acknowledged) nextSaved.set(id, acknowledged);
            else nextSaved.delete(id);
            store.update({ saved: nextSaved, pending: null, savedOnce: true });
          } catch (error) {
            if (!(error instanceof CloudSaveError) || error.status !== 409) throw error;
            const nextConflicts = new Map(store.getSnapshot().conflicts).set(id, error.message);
            store.update({ conflicts: nextConflicts, pending: null });
          }
        }
      } catch (failure) {
        const rejected = failure instanceof CloudSaveError && [400, 401, 422].includes(failure.status);
        store.update({
          pending: rejected ? null : store.getSnapshot().pending,
          error: failure instanceof Error && failure.message ? failure.message : "Changes could not be saved.",
          needsSignIn: failure instanceof CloudSaveError && failure.status === 401,
        });
      } finally {
        store.update({ saving: false });
      }
    }, 300);
    return () => window.clearTimeout(timer);
  }, [activeIds, conflicts, dirty, error, layouts, pending, saved, saving, snapshots, store, workspace]);

  useEffect(() => {
    if (!dirty) return;
    function keepEdits(event: BeforeUnloadEvent) {
      event.preventDefault();
      event.returnValue = true;
    }
    window.addEventListener("beforeunload", keepEdits);
    return () => window.removeEventListener("beforeunload", keepEdits);
  }, [dirty]);

  const status = error ? "error" : conflicts.size ? "conflict" : saving ? "saving" : "ready";
  return {
    store,
    dirty,
    status,
    message: error ?? conflicts.values().next().value ?? (savedOnce ? "All changes saved" : undefined),
    needsSignIn,
    retry: () => store.update({ error: undefined, needsSignIn: false }),
    registerImported(layout: BinderLayout, revision: number) {
      store.update({ saved: new Map(store.getSnapshot().saved).set(layout.id, { layout, revision }) });
    },
  };
}
