"use client";

import { useEffect } from "react";
import { X } from "@phosphor-icons/react";

type AboutModalProps = {
  open: boolean;
  onClose: () => void;
};

export function AboutModal({ open, onClose }: AboutModalProps) {
  useEffect(() => {
    if (!open) {
      return;
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        onClose();
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose, open]);

  if (!open) {
    return null;
  }

  return (
    <div
      aria-modal="true"
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/75 p-4"
      onClick={onClose}
      role="dialog"
    >
      <div
        className="w-full max-w-md rounded-xl border border-[#313131] bg-[#181818] p-6 shadow-2xl"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4">
          <h2 className="title-2 text-[#F5F5F5]">About OPTCG Binder</h2>
          <button
            aria-label="Close"
            className="ui-focus-ring ui-transition flex h-8 w-8 items-center justify-center rounded-md text-[#A3A3A3] hover:bg-[#272727] hover:text-[#F5F5F5]"
            onClick={onClose}
            type="button"
          >
            <X size={16} weight="bold" />
          </button>
        </div>

        <p className="mt-3 body-6 text-[#A3A3A3]">
          Card art and One Piece assets belong to Eiichiro Oda, Bandai, Shonen Jump, and Viz Media.
        </p>
        <p className="mt-3 body-6 text-[#A3A3A3]">
          Special thanks to domoslime for the API support.
        </p>
        <p className="mt-3 caption-5 text-[#737373]">
          Guest binders are stored in your browser. Sign in to save binders and Michi art to your account.
        </p>

        <div className="mt-6 flex justify-end">
          <button
            className="ui-focus-ring ui-transition flex h-8 items-center justify-center rounded-md border border-[#313131] bg-[#1F1F1F] px-3 button-sm text-[#F5F5F5] hover:bg-[#272727] active:scale-[0.98]"
            onClick={onClose}
            type="button"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
