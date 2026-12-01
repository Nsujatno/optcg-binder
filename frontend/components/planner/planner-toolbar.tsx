"use client";

import { useEffect, useRef, useState } from "react";
import {
  CaretDown,
  CaretLeft,
  CaretRight,
  Check,
  DotsThree,
  DownloadSimple,
  Export,
  Plus,
  SquaresFour,
  Trash,
  UploadSimple,
} from "@phosphor-icons/react";
import { analyticsAttributes } from "@/lib/analytics";
import { formatPrice, type TemplateResizeValidation } from "@/lib/planner";
import {
  BINDER_TEMPLATES,
  type BinderTemplate,
  type BinderTemplateId,
} from "@/lib/types";

export type CanvasZoomMode = "fit" | "actual";

type PlannerToolbarProps = {
  activePageIndex: number;
  totalPages: number;
  activePageTotal: number;
  goToPreviousPage: () => void;
  goToNextPage: () => void;
  zoomMode: CanvasZoomMode;
  setZoomMode: (mode: CanvasZoomMode) => void;
  activeTemplate: BinderTemplate;
  activeTemplateId: BinderTemplateId;
  templateValidationById: Map<BinderTemplateId, TemplateResizeValidation>;
  setTemplate: (templateId: BinderTemplateId) => void;
  openAddCards: () => void;
  openDownload: () => void;
  triggerImport: () => void;
  exportLayouts: () => void;
  openClearPage: () => void;
};

