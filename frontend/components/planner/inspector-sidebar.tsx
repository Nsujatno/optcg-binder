"use client";

import { useEffect } from "react";
import {
  ArrowsLeftRight,
  Crop,
  Image as ImageIcon,
  Plus,
  Trash,
  X,
} from "@phosphor-icons/react";
import { ArtImage } from "@/components/planner/art-image";
import { EmptySlotPanel } from "@/components/planner/empty-slot-panel";
import { ThemeColorControl } from "@/components/planner/theme-color-control";
import type { PlannerState } from "@/hooks/use-planner-state";
import { analyticsAttributes } from "@/lib/analytics";
import {
  BINDER_BACKGROUNDS,
  formatPrice,
  getRegionBoxSize,
  PAGE_BACKGROUNDS,
  slotLabel,
} from "@/lib/planner";

type InspectorSidebarProps = Pick<
  PlannerState,
  | "activeLayout"
  | "activeLayoutAssets"
  | "selectedSlotId"
  | "selectedCard"
  | "selectedRegion"
  | "currentSlotPosition"
  | "setSelectedSlotId"
  | "setSelectedRegionId"
  | "openSingleSlotCatalogModal"
  | "clearSelectedSlot"
  | "editSelectedRegion"
  | "deleteSelectedRegion"
  | "updateTheme"
  | "recommendationFeatureEligible"
  | "recommendationPanelOpen"
  | "recommendationLoading"
  | "recommendationEmptyState"
  | "recommendations"
  | "openRecommendations"
  | "closeRecommendations"
  | "applyRecommendation"
> & {
  hasOpenModal: boolean;
  onTriggerUploadArt: () => void;
};

