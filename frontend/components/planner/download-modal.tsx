"use client";

import { useEffect } from "react";
import { DownloadSimple, X } from "@phosphor-icons/react";
import { analyticsAttributes } from "@/lib/analytics";
import type { DownloadScope } from "@/lib/binder-export";

type DownloadModalProps = {
  open: boolean;
  downloading: boolean;
  onClose: () => void;
  onDownload: (scope: DownloadScope) => void;
};

const downloadOptions: Array<{
  scope: DownloadScope;
  action: string;
  label: string;
  description: string;
}> = [
  {
    scope: "current-page",
    action: "download-page",
    label: "This page",
    description: "Download the active page as a single PNG image.",
  },
  {
    scope: "current-binder",
    action: "download-binder",
    label: "This binder",
    description: "Download every page in the active binder as separate PNG files.",
  },
  {
    scope: "all-binders",
    action: "download-all-binders",
    label: "All binders",
    description: "Download every page from every binder as separate PNG files.",
  },
];

export function DownloadModal({
  open,
  downloading,
  onClose,
  onDownload,
}: DownloadModalProps) {
  useEffect(() => {
    if (!open || downloading) {
      return;
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        onClose();
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [downloading, onClose, open]);

  if (!open) {
    return null;
  }

  return (
    <div
      aria-modal="true"
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/75 p-4"
      onClick={downloading ? undefined : onClose}
      role="dialog"
    >
      <div
        className="w-full max-w-lg rounded-xl border border-[#313131] bg-[#181818] p-6 shadow-2xl"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="title-2 text-[#F5F5F5]">Download pages</h2>
            <p className="mt-1 body-6 text-[#A3A3A3]">
              Choose which binder pages to export. Each page downloads as a PNG image.
            </p>
          </div>
          <button
            aria-label="Close"
            className="ui-focus-ring ui-transition flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-[#A3A3A3] hover:bg-[#272727] hover:text-[#F5F5F5] disabled:cursor-not-allowed disabled:opacity-45"
            disabled={downloading}
            onClick={onClose}
            type="button"
          >
            <X size={16} weight="bold" />
          </button>
        </div>

        <div className="mt-4 space-y-2">
          {downloadOptions.map((option) => (
            <button
              key={option.scope}
              {...analyticsAttributes(option.action)}
              className="ui-focus-ring ui-transition flex w-full items-center justify-between gap-4 rounded-lg border border-[#313131] bg-[#1F1F1F] p-4 text-left hover:border-[#525252] hover:bg-[#272727] active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-50"
              disabled={downloading}
              onClick={() => onDownload(option.scope)}
              type="button"
            >
              <div>
                <div className="body-4 text-[#F5F5F5]">{option.label}</div>
                <div className="mt-1 caption-2 text-[#A3A3A3]">{option.description}</div>
              </div>
              <DownloadSimple className="shrink-0 text-[#A3A3A3]" size={18} />
            </button>
          ))}
        </div>

        <div className="mt-6 flex items-center justify-between gap-4">
          <p className="caption-5 text-[#737373]">
            Remote card hosts must allow browser image export or the download can fail.
          </p>
          <button
            className="ui-focus-ring ui-transition flex h-8 shrink-0 items-center justify-center rounded-md border border-[#313131] bg-[#1F1F1F] px-3 button-sm text-[#F5F5F5] hover:bg-[#272727] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-45"
            disabled={downloading}
            onClick={onClose}
            type="button"
          >
            {downloading ? "Preparing..." : "Close"}
          </button>
        </div>
      </div>
    </div>
  );
}
