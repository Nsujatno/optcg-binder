"use client";

import Link from "next/link";
import type { useBinderSync } from "@/hooks/use-binder-sync";
import type { useBrowserBinderImport } from "@/hooks/use-browser-binder-import";

const textButton = "ui-focus-ring ui-transition rounded-md border border-[#313131] px-3 py-2 button-xsm hover:bg-[#272727] disabled:opacity-50";

export function BinderCloudStatus({ sync, browserImport }: {
  sync: ReturnType<typeof useBinderSync>;
  browserImport: ReturnType<typeof useBrowserBinderImport>;
}) {
  const { copied, count, deferred, error, pending } = browserImport;
  const failed = sync.status === "error" || sync.status === "conflict";
  return (
    <div className="shrink-0 bg-[#181818] px-4 py-2">
      <div className="flex flex-wrap items-center gap-2 caption-5 text-[#A3A3A3]">
        <span role="status">
          {failed ? sync.message : sync.dirty ? "Saving changes…" : sync.message ?? "Cloud autosave on"}
        </span>
        {sync.status === "error" && <button className={textButton} onClick={sync.retry} type="button">Retry save</button>}
        {sync.needsSignIn && <Link className={textButton} href="/login" rel="noopener" target="_blank">Sign in again</Link>}
        {sync.status === "conflict" && <span>Export a JSON backup to keep your edits before reloading.</span>}
        {copied && <span role="status">Copied to your account. Your guest binders are still on this browser.</span>}
        {count > 0 && deferred && (
          <button className={textButton} onClick={browserImport.show} type="button">Save binders from this browser</button>
        )}
      </div>
      {count > 0 && !deferred && (
        <section className="mt-2 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#313131] bg-[#1F1F1F] p-3" data-ph-no-autocapture="">
          <div aria-live="polite">
            <h2 className="title-4 text-balance">Copy {count === 1 ? "your binder" : `your ${count} binders`} to your account?</h2>
            <p className="mt-1 caption-5 text-pretty text-[#A3A3A3]">
              Open your pages and uploaded art on any device you sign in to. The originals stay in this browser.
            </p>
            {error && <p className="mt-1 caption-5 text-rose-300" role="alert">{error}</p>}
          </div>
          <div className="flex gap-2">
            <button className={textButton} disabled={pending} onClick={browserImport.later} type="button">Later</button>
            <button
              className="ui-focus-ring ui-transition rounded-md bg-[#F5F5F5] px-3 py-2 button-xsm text-[#181818] hover:bg-white disabled:opacity-50"
              disabled={pending}
              onClick={() => void browserImport.save()}
              type="button"
            >
              {pending ? "Copying binders…" : error ? "Try again" : "Copy to my account"}
            </button>
          </div>
        </section>
      )}
    </div>
  );
}
