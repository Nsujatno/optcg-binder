"use client";

import { useState } from "react";
import { Desktop } from "@phosphor-icons/react";

export function SmallScreenNotice() {
  const [dismissed, setDismissed] = useState(false);

  if (dismissed) {
    return null;
  }

  return (
    <div
      aria-label="Desktop notice"
      className="fixed inset-0 z-[150] flex items-center justify-center bg-[#181818] p-6 lg:hidden"
      role="region"
    >
      <div className="w-full max-w-sm rounded-xl border border-[#313131] bg-[#1F1F1F] p-6 text-center shadow-2xl">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-lg border border-[#313131] bg-[#181818] text-[#F5F5F5]">
          <Desktop size={24} />
        </div>
        <h2 className="mt-4 title-2 text-[#F5F5F5]">Best on desktop</h2>
        <p className="mt-2 body-6 text-[#A3A3A3]">
          OPTCG Binder is designed for screens at 1024px or wider so your pages, binder canvas, and
          inspector stay visible together.
        </p>
        <button
          className="ui-focus-ring ui-transition mt-6 inline-flex h-8 items-center justify-center rounded-md bg-[#FFFFFF] px-3 button-sm text-[#000000] hover:bg-[#E5E5E5] active:scale-[0.98]"
          onClick={() => setDismissed(true)}
          type="button"
        >
          Continue anyway
        </button>
      </div>
    </div>
  );
}