export function InspectorSidebar({
  activeLayout,
  activeLayoutAssets,
  selectedSlotId,
  selectedCard,
  selectedRegion,
  currentSlotPosition,
  setSelectedSlotId,
  setSelectedRegionId,
  openSingleSlotCatalogModal,
  clearSelectedSlot,
  editSelectedRegion,
  deleteSelectedRegion,
  updateTheme,
  recommendationFeatureEligible,
  recommendationPanelOpen,
  recommendationLoading,
  recommendationEmptyState,
  recommendations,
  openRecommendations,
  closeRecommendations,
  applyRecommendation,
  hasOpenModal,
  onTriggerUploadArt,
}: InspectorSidebarProps) {
  const hasSelection = Boolean(selectedCard || selectedRegion || selectedSlotId);

  useEffect(() => {
    if (!hasSelection || hasOpenModal) {
      return;
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        if (document.querySelector('[role="dialog"]')) {
          return;
        }
        setSelectedSlotId(null);
        setSelectedRegionId(null);
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [hasOpenModal, hasSelection, setSelectedRegionId, setSelectedSlotId]);

  function clearSelection() {
    setSelectedSlotId(null);
    setSelectedRegionId(null);
  }

  const selectedAsset = selectedRegion
    ? activeLayoutAssets.find((asset) => asset.id === selectedRegion.assetId) ?? null
    : null;
  const selectedRegionBox = selectedRegion
    ? getRegionBoxSize(selectedRegion.rowSpan, selectedRegion.colSpan)
    : null;

  const headerTitle = selectedRegion
    ? "Michi art"
    : selectedCard
      ? "Card"
      : selectedSlotId
        ? "Empty slot"
        : "Binder style";

  const headerSubtitle = selectedRegion
    ? `${selectedRegion.colSpan} × ${selectedRegion.rowSpan} slots`
    : selectedSlotId
      ? slotLabel(currentSlotPosition.row, currentSlotPosition.col)
      : null;

  return (
    <aside className="relative z-20 flex w-[288px] shrink-0 flex-col border-l border-[#313131] bg-[#181818] xl:w-[320px]">
      <div className="flex h-12 shrink-0 items-center justify-between gap-2 border-b border-[#313131] px-4">
        <div className="flex min-w-0 items-baseline gap-2">
          <h2 className="truncate title-4 text-[#F5F5F5]">{headerTitle}</h2>
          {headerSubtitle ? (
            <span className="shrink-0 caption-5 text-[#737373]">{headerSubtitle}</span>
          ) : null}
        </div>

        {hasSelection ? (
          <div className="group relative">
            <button
              aria-label="Close selection"
              className="ui-focus-ring ui-transition flex h-8 w-8 items-center justify-center rounded-md text-[#A3A3A3] hover:bg-[#272727] hover:text-[#F5F5F5] active:scale-[0.98]"
              onClick={clearSelection}
              type="button"
            >
              <X size={16} weight="bold" />
            </button>
            <div className="pointer-events-none absolute top-[calc(100%+4px)] right-0 z-50 whitespace-nowrap rounded-md border border-[#313131] bg-[#000000] px-2 py-1 caption-4 text-[#F5F5F5] opacity-0 shadow-lg transition-opacity duration-200 group-hover:opacity-100">
              Close (Esc)
            </div>
          </div>
        ) : null}
      </div>

      <div className="planner-scrollbar flex-1 overflow-y-auto p-4">
        {!hasSelection ? (
          <div className="space-y-4">
            <p className="rounded-lg border border-[#313131] bg-[#1F1F1F] p-3 caption-2 text-[#A3A3A3]">
              Select a slot to edit it.
            </p>

            <ThemeColorControl
              description="Canvas area behind the page"
              label="Binder background"
              onChange={(color) => updateTheme("binderBackground", color)}
              presetColors={BINDER_BACKGROUNDS}
              themeKey="binderBackground"
              value={activeLayout?.theme.binderBackground ?? BINDER_BACKGROUNDS[0]}
            />

            <ThemeColorControl
              description="Binder sheet behind the slots"
              label="Page background"
              onChange={(color) => updateTheme("pageBackground", color)}
              presetColors={PAGE_BACKGROUNDS}
              themeKey="pageBackground"
              value={activeLayout?.theme.pageBackground ?? PAGE_BACKGROUNDS[0]}
            />
          </div>
        ) : null}

        {selectedRegion ? (
          <div className="space-y-4">
            {selectedAsset && selectedRegionBox ? (
              <div className="rounded-lg border border-[#313131] bg-[#1F1F1F] p-3">
                <div
                  className="relative mx-auto w-full max-w-[200px] overflow-hidden rounded border border-[#313131] bg-[#000000]"
                  style={{
                    aspectRatio: `${selectedRegionBox.width} / ${selectedRegionBox.height}`,
                  }}
                >
                  <ArtImage
                    asset={selectedAsset}
                    boxH={selectedRegionBox.height}
                    boxW={selectedRegionBox.width}
                    transform={selectedRegion}
                  />
                </div>
                <p className="mt-3 truncate body-5 text-[#F5F5F5]" data-ph-no-autocapture="">{selectedAsset.name}</p>
                <p className="mt-1 caption-5 text-[#A3A3A3]">
                  Span: {selectedRegion.colSpan} × {selectedRegion.rowSpan} slots
                </p>
              </div>
            ) : null}

            <p className="caption-5 text-[#737373]">
              Spread one image across several slots.
            </p>

            <div className="space-y-2">
              <button
                className="ui-focus-ring ui-transition flex h-8 w-full items-center justify-center gap-2 rounded-md bg-[#FFFFFF] px-3 button-sm text-[#000000] hover:bg-[#E5E5E5] active:scale-[0.98]"
                {...analyticsAttributes("edit-michi-art")}
                onClick={editSelectedRegion}
                type="button"
              >
                <Crop size={15} weight="bold" />
                <span>Edit image</span>
              </button>

              <button
                className="ui-focus-ring ui-transition flex h-8 w-full items-center justify-center gap-2 rounded-md border border-[#313131] bg-[#1F1F1F] px-3 button-sm text-rose-400 hover:border-rose-400/40 hover:bg-rose-500/10 active:scale-[0.98]"
                onClick={deleteSelectedRegion}
                type="button"
              >
                <Trash size={15} />
                <span>Remove image</span>
              </button>
            </div>
          </div>
        ) : null}

        {selectedCard && !selectedRegion && selectedSlotId ? (
          <div className="space-y-4">
            <div className="rounded-lg border border-[#313131] bg-[#1F1F1F] p-3">
              <img
                alt={selectedCard.name}
                className="mx-auto aspect-[206/288] w-full max-w-[240px] rounded-md bg-[#131209] object-contain"
                src={selectedCard.imageUrl}
              />
              <div className="mt-3">
                <div className="flex items-start justify-between gap-2">
                  <h3 className="body-4 text-[#F5F5F5]">{selectedCard.name}</h3>
                  <span className="shrink-0 body-4 tabular-nums text-emerald-400">
                    {formatPrice(selectedCard.marketPrice)}
                  </span>
                </div>
                <p className="mt-1 caption-5 text-[#A3A3A3]">
                  {selectedCard.cardSetId} · {selectedCard.rarity}
                </p>
                <p className="mt-1 caption-5 text-[#737373]">
                  {selectedCard.color} · {selectedCard.type}
                </p>
              </div>
            </div>

            <div className="space-y-2">
              <button
                className="ui-focus-ring ui-transition flex h-8 w-full items-center justify-center gap-2 rounded-md border border-[#313131] bg-[#1F1F1F] px-3 button-sm text-[#F5F5F5] hover:bg-[#272727] active:scale-[0.98]"
                {...analyticsAttributes("replace-card")}
                onClick={() => openSingleSlotCatalogModal(selectedSlotId)}
                type="button"
              >
                <ArrowsLeftRight size={15} />
                <span>Replace card</span>
              </button>

              <button
                className="ui-focus-ring ui-transition flex h-8 w-full items-center justify-center gap-2 rounded-md border border-[#313131] bg-[#1F1F1F] px-3 button-sm text-rose-400 hover:border-rose-400/40 hover:bg-rose-500/10 active:scale-[0.98]"
                {...analyticsAttributes("remove-card")}
                onClick={clearSelectedSlot}
                type="button"
              >
                <Trash size={15} />
                <span>Remove card</span>
              </button>
            </div>
          </div>
        ) : null}

        {!selectedCard && !selectedRegion && selectedSlotId ? (
          <div className="space-y-4">
            <div className="space-y-2">
              <button
                className="ui-focus-ring ui-transition flex h-8 w-full items-center justify-center gap-2 rounded-md bg-[#FFFFFF] px-3 button-sm text-[#000000] hover:bg-[#E5E5E5] active:scale-[0.98]"
                {...analyticsAttributes("add-card")}
                onClick={() => openSingleSlotCatalogModal(selectedSlotId)}
                type="button"
              >
                <Plus size={14} weight="bold" />
                <span>Add card</span>
              </button>

              <button
                className="ui-focus-ring ui-transition flex h-8 w-full items-center justify-center gap-2 rounded-md border border-[#313131] bg-[#1F1F1F] px-3 button-sm text-[#F5F5F5] hover:bg-[#272727] active:scale-[0.98]"
                {...analyticsAttributes("upload-michi-art")}
                onClick={onTriggerUploadArt}
                type="button"
              >
                <ImageIcon size={15} />
                <span>Upload Michi art</span>
              </button>

              <p className="caption-5 text-[#737373]">
                Spread one image across several slots.
              </p>
            </div>

            <div aria-hidden="true" className="h-px bg-[#313131]" />

            <EmptySlotPanel
              applyRecommendation={applyRecommendation}
              closeRecommendations={closeRecommendations}
              openRecommendations={openRecommendations}
              recommendationEmptyState={recommendationEmptyState}
              recommendationFeatureEligible={recommendationFeatureEligible}
              recommendationLoading={recommendationLoading}
              recommendationPanelOpen={recommendationPanelOpen}
              recommendations={recommendations}
              selectedSlotId={selectedSlotId}
            />
          </div>
        ) : null}
      </div>
    </aside>
  );
}
