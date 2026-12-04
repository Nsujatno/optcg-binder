"use client";

import { Desktop } from "@phosphor-icons/react";
import { AccountControl } from "@/components/auth/account-control";

export function SmallScreenNotice() {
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
        <h2 className="mt-4 title-2 text-[#F5F5F5]">Switch to a larger screen</h2>
        <p className="mt-2 body-6 text-[#A3A3A3]">
          Open OPTCG Binder in a browser window at least 1024 pixels wide.
        </p>
        <div className="mt-4 empty:hidden">
          <AccountControl />
        </div>
      </div>
    </div>
  );
}
