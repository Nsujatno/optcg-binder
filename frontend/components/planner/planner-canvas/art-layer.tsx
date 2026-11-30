import { X } from "@phosphor-icons/react";
import { ArtImage } from "@/components/planner/art-image";
import type { PlannerState } from "@/hooks/use-planner-state";
import { getRegionBoxSize, slotKey } from "@/lib/planner";

type PlannerCanvasArtLayerProps = Pick<
  PlannerState,
  | "activePage"
  | "activeLayoutAssets"
  | "selectedRegionId"
  | "selectedSlotId"
  | "setSelectedRegionId"
  | "setSelectedSlotId"
  | "deleteRegionById"
> & {
  slotRadius?: number;
  startDraggingCursor: () => void;
  stopDraggingCursor: () => void;
};

export function PlannerCanvasArtLayer({
  activePage,
  activeLayoutAssets,
  selectedRegionId,
  selectedSlotId,
  setSelectedRegionId,
  setSelectedSlotId,
  deleteRegionById,
  slotRadius = 15,
  startDraggingCursor,
  stopDraggingCursor,
}: PlannerCanvasArtLayerProps) {
  return activePage?.artRegions.map((region) => {
    const asset = activeLayoutAssets.find((item) => item.id === region.assetId);
    if (!asset) {
      return null;
    }

    const box = getRegionBoxSize(region.rowSpan, region.colSpan);
    const isSelected = selectedRegionId === region.id;

    return (
      <div
        key={region.id}
        className={`group relative overflow-hidden border border-white/20 ${
          isSelected ? "ring-2 ring-[#F5F5F5]" : "ring-0"
        }`}
        style={{
          borderRadius: `${slotRadius}px`,
          gridColumn: `${region.originCol + 1} / span ${region.colSpan}`,
          gridRow: `${region.originRow + 1} / span ${region.rowSpan}`,
          zIndex: 50,
        }}
      >
        <button
          aria-label={`Select Michi art (${region.colSpan} by ${region.rowSpan})`}
          className="ui-focus-ring absolute inset-0 cursor-grab active:cursor-grabbing"
          draggable
          onClick={(event) => {
            event.stopPropagation();
            const regionSlotId = slotKey(region.originRow, region.originCol);
            if (selectedSlotId === regionSlotId && isSelected) {
              setSelectedSlotId(null);
              setSelectedRegionId(null);
              return;
            }

            setSelectedRegionId(region.id);
            setSelectedSlotId(regionSlotId);
          }}
          onDragEnd={stopDraggingCursor}
          onDragStart={(event) => {
            event.dataTransfer.setData("application/x-art-region-id", region.id);
            event.dataTransfer.effectAllowed = "move";
            startDraggingCursor();
          }}
          type="button"
        >
          <ArtImage asset={asset} boxH={box.height} boxW={box.width} transform={region} />
          <div className="ui-transition absolute inset-0 bg-black/5 group-hover:bg-black/0" />
          {isSelected ? (
            <div className="absolute left-2 top-2 rounded-md border border-[#313131] bg-[#181818]/90 px-2 py-1 caption-4 tabular-nums text-[#F5F5F5]">
              {region.colSpan} × {region.rowSpan}
            </div>
          ) : null}
        </button>

        {isSelected ? (
          <button
            aria-label="Remove Michi art"
            className="ui-focus-ring ui-transition absolute top-2 right-2 z-20 flex h-7 w-7 items-center justify-center rounded-md border border-[#313131] bg-[#181818]/90 text-[#F5F5F5] hover:border-rose-400/60 hover:bg-rose-600 hover:text-white active:scale-[0.98]"
            onClick={(event) => {
              event.stopPropagation();
              deleteRegionById(region.id);
            }}
            type="button"
          >
            <X size={14} weight="bold" />
          </button>
        ) : null}
      </div>
    );
  });
}
