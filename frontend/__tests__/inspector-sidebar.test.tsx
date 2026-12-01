import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { InspectorSidebar } from "@/components/planner/inspector-sidebar";
import { makeArtRegion, makeAsset, makeCard, makeLayout } from "@/__tests__/fixtures";

describe("InspectorSidebar", () => {
  afterEach(() => {
    cleanup();
  });

  function renderInspector(overrides?: Partial<React.ComponentProps<typeof InspectorSidebar>>) {
    const asset = makeAsset("asset-1", { name: "sunny.png" });
    const layout = makeLayout({ assets: [asset] });

    const props: React.ComponentProps<typeof InspectorSidebar> = {
      activeLayout: layout,
      activeLayoutAssets: [asset],
      selectedSlotId: null,
      selectedCard: null,
      selectedRegion: null,
      currentSlotPosition: { row: 0, col: 0 },
      setSelectedSlotId: vi.fn(),
      setSelectedRegionId: vi.fn(),
      openSingleSlotCatalogModal: vi.fn(),
      clearSelectedSlot: vi.fn(),
      editSelectedRegion: vi.fn(),
      deleteSelectedRegion: vi.fn(),
      updateTheme: vi.fn(),
      recommendationFeatureEligible: true,
      recommendationPanelOpen: false,
      recommendationLoading: false,
      recommendationEmptyState: false,
      recommendations: [],
      openRecommendations: vi.fn(),
      closeRecommendations: vi.fn(),
      applyRecommendation: vi.fn(),
      hasOpenModal: false,
      onTriggerUploadArt: vi.fn(),
      ...overrides,
    };

    render(<InspectorSidebar {...props} />);
    return props;
  }

  it("shows Binder style and hint when nothing is selected", () => {
    renderInspector();

    expect(screen.getByText("Binder style")).toBeTruthy();
    expect(screen.getByText("Select a slot to edit it.")).toBeTruthy();
    expect(screen.getByText("Binder background")).toBeTruthy();
    expect(screen.getByText("Page background")).toBeTruthy();
  });

  it("shows card details with Replace and Remove actions when a card is selected", () => {
    const card = makeCard("op01-001", { name: "Roronoa Zoro", marketPrice: 24.5 });
    const props = renderInspector({
      selectedSlotId: "0-1",
      selectedCard: card,
      currentSlotPosition: { row: 0, col: 1 },
    });

    expect(screen.getByText("Roronoa Zoro")).toBeTruthy();
    expect(screen.getByText("$24.50")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Replace card" }));
    expect(props.openSingleSlotCatalogModal).toHaveBeenCalledWith("0-1");

    fireEvent.click(screen.getByRole("button", { name: "Remove card" }));
    expect(props.clearSelectedSlot).toHaveBeenCalledTimes(1);
  });

  it("shows Add card, Upload Michi art, and What matches here? for an empty slot", () => {
    const props = renderInspector({
      selectedSlotId: "1-2",
      currentSlotPosition: { row: 1, col: 2 },
    });

    expect(screen.getByText("Empty slot")).toBeTruthy();
    expect(screen.getByText("Row 2, Col 3")).toBeTruthy();
    expect(screen.getByText("Spread one image across several slots.")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Add card" }));
    expect(props.openSingleSlotCatalogModal).toHaveBeenCalledWith("1-2");

    fireEvent.click(screen.getByRole("button", { name: "Upload Michi art" }));
    expect(props.onTriggerUploadArt).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole("button", { name: "What matches here?" }));
    expect(props.openRecommendations).toHaveBeenCalledTimes(1);
  });

  it("shows Michi art Edit and Remove actions when an art region is selected", () => {
    const region = makeArtRegion({
      id: "art-1",
      assetId: "asset-1",
      colSpan: 2,
      rowSpan: 2,
    });
    const props = renderInspector({
      selectedSlotId: "0-0",
      selectedRegion: region,
    });

    expect(screen.getByText("Michi art")).toBeTruthy();
    expect(screen.getByText("sunny.png")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Edit image" }));
    expect(props.editSelectedRegion).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole("button", { name: "Remove image" }));
    expect(props.deleteSelectedRegion).toHaveBeenCalledTimes(1);
  });

  it("clears selection on Escape when no modal is open, and ignores Escape when a modal is open", () => {
    const blockedProps = renderInspector({
      selectedSlotId: "0-0",
      hasOpenModal: true,
    });
    fireEvent.keyDown(window, { key: "Escape" });
    expect(blockedProps.setSelectedSlotId).not.toHaveBeenCalled();

    cleanup();

    const activeProps = renderInspector({
      selectedSlotId: "0-0",
      hasOpenModal: false,
    });
    fireEvent.keyDown(window, { key: "Escape" });
    expect(activeProps.setSelectedSlotId).toHaveBeenCalledWith(null);
    expect(activeProps.setSelectedRegionId).toHaveBeenCalledWith(null);
  });
});
