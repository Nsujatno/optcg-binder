"use client";

import { useEffect } from "react";
import { X } from "@phosphor-icons/react";

type DeletePageModalProps = {
  open: boolean;
  pageNumber: number | null;
  onCancel: () => void;
  onConfirm: () => void;
};

export function DeletePageModal({
  open,
  pageNumber,
  onCancel,
  onConfirm,
}: DeletePageModalProps) {
  useEffect(() => {
    if (!open) {
      return;
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        onCancel();
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onCancel, open]);

  if (!open || pageNumber == null) {
    return null;
  }

  return (
    <div
      aria-modal="true"
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/75 p-4"
      onClick={onCancel}
      role="dialog"
    >
      <div
        className="w-full max-w-md rounded-xl border border-[#313131] bg-[#181818] p-6 shadow-2xl"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4">
          <h2 className="title-2 text-[#F5F5F5]">Delete Page {pageNumber}?</h2>
          <button
            aria-label="Close"
            className="ui-focus-ring ui-transition flex h-8 w-8 items-center justify-center rounded-md text-[#A3A3A3] hover:bg-[#272727] hover:text-[#F5F5F5]"
            onClick={onCancel}
            type="button"
          >
            <X size={16} weight="bold" />
          </button>
        </div>

        <p className="mt-2 body-6 text-[#A3A3A3]">
          This removes Page {pageNumber} along with its placed cards and Michi art. This action
          cannot be undone.
        </p>

        <div className="mt-6 flex justify-end gap-2">
          <button
            className="ui-focus-ring ui-transition flex h-8 items-center justify-center rounded-md border border-[#313131] bg-[#1F1F1F] px-3 button-sm text-[#F5F5F5] hover:bg-[#272727] active:scale-[0.98]"
            onClick={onCancel}
            type="button"
          >
            Cancel
          </button>
          <button
            className="ui-focus-ring ui-transition flex h-8 items-center justify-center rounded-md bg-rose-600 px-3 button-sm text-white hover:bg-rose-500 active:scale-[0.98]"
            onClick={onConfirm}
            type="button"
          >
            Delete page
          </button>
        </div>
      </div>
    </div>
  );
}
