"use client";

import { useEffect, useRef, useState } from "react";
import type { PlannerState } from "@/hooks/use-planner-state";
import { PlannerCanvasArtLayer } from "@/components/planner/planner-canvas/art-layer";
import { PlannerCanvasSlotGrid } from "@/components/planner/planner-canvas/slot-grid";
import type { CanvasZoomMode } from "@/components/planner/planner-toolbar";
import { DEFAULT_THEME } from "@/lib/types";
import {
  CARD_SLOT_HEIGHT,
  CARD_SLOT_WIDTH,
  PAGE_GRID_GAP,
  PAGE_PADDING,
} from "@/lib/planner";

const CANVAS_PADDING = 24;

export function computeCanvasFitScale(
  availableWidth: number,
  availableHeight: number,
  pageWidth: number,
  pageHeight: number,
) {
  if (availableWidth <= 0 || availableHeight <= 0 || pageWidth <= 0 || pageHeight <= 0) {
    return 1;
  }

  return Math.min(1, availableWidth / pageWidth, availableHeight / pageHeight);
}

type PlannerCanvasProps = Pick<
  PlannerState,
  | "activeLayout"
  | "activeTemplate"
  | "activePage"
  | "activeLayoutAssets"
  | "selectedRegionId"
  | "setSelectedRegionId"
  | "setSelectedSlotId"
  | "uploadInputRef"
  | "handleUploadImage"
  | "deleteRegionById"
  | "openSingleSlotCatalogModal"
  | "recommendationPageEligible"
  | "openRecommendations"
  | "clearSlotById"
  | "resolvedCardPool"
  | "occupiedByArt"
  | "selectedSlotId"
  | "handleCardDrop"
  | "handleArtRegionDrop"
> & {
  zoomMode?: CanvasZoomMode;
};

export function PlannerCanvas({
  activeLayout,
  activeTemplate,
  activePage,
  activeLayoutAssets,
  selectedRegionId,
  setSelectedRegionId,
  setSelectedSlotId,
  uploadInputRef,
  handleUploadImage,
  deleteRegionById,
  openSingleSlotCatalogModal,
  recommendationPageEligible,
  openRecommendations,
  clearSlotById,
  resolvedCardPool,
  occupiedByArt,
  selectedSlotId,
  handleCardDrop,
  handleArtRegionDrop,
  zoomMode = "fit",
}: PlannerCanvasProps) {
  const mainRef = useRef<HTMLElement | null>(null);
  const [viewportSize, setViewportSize] = useState({ width: 0, height: 0 });

  useEffect(() => {
    const node = mainRef.current;
    if (!node || typeof ResizeObserver === "undefined") {
      return;
    }

    const observer = new ResizeObserver((entries) => {
      const entry = entries[0];
      const nextWidth = entry ? entry.contentRect.width : node.clientWidth;
      const nextHeight = entry ? entry.contentRect.height : node.clientHeight;
      setViewportSize((current) =>
        current.width === nextWidth && current.height === nextHeight
          ? current
          : { width: nextWidth, height: nextHeight },
      );
    });

    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  function startDraggingCursor() {
    if (typeof document === "undefined") {
      return;
    }

    document.body.classList.add("is-dragging-card");
  }

  function stopDraggingCursor() {
    if (typeof document === "undefined") {
      return;
    }

    document.body.classList.remove("is-dragging-card");
  }

  const naturalPageWidth =
    activeTemplate.cols * CARD_SLOT_WIDTH +
    (activeTemplate.cols - 1) * PAGE_GRID_GAP +
    PAGE_PADDING * 2;
  const naturalPageHeight =
    activeTemplate.rows * CARD_SLOT_HEIGHT +
    (activeTemplate.rows - 1) * PAGE_GRID_GAP +
    PAGE_PADDING * 2;

  const fitScale = computeCanvasFitScale(
    viewportSize.width,
    viewportSize.height,
    naturalPageWidth,
    naturalPageHeight,
  );
  const scale = zoomMode === "fit" ? fitScale : 1;

  const renderedPageWidth = Math.floor(naturalPageWidth * scale);
  const renderedPageHeight = Math.floor(naturalPageHeight * scale);
  const renderedPadding = Math.max(8, Math.round(PAGE_PADDING * scale));
  const renderedGap = Math.max(4, Math.round(PAGE_GRID_GAP * scale));
  const slotRadius = Math.max(8, Math.round(15 * scale));
  const isCompactSlot = CARD_SLOT_WIDTH * scale < 155;

  return (
    <main
      ref={mainRef}
      className="planner-scrollbar relative z-0 isolate flex flex-1 overflow-auto p-6"
      onClick={() => {
        setSelectedSlotId(null);
        setSelectedRegionId(null);
      }}
      style={{
        backgroundColor: activeLayout?.theme.binderBackground ?? DEFAULT_THEME.binderBackground,
        padding: `${CANVAS_PADDING}px`,
      }}
    >
      <input
        ref={uploadInputRef}
        className="hidden"
        accept="image/*"
        data-ph-no-autocapture=""
        onChange={handleUploadImage}
        type="file"
      />

      <div
        className="relative m-auto shrink-0"
        style={{
          width: `${renderedPageWidth}px`,
          minWidth: `${renderedPageWidth}px`,
        }}
      >
        <div
          className="relative grid rounded-2xl border border-black/25 shadow-[0_24px_64px_rgba(0,0,0,0.45)]"
          onClick={(event) => {
            event.stopPropagation();
            setSelectedSlotId(null);
            setSelectedRegionId(null);
          }}
          style={{
            backgroundColor: activeLayout?.theme.pageBackground ?? DEFAULT_THEME.pageBackground,
            gridTemplateColumns: `repeat(${activeTemplate.cols}, minmax(0, 1fr))`,
            gridTemplateRows: `repeat(${activeTemplate.rows}, minmax(0, 1fr))`,
            gap: `${renderedGap}px`,
            padding: `${renderedPadding}px`,
            width: `${renderedPageWidth}px`,
            minWidth: `${renderedPageWidth}px`,
            height: `${renderedPageHeight}px`,
          }}
        >
          <PlannerCanvasArtLayer
            activeLayoutAssets={activeLayoutAssets}
            activePage={activePage}
            deleteRegionById={deleteRegionById}
            selectedRegionId={selectedRegionId}
            selectedSlotId={selectedSlotId}
            setSelectedRegionId={setSelectedRegionId}
            setSelectedSlotId={setSelectedSlotId}
            slotRadius={slotRadius}
            startDraggingCursor={startDraggingCursor}
            stopDraggingCursor={stopDraggingCursor}
          />

          <PlannerCanvasSlotGrid
            activeLayout={activeLayout}
            activePage={activePage}
            activeTemplate={activeTemplate}
            resolvedCardPool={resolvedCardPool}
            clearSlotById={clearSlotById}
            handleArtRegionDrop={handleArtRegionDrop}
            handleCardDrop={handleCardDrop}
            isCompactSlot={isCompactSlot}
            openRecommendations={openRecommendations}
            openSingleSlotCatalogModal={openSingleSlotCatalogModal}
            occupiedByArt={occupiedByArt}
            recommendationPageEligible={recommendationPageEligible}
            selectedSlotId={selectedSlotId}
            setSelectedRegionId={setSelectedRegionId}
            setSelectedSlotId={setSelectedSlotId}
            slotRadius={slotRadius}
            startDraggingCursor={startDraggingCursor}
            stopDraggingCursor={stopDraggingCursor}
            uploadInputRef={uploadInputRef}
          />
        </div>
      </div>
    </main>
  );
}
