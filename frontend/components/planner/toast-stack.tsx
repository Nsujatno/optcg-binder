"use client";

import { X } from "@phosphor-icons/react";

type Toast = {
  id: string;
  message: string;
  variant: "error" | "warning" | "info";
};

type ToastStackProps = {
  toasts: Toast[];
  dismissToast: (id: string) => void;
};

export function ToastStack({ toasts, dismissToast }: ToastStackProps) {
  if (!toasts.length) {
    return null;
  }

  return (
    <div className="pointer-events-none fixed right-4 bottom-4 z-[120] flex w-full max-w-sm flex-col gap-2">
      {toasts.map((toast) => (
        <div
          key={toast.id}
          className={`pointer-events-auto rounded-lg border bg-[#1F1F1F] px-3 py-3 body-6 shadow-2xl ${
            toast.variant === "warning"
              ? "border-amber-400/40 text-amber-100"
              : toast.variant === "info"
                ? "border-[#313131] text-[#F5F5F5]"
                : "border-rose-400/40 text-rose-100"
          }`}
          role="alert"
        >
          <div className="flex items-start justify-between gap-3">
            <p>{toast.message}</p>
            <button
              aria-label="Dismiss notification"
              className="ui-focus-ring ui-transition flex h-6 w-6 shrink-0 items-center justify-center rounded text-[#A3A3A3] hover:bg-[#272727] hover:text-[#F5F5F5]"
              onClick={() => dismissToast(toast.id)}
              type="button"
            >
              <X size={14} weight="bold" />
            </button>
          </div>
        </div>
      ))}
    </div>
  );
}
