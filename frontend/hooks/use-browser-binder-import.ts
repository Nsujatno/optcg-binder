"use client";

import { useEffect, useRef, useState } from "react";
import { captureAnalytics } from "@/lib/analytics";
import { browserBinderCopySignature, readBrowserBinders, type BinderWorkspace } from "@/lib/binder-cloud";

type ImportedBinder = Awaited<ReturnType<BinderWorkspace["cloud"]["importBinder"]>>;

export function useBrowserBinderImport(
  owner: string | undefined,
  workspace: BinderWorkspace | undefined,
  addBinders: (binders: ImportedBinder[]) => void,
) {
  const [offer, setOffer] = useState<ReturnType<typeof readBrowserBinders>>(null);
  const laterKey = `one-piece-binder.import-later.${owner}`;
  const copiedKey = `one-piece-binder.imported.${owner}`;
  const [deferred, setDeferred] = useState(() => {
    if (!owner) return false;
    try { return window.localStorage.getItem(laterKey) === "yes"; }
    catch { return false; }
  });
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);
  const offeredCount = offer?.state.layouts.length ?? 0;
  const offerVisible = offeredCount > 0 && !deferred;
  const wasVisible = useRef(false);

  useEffect(() => {
    if (offerVisible && !wasVisible.current) captureAnalytics("guest_import_shown", { binder_count: offeredCount });
    wasVisible.current = offerVisible;
  }, [offerVisible, offeredCount]);

  useEffect(() => {
    if (!workspace) return;
    const source = readBrowserBinders();
    if (!source) return;
    let current = true;
    void browserBinderCopySignature(source.state).then((signature) => {
      if (current && window.localStorage.getItem(copiedKey) !== signature) setOffer(source);
    }).catch(() => {
      if (current) setOffer(source);
    });
    return () => { current = false; };
  }, [copiedKey, workspace]);

  async function save() {
    if (!workspace || pending) return;
    const source = readBrowserBinders();
    setOffer(source);
    if (!source) return;
    setPending(true);
    setError("");
    setCopied(false);
    captureAnalytics("guest_import_started", { binder_count: source.state.layouts.length });

    try {
      const binders = [];
      for (const layout of source.state.layouts) {
        binders.push(await workspace.cloud.importBinder(layout, source.state.cardSnapshots ?? []));
      }
      addBinders(binders);
      try {
        window.localStorage.setItem(copiedKey, await browserBinderCopySignature(source.state));
      } catch {
        // Cloud copies remain available if browser preferences cannot be saved.
      }
      setOffer(null);
      setCopied(true);
      captureAnalytics("guest_import_completed", { binder_count: binders.length });
    } catch (failure) {
      captureAnalytics("guest_import_failed", { binder_count: source.state.layouts.length });
      setError(failure instanceof Error ? failure.message : "Could not save the binders. Please try again.");
    } finally {
      setPending(false);
    }
  }

  return {
    count: offeredCount,
    deferred,
    pending,
    error,
    copied,
    save,
    later() {
      captureAnalytics("guest_import_deferred", { binder_count: offeredCount });
      setDeferred(true);
      setError("");
      try { window.localStorage.setItem(laterKey, "yes"); }
      catch { /* Dismissal still applies in this tab. */ }
    },
    show() {
      setDeferred(false);
      try { window.localStorage.removeItem(laterKey); }
      catch { /* The offer can still be opened in this tab. */ }
    },
  };
}
