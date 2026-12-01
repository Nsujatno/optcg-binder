import { useState } from "react";
import { Image as ImageIcon, Plus, Sparkle, X } from "@phosphor-icons/react";
import type { PlannerState } from "@/hooks/use-planner-state";
import { analyticsAttributes, captureAnalytics, catalogCardProperties } from "@/lib/analytics";
import { DEFAULT_THEME } from "@/lib/types";
import { matchesCardPlacementId, slotKey, slotLabel } from "@/lib/planner";

type PlannerCanvasSlotGridProps = Pick<
  PlannerState,
  | "activeLayout"
  | "activeTemplate"
  | "activePage"
  | "uploadInputRef"
  | "clearSlotById"
  | "resolvedCardPool"
  | "occupiedByArt"
  | "selectedSlotId"
  | "setSelectedSlotId"
  | "setSelectedRegionId"
  | "openSingleSlotCatalogModal"
  | "recommendationPageEligible"
  | "openRecommendations"
  | "handleCardDrop"
  | "handleArtRegionDrop"
> & {
  slotRadius?: number;
  isCompactSlot?: boolean;
  startDraggingCursor: () => void;
  stopDraggingCursor: () => void;
};

function isLightHexColor(hex: string) {
  const cleaned = hex.trim().replace(/^#/, "");
  if (!/^[0-9a-fA-F]{6}$/.test(cleaned)) {
    return false;
  }
  const r = Number.parseInt(cleaned.slice(0, 2), 16);
  const g = Number.parseInt(cleaned.slice(2, 4), 16);
  const b = Number.parseInt(cleaned.slice(4, 6), 16);
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance > 0.62;
}

export function PlannerCanvasSlotGrid({
  activeLayout,
  activeTemplate,
  activePage,
  uploadInputRef,
  clearSlotById,
  resolvedCardPool,
  occupiedByArt,
  selectedSlotId,
  setSelectedSlotId,
  setSelectedRegionId,
  openSingleSlotCatalogModal,
  recommendationPageEligible,
  openRecommendations,
  handleCardDrop,
  handleArtRegionDrop,
  slotRadius = 15,
  isCompactSlot = false,
  startDraggingCursor,
  stopDraggingCursor,
}: PlannerCanvasSlotGridProps) {
  const [hoveredSlotId, setHoveredSlotId] = useState<string | null>(null);
  const pageBackground = activeLayout?.theme.pageBackground ?? DEFAULT_THEME.pageBackground;
  const lightPage = isLightHexColor(pageBackground);

  return Array.from({ length: activeTemplate.rows }).map((_, row) =>
    Array.from({ length: activeTemplate.cols }).map((__, col) => {
      const key = slotKey(row, col);
      const placedCardId = activePage?.placements[key];
      const placedCard =
        resolvedCardPool.find((card) => matchesCardPlacementId(card, placedCardId)) ?? undefined;
      const artRegion = occupiedByArt.get(key);
      const isSelected = selectedSlotId === key;
      const isHovered = hoveredSlotId === key;
      const isEmptySlot = !placedCard && !artRegion;
      const canClearCard = Boolean(placedCardId);
      const slotStyle = activeLayout?.theme.emptySlotStyle ?? "glass";
      const slotCursorClass = placedCardId
        ? "cursor-grab active:cursor-grabbing"
        : artRegion?.locked && !placedCard
          ? "cursor-not-allowed"
          : "cursor-pointer";
      const baseBackground =
        artRegion && !placedCard
          ? "rgba(255,255,255,0.06)"
          : lightPage
            ? slotStyle === "solid"
              ? "rgba(0,0,0,0.08)"
              : "rgba(0,0,0,0.05)"
            : slotStyle === "solid"
              ? "rgba(255,255,255,0.14)"
              : slotStyle === "dashed"
                ? "rgba(255,255,255,0.06)"
                : "rgba(255,255,255,0.08)";

      return (
        <div
          key={key}
          className="group relative"
          onMouseEnter={() => setHoveredSlotId(key)}
          onMouseLeave={() =>
            setHoveredSlotId((current) => (current === key ? null : current))
          }
          onDragOver={(event) => {
            const isArtDrag = event.dataTransfer.types.includes("application/x-art-region-id");
            if (isArtDrag) {
              if (!placedCard && !artRegion) {
                event.preventDefault();
              }
              return;
            }

            if (!artRegion?.locked) {
              event.preventDefault();
            }
          }}
          onDrop={(event) => {
            setHoveredSlotId(null);
            if (event.dataTransfer.types.includes("application/x-art-region-id")) {
              handleArtRegionDrop(event, key);
              stopDraggingCursor();
              return;
            }

            handleCardDrop(event, key);
            stopDraggingCursor();
          }}
          style={{
            gridColumn: `${col + 1}`,
            gridRow: `${row + 1}`,
            zIndex: placedCard ? 30 : 20,
          }}
        >
          <button
            {...(placedCard ? analyticsAttributes("view-card") : {})}
            aria-label={
              placedCard
                ? `${placedCard.name} at ${slotLabel(row, col)}`
                : isEmptySlot
                  ? `Select empty slot ${slotLabel(row, col)}`
                  : `Michi art at ${slotLabel(row, col)}`
            }
            className={`ui-focus-ring ui-transition relative flex h-full w-full items-center justify-center overflow-hidden border text-left ${slotCursorClass} ${
              isSelected
                ? "ring-2 ring-[#F5F5F5]"
                : isEmptySlot && isHovered
                  ? lightPage
                    ? "ring-1 ring-black/30"
                    : "ring-1 ring-white/35"
                  : "ring-0"
            }`}
            draggable={Boolean(placedCardId)}
            onClick={(event) => {
              event.stopPropagation();

              if (isSelected) {
                setSelectedSlotId(null);
                setSelectedRegionId(null);
                return;
              }

              setSelectedSlotId(key);
              setSelectedRegionId(artRegion?.id ?? null);
              if (placedCard && !artRegion) {
                captureAnalytics("card_viewed", {
                  ...catalogCardProperties(placedCard),
                  page_layout: activeTemplate.id,
                  action_source: "canvas",
                });
              }
            }}
            onDragEnd={() => {
              setHoveredSlotId(null);
              stopDraggingCursor();
            }}
            onDragStart={(event) => {
              if (!placedCardId) {
                return;
              }

              event.dataTransfer.setData("text/plain", placedCardId);
              event.dataTransfer.setData("application/x-source-slot", key);
              event.currentTarget.blur();
              setHoveredSlotId(null);
              startDraggingCursor();
            }}
            style={{
              backgroundColor: baseBackground,
              borderColor: activeLayout?.theme.slotAccent ?? DEFAULT_THEME.slotAccent,
              borderRadius: `${slotRadius}px`,
              borderStyle: slotStyle === "dashed" && !placedCard ? "dashed" : "solid",
            }}
            type="button"
          >
            {placedCard ? (
              <img
                alt={placedCard.name}
                className="absolute inset-0 h-full w-full object-cover"
                src={placedCard.imageUrl}
              />
            ) : null}

            {isEmptySlot ? (
              <div
                className={`ui-transition pointer-events-none select-none group-has-[:focus-visible]:opacity-0 ${
                  isHovered ? "opacity-0" : "opacity-100"
                } ${lightPage ? "text-black/35" : "text-white/35"}`}
              >
                <Plus size={20} weight="bold" />
              </div>
            ) : null}

            {artRegion && !placedCard ? (
              <div className="absolute inset-0 border border-white/15" />
            ) : null}
          </button>

          {isEmptySlot ? (
            <div
              className={`slot-empty-actions ui-transition pointer-events-none absolute inset-0 z-40 flex flex-col items-center justify-center group-has-[:focus-visible]:opacity-100 ${
                isCompactSlot ? "gap-1 p-2" : "gap-2 p-3"
              } ${isHovered ? "opacity-100" : "opacity-0"}`}
            >
              <button
                {...analyticsAttributes("add-card")}
                className={`ui-focus-ring ui-transition flex w-full max-w-[148px] items-center justify-center whitespace-nowrap rounded-md border border-black/15 bg-[#FFFFFF] button-xsm text-[#000000] shadow hover:bg-[#E5E5E5] active:scale-[0.98] ${
                  isCompactSlot ? "h-7 gap-1 px-2" : "h-8 gap-2 px-3"
                } ${
                  isHovered
                    ? "pointer-events-auto"
                    : "pointer-events-none group-has-[:focus-visible]:pointer-events-auto"
                }`}
                onClick={(event) => {
                  event.stopPropagation();
                  setSelectedSlotId(key);
                  setSelectedRegionId(null);
                  openSingleSlotCatalogModal(key);
                }}
                type="button"
              >
                <Plus className="shrink-0" size={isCompactSlot ? 12 : 14} weight="bold" />
                <span>Add card</span>
              </button>

              <button
                {...analyticsAttributes("upload-michi-art")}
                className={`ui-focus-ring ui-transition flex w-full max-w-[148px] items-center justify-center whitespace-nowrap rounded-md border border-[#313131] bg-[#181818]/95 button-xsm text-[#F5F5F5] shadow hover:bg-[#272727] active:scale-[0.98] ${
                  isCompactSlot ? "h-7 gap-1 px-2" : "h-8 gap-2 px-3"
                } ${
                  isHovered
                    ? "pointer-events-auto"
                    : "pointer-events-none group-has-[:focus-visible]:pointer-events-auto"
                }`}
                onClick={(event) => {
                  event.stopPropagation();
                  setSelectedSlotId(key);
                  setSelectedRegionId(null);
                  uploadInputRef.current?.click();
                }}
                type="button"
              >
                <ImageIcon className="shrink-0" size={isCompactSlot ? 12 : 14} />
                <span>Michi art</span>
              </button>

              {recommendationPageEligible ? (
                <button
                  aria-label="What matches?"
                  {...analyticsAttributes("request-visual-matches")}
                  className={`ui-focus-ring ui-transition flex w-full max-w-[148px] items-center justify-center whitespace-nowrap rounded-md border border-[#313131] bg-[#181818]/95 button-xsm text-[#F5F5F5] shadow hover:bg-[#272727] active:scale-[0.98] ${
                    isCompactSlot ? "h-7 gap-1 px-2" : "h-8 gap-2 px-3"
                  } ${
                    isHovered
                      ? "pointer-events-auto"
                      : "pointer-events-none group-has-[:focus-visible]:pointer-events-auto"
                  }`}
                  onClick={(event) => {
                    event.stopPropagation();
                    setSelectedSlotId(key);
                    setSelectedRegionId(null);
                    void openRecommendations(key);
                  }}
                  type="button"
                >
                  <Sparkle className="shrink-0" size={isCompactSlot ? 12 : 14} />
                  <span>{isCompactSlot ? "Matches" : "What matches?"}</span>
                </button>
              ) : null}
            </div>
          ) : null}

          {canClearCard ? (
            <div
              className={`ui-transition absolute top-2 right-2 z-40 ${
                isSelected || isHovered
                  ? "opacity-100"
                  : "pointer-events-none opacity-0"
              }`}
            >
              <button
                aria-label="Remove card from slot"
                {...analyticsAttributes("remove-card")}
                className="ui-focus-ring ui-transition flex h-7 w-7 items-center justify-center rounded-md border border-[#313131] bg-[#181818]/90 text-[#F5F5F5] hover:border-rose-400/60 hover:bg-rose-600 hover:text-white active:scale-[0.98]"
                onMouseDown={(event) => {
                  event.preventDefault();
                  event.stopPropagation();
                }}
                onClick={(event) => {
                  event.stopPropagation();
                  clearSlotById(key);
                }}
                type="button"
              >
                <X size={14} weight="bold" />
              </button>
            </div>
          ) : null}
        </div>
      );
    }),
  );
}