export function PlannerToolbar({
  activePageIndex,
  totalPages,
  activePageTotal,
  goToPreviousPage,
  goToNextPage,
  zoomMode,
  setZoomMode,
  activeTemplate,
  activeTemplateId,
  templateValidationById,
  setTemplate,
  openAddCards,
  openDownload,
  triggerImport,
  exportLayouts,
  openClearPage,
}: PlannerToolbarProps) {
  const [openMenu, setOpenMenu] = useState<"grid" | "more" | null>(null);
  const gridMenuRef = useRef<HTMLDivElement | null>(null);
  const moreMenuRef = useRef<HTMLDivElement | null>(null);

  const canGoPrevious = activePageIndex > 0;
  const canGoNext = activePageIndex < totalPages - 1;

  useEffect(() => {
    if (!openMenu) {
      return;
    }

    function handleMouseDown(event: MouseEvent) {
      const target = event.target as Node;
      if (
        openMenu === "grid" &&
        gridMenuRef.current &&
        !gridMenuRef.current.contains(target)
      ) {
        setOpenMenu(null);
      }
      if (
        openMenu === "more" &&
        moreMenuRef.current &&
        !moreMenuRef.current.contains(target)
      ) {
        setOpenMenu(null);
      }
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOpenMenu(null);
      }
    }

    document.addEventListener("mousedown", handleMouseDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleMouseDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [openMenu]);

  return (
    <header className="@container relative z-40 flex h-12 shrink-0 items-center justify-between gap-2 border-b border-[#313131] bg-[#181818] px-3 @[760px]:gap-4 @[760px]:px-4">
      <div className="flex min-w-0 shrink-0 items-center gap-2 @[760px]:gap-3">
        <div className="flex shrink-0 items-center gap-1">
          <div className="group relative">
            <button
              aria-label="Previous page"
              className="ui-focus-ring ui-transition flex h-7 w-7 items-center justify-center rounded-md text-[#F5F5F5] hover:bg-[#272727] active:scale-[0.98] disabled:cursor-not-allowed disabled:text-[#737373] disabled:hover:bg-transparent disabled:active:scale-100 @[760px]:h-8 @[760px]:w-8"
              disabled={!canGoPrevious}
              onClick={goToPreviousPage}
              type="button"
            >
              <CaretLeft className="h-3.5 w-3.5 @[760px]:h-4 @[760px]:w-4" weight="bold" />
            </button>
            <div className="pointer-events-none absolute top-[calc(100%+4px)] left-0 z-50 whitespace-nowrap rounded-md border border-[#313131] bg-[#000000] px-2 py-1 caption-4 text-[#F5F5F5] opacity-0 shadow-lg transition-opacity duration-200 group-hover:opacity-100">
              Previous page
            </div>
          </div>

          <span className="caption-4 whitespace-nowrap px-1 tabular-nums text-[#F5F5F5] @[760px]:body-5 @[760px]:px-2">
            {totalPages > 0 ? `Page ${activePageIndex + 1} of ${totalPages}` : "No pages"}
          </span>

          <div className="group relative">
            <button
              aria-label="Next page"
              className="ui-focus-ring ui-transition flex h-7 w-7 items-center justify-center rounded-md text-[#F5F5F5] hover:bg-[#272727] active:scale-[0.98] disabled:cursor-not-allowed disabled:text-[#737373] disabled:hover:bg-transparent disabled:active:scale-100 @[760px]:h-8 @[760px]:w-8"
              disabled={!canGoNext}
              onClick={goToNextPage}
              type="button"
            >
              <CaretRight className="h-3.5 w-3.5 @[760px]:h-4 @[760px]:w-4" weight="bold" />
            </button>
            <div className="pointer-events-none absolute top-[calc(100%+4px)] left-0 z-50 whitespace-nowrap rounded-md border border-[#313131] bg-[#000000] px-2 py-1 caption-4 text-[#F5F5F5] opacity-0 shadow-lg transition-opacity duration-200 group-hover:opacity-100">
              Next page
            </div>
          </div>
        </div>

        <div aria-hidden="true" className="h-4 w-px shrink-0 bg-[#313131]" />

        <span
          className="caption-4 shrink-0 whitespace-nowrap tabular-nums text-emerald-400 @[760px]:body-5"
          title="Estimated value of cards on this page"
        >
          {formatPrice(activePageTotal)}
        </span>
      </div>

      <div className="flex shrink-0 items-center gap-1 @[760px]:gap-2">
        <div
          aria-label="Canvas zoom"
          className="flex h-7 shrink-0 items-center rounded-md border border-[#313131] bg-[#1F1F1F] p-[2px] @[760px]:h-8"
          role="group"
        >
          <button
            aria-pressed={zoomMode === "fit"}
            className={`ui-focus-ring ui-transition flex h-full items-center whitespace-nowrap rounded px-1 button-xsm @[760px]:px-2 ${
              zoomMode === "fit"
                ? "bg-[#313131] text-[#F5F5F5]"
                : "text-[#A3A3A3] hover:text-[#F5F5F5]"
            }`}
            onClick={() => setZoomMode("fit")}
            title="Fit entire page on screen"
            type="button"
          >
            Fit
          </button>
          <button
            aria-pressed={zoomMode === "actual"}
            className={`ui-focus-ring ui-transition flex h-full items-center whitespace-nowrap rounded px-1 button-xsm tabular-nums @[760px]:px-2 ${
              zoomMode === "actual"
                ? "bg-[#313131] text-[#F5F5F5]"
                : "text-[#A3A3A3] hover:text-[#F5F5F5]"
            }`}
            onClick={() => setZoomMode("actual")}
            title="View cards at full size"
            type="button"
          >
            100%
          </button>
        </div>

        <div ref={gridMenuRef} className="relative shrink-0">
          <button
            aria-expanded={openMenu === "grid"}
            aria-haspopup="menu"
            className="ui-focus-ring ui-transition flex h-7 items-center gap-1 whitespace-nowrap rounded-md border border-[#313131] bg-[#1F1F1F] px-2 button-xsm text-[#F5F5F5] hover:bg-[#272727] active:scale-[0.98] @[760px]:h-8 @[760px]:gap-2 @[760px]:px-3 @[760px]:button-sm"
            onClick={() => setOpenMenu((current) => (current === "grid" ? null : "grid"))}
            type="button"
          >
            <SquaresFour className="h-3.5 w-3.5 shrink-0 @[760px]:h-4 @[760px]:w-4" />
            <span className="tabular-nums">
              {activeTemplate.rows}×{activeTemplate.cols}
            </span>
            <CaretDown
              className={`ui-transition shrink-0 text-[#A3A3A3] ${
                openMenu === "grid" ? "rotate-180" : ""
              }`}
              size={12}
              weight="bold"
            />
          </button>

          {openMenu === "grid" ? (
            <div
              className="absolute right-0 top-[calc(100%+4px)] z-50 w-56 rounded-lg border border-[#313131] bg-[#1F1F1F] p-1 shadow-2xl"
              role="menu"
            >
              <div className="px-2 py-1 caption-4 text-[#A3A3A3]">Grid size</div>
              {BINDER_TEMPLATES.map((template) => {
                const validation = templateValidationById.get(template.id);
                const isDisabled = validation ? !validation.canApply : false;
                const isActive = activeTemplateId === template.id;

                return (
                  <button
                    key={template.id}
                    {...analyticsAttributes("change-layout")}
                    className={`ui-focus-ring ui-transition flex w-full flex-col rounded px-2 py-2 text-left ${
                      isActive
                        ? "bg-[#272727] text-[#F5F5F5]"
                        : "text-[#F5F5F5] hover:bg-[#272727]"
                    } ${isDisabled ? "cursor-not-allowed opacity-45 hover:bg-transparent" : ""}`}
                    disabled={isDisabled}
                    onClick={() => {
                      setTemplate(template.id);
                      setOpenMenu(null);
                    }}
                    role="menuitem"
                    type="button"
                  >
                    <div className="flex w-full items-center justify-between gap-2">
                      <span className="body-5 tabular-nums">
                        {template.rows}×{template.cols}
                      </span>
                      {isActive ? <Check size={14} weight="bold" /> : null}
                    </div>
                    {isDisabled && validation?.reason ? (
                      <span className="mt-1 caption-5 text-[#A3A3A3]">{validation.reason}</span>
                    ) : null}
                  </button>
                );
              })}
            </div>
          ) : null}
        </div>

        <button
          className="ui-focus-ring ui-transition flex h-7 shrink-0 items-center gap-1 whitespace-nowrap rounded-md bg-[#FFFFFF] px-2 button-xsm text-[#000000] hover:bg-[#E5E5E5] active:scale-[0.98] @[760px]:h-8 @[760px]:gap-2 @[760px]:px-3 @[760px]:button-sm"
          {...analyticsAttributes("add-cards")}
          onClick={openAddCards}
          type="button"
        >
          <Plus className="h-3.5 w-3.5 shrink-0" weight="bold" />
          <span>Add cards</span>
        </button>

        <div className="group relative shrink-0">
          <button
            aria-label="Download"
            {...analyticsAttributes("open-download")}
            className="ui-focus-ring ui-transition flex h-7 items-center gap-1 whitespace-nowrap rounded-md border border-[#313131] bg-[#1F1F1F] px-2 button-xsm text-[#F5F5F5] hover:bg-[#272727] active:scale-[0.98] @[760px]:h-8 @[760px]:gap-2 @[760px]:px-3 @[760px]:button-sm"
            onClick={openDownload}
            type="button"
          >
            <DownloadSimple className="h-3.5 w-3.5 shrink-0 @[760px]:h-4 @[760px]:w-4" />
            <span className="hidden @[600px]:inline">Download</span>
          </button>
          <div className="pointer-events-none absolute top-[calc(100%+4px)] right-0 z-50 whitespace-nowrap rounded-md border border-[#313131] bg-[#000000] px-2 py-1 caption-4 text-[#F5F5F5] opacity-0 shadow-lg transition-opacity duration-200 group-hover:opacity-100 @[600px]:hidden">
            Download
          </div>
        </div>

        <div ref={moreMenuRef} className="group relative shrink-0">
          <button
            aria-expanded={openMenu === "more"}
            aria-haspopup="menu"
            aria-label="More actions"
            className="ui-focus-ring ui-transition flex h-7 w-7 items-center justify-center rounded-md border border-[#313131] bg-[#1F1F1F] text-[#F5F5F5] hover:bg-[#272727] active:scale-[0.98] @[760px]:h-8 @[760px]:w-8"
            onClick={() => setOpenMenu((current) => (current === "more" ? null : "more"))}
            type="button"
          >
            <DotsThree size={18} weight="bold" />
          </button>

          {openMenu !== "more" ? (
            <div className="pointer-events-none absolute top-[calc(100%+4px)] right-0 z-50 whitespace-nowrap rounded-md border border-[#313131] bg-[#000000] px-2 py-1 caption-4 text-[#F5F5F5] opacity-0 shadow-lg transition-opacity duration-200 group-hover:opacity-100">
              More actions
            </div>
          ) : null}

          {openMenu === "more" ? (
            <div
              className="absolute right-0 top-[calc(100%+4px)] z-50 w-48 rounded-lg border border-[#313131] bg-[#1F1F1F] p-1 shadow-2xl"
              role="menu"
            >
              <button
                className="ui-focus-ring ui-transition flex w-full items-center gap-2 rounded px-2 py-2 text-left body-5 text-[#F5F5F5] hover:bg-[#272727]"
                {...analyticsAttributes("import-binders")}
                onClick={() => {
                  setOpenMenu(null);
                  triggerImport();
                }}
                role="menuitem"
                type="button"
              >
                <UploadSimple size={16} />
                <span>Import JSON</span>
              </button>

              <button
                className="ui-focus-ring ui-transition flex w-full items-center gap-2 rounded px-2 py-2 text-left body-5 text-[#F5F5F5] hover:bg-[#272727]"
                {...analyticsAttributes("export-binders-json")}
                onClick={() => {
                  setOpenMenu(null);
                  exportLayouts();
                }}
                role="menuitem"
                type="button"
              >
                <Export size={16} />
                <span>Export JSON</span>
              </button>

              <div aria-hidden="true" className="my-1 h-px bg-[#313131]" />

              <button
                className="ui-focus-ring ui-transition flex w-full items-center gap-2 rounded px-2 py-2 text-left body-5 text-rose-400 hover:bg-rose-500/10"
                onClick={() => {
                  setOpenMenu(null);
                  openClearPage();
                }}
                role="menuitem"
                type="button"
              >
                <Trash size={16} />
                <span>Clear page</span>
              </button>
            </div>
          ) : null}
        </div>
      </div>
    </header>
  );
}
