"use client";

import { useId, useLayoutEffect, useRef } from "react";
import { X } from "@phosphor-icons/react";
import { analyticsAttributes } from "@/lib/analytics";

type DeletePageModalProps = {
  pageNumber: number;
  onCancel: () => void;
  onConfirm: () => void;
};

export function DeletePageModal({
  pageNumber,
  onCancel,
  onConfirm,
}: DeletePageModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const titleId = useId();

  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    dialog.showModal();
    cancelRef.current?.focus();
    return () => dialog.close();
  }, []);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      className="fixed inset-0 m-auto w-[calc(100%-2rem)] max-w-md rounded-xl border border-[#313131] bg-[#181818] p-6 shadow-2xl backdrop:bg-black/75"
      onCancel={(event) => {
        event.preventDefault();
        onCancel();
      }}
      onClick={(event) => {
        if (event.target !== event.currentTarget) return;
        const bounds = event.currentTarget.getBoundingClientRect();
        if (
          event.clientX < bounds.left ||
          event.clientX > bounds.right ||
          event.clientY < bounds.top ||
          event.clientY > bounds.bottom
        ) {
          onCancel();
        }
      }}
      onKeyDown={(event) => {
        if (event.key === "Escape") event.stopPropagation();
      }}
    >
      <div>
        <div className="flex items-start justify-between gap-4">
          <h2 className="title-2 text-[#F5F5F5]" id={titleId}>Delete Page {pageNumber}?</h2>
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
            ref={cancelRef}
            className="ui-focus-ring ui-transition flex h-8 items-center justify-center rounded-md border border-[#313131] bg-[#1F1F1F] px-3 button-sm text-[#F5F5F5] hover:bg-[#272727] active:scale-[0.98]"
            onClick={onCancel}
            type="button"
          >
            Cancel
          </button>
          <button
            {...analyticsAttributes("delete-page")}
            className="ui-focus-ring ui-transition flex h-8 items-center justify-center rounded-md bg-rose-600 px-3 button-sm text-white hover:bg-rose-500 active:scale-[0.98]"
            onClick={onConfirm}
            type="button"
          >
            Delete page
          </button>
        </div>
      </div>
    </dialog>
  );
}
