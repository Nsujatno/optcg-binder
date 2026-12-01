import { createRef } from "react";
import { act, cleanup, fireEvent, render, renderHook, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { computeCanvasFitScale } from "@/components/planner/planner-canvas";
import { PlannerCanvasSlotGrid } from "@/components/planner/planner-canvas/slot-grid";
import { useSlotRecommendations } from "@/hooks/use-slot-recommendations";
import { getSlotRecommendationsClient } from "@/lib/api-client";
import { getTemplate } from "@/lib/planner";
import { makeCard, makeLayout, makePage } from "@/__tests__/fixtures";

vi.mock("@/lib/api-client", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/api-client")>();
  return {
    ...actual,
    getSlotRecommendationsClient: vi.fn(),
  };
});

describe("PlannerCanvasSlotGrid empty slot flow", () => {
  afterEach(() => {
    cleanup();
  });

  function renderGrid(
    overrides?: Partial<React.ComponentProps<typeof PlannerCanvasSlotGrid>>,
  ) {
    const uploadClick = vi.fn();
    const uploadInputRef = createRef<HTMLInputElement>();
    const fakeInput = document.createElement("input");
    fakeInput.click = uploadClick;
    uploadInputRef.current = fakeInput;

    const card = makeCard("op01-001", { name: "Luffy" });
    const page = makePage("p1", { placements: { "0-0": card.id } });
    const layout = makeLayout({ templateId: "2x2", pages: [page] });

    const props: React.ComponentProps<typeof PlannerCanvasSlotGrid> = {
      activeLayout: layout,
      activeTemplate: getTemplate("2x2"),
      activePage: page,
      uploadInputRef,
      clearSlotById: vi.fn(),
      resolvedCardPool: [card],
      occupiedByArt: new Map(),
      selectedSlotId: null,
      setSelectedSlotId: vi.fn(),
      setSelectedRegionId: vi.fn(),
      openSingleSlotCatalogModal: vi.fn(),
      recommendationPageEligible: true,
      openRecommendations: vi.fn().mockResolvedValue(undefined),
      handleCardDrop: vi.fn(),
      handleArtRegionDrop: vi.fn(),
      startDraggingCursor: vi.fn(),
      stopDraggingCursor: vi.fn(),
      ...overrides,
    };

    render(<PlannerCanvasSlotGrid {...props} />);
    return { props, uploadClick };
  }

  it("selects an empty slot on click without opening the card picker", () => {
    const { props } = renderGrid();

    fireEvent.click(screen.getByRole("button", { name: "Select empty slot Row 1, Col 2" }));

    expect(props.setSelectedSlotId).toHaveBeenCalledWith("0-1");
    expect(props.setSelectedRegionId).toHaveBeenCalledWith(null);
    expect(props.openSingleSlotCatalogModal).not.toHaveBeenCalled();
  });

  it("launches Add card, Michi art, and What matches? in 1 click from empty slot hover buttons", () => {
    const { props, uploadClick } = renderGrid();

    const addButtons = screen.getAllByRole("button", { name: "Add card" });
    const artButtons = screen.getAllByRole("button", { name: "Michi art" });
    const matchButtons = screen.getAllByRole("button", { name: "What matches?" });

    // First empty slot on this 2x2 page (0-0 has a card) is 0-1.
    fireEvent.click(addButtons[0]);
    expect(props.setSelectedSlotId).toHaveBeenCalledWith("0-1");
    expect(props.openSingleSlotCatalogModal).toHaveBeenCalledWith("0-1");

    fireEvent.click(artButtons[0]);
    expect(props.setSelectedSlotId).toHaveBeenCalledWith("0-1");
    expect(uploadClick).toHaveBeenCalledTimes(1);

    fireEvent.click(matchButtons[0]);
    expect(props.setSelectedSlotId).toHaveBeenCalledWith("0-1");
    expect(props.openRecommendations).toHaveBeenCalledWith("0-1");
  });

  it("hides What matches? on empty slots when the page is not eligible", () => {
    renderGrid({ recommendationPageEligible: false });

    expect(screen.queryByRole("button", { name: "What matches?" })).toBeNull();
    expect(screen.getAllByRole("button", { name: "Add card" }).length).toBeGreaterThan(0);
    expect(screen.getAllByRole("button", { name: "Michi art" }).length).toBeGreaterThan(0);
  });

  it("blurs and clears hover state on the source slot when dragging starts", () => {
    renderGrid();

    const cardSlotButton = screen.getByRole("button", { name: "Luffy at Row 1, Col 1" });
    const slotWrapper = cardSlotButton.parentElement!;

    fireEvent.mouseEnter(slotWrapper);
    expect(slotWrapper.querySelector('[aria-label="Remove card from slot"]')?.parentElement?.className).toContain(
      "opacity-100",
    );

    cardSlotButton.focus();
    expect(document.activeElement).toBe(cardSlotButton);

    fireEvent.dragStart(cardSlotButton, {
      dataTransfer: { setData: vi.fn() },
    });

    expect(document.activeElement).not.toBe(cardSlotButton);
    expect(slotWrapper.querySelector('[aria-label="Remove card from slot"]')?.parentElement?.className).toContain(
      "opacity-0",
    );
  });
});

describe("useSlotRecommendations target slot support", () => {
  it("opens recommendations for a passed slotId even before selectedSlotId updates", async () => {
    const card = makeCard("op01-001", { name: "Luffy" });
    const page = makePage("p1", { placements: { "0-0": card.id } });
    vi.mocked(getSlotRecommendationsClient).mockResolvedValue({
      recommendations: [],
      cached: false,
    });

    const { result, rerender } = renderHook(
      ({ selectedSlotId }: { selectedSlotId: string | null }) =>
        useSlotRecommendations({
          activePage: page,
          activeTemplate: getTemplate("2x2"),
          resolvedCardPool: [card],
          selectedSlotId,
          selectedCard: null,
          setErrorMessage: vi.fn(),
          placeCardInSlot: vi.fn(),
          upsertCardSnapshot: vi.fn(),
        }),
      { initialProps: { selectedSlotId: null as string | null } },
    );

    expect(result.current.recommendationPageEligible).toBe(true);

    await act(async () => {
      await result.current.openRecommendations("0-1");
    });

    expect(getSlotRecommendationsClient).toHaveBeenCalledWith(
      expect.objectContaining({
        selectedSlotId: "0-1",
        templateId: "2x2",
      }),
    );

    rerender({ selectedSlotId: "0-1" });
    expect(result.current.recommendationPanelOpen).toBe(true);
    expect(result.current.recommendationEmptyState).toBe(true);
  });

  it.each(["success", "failure"] as const)(
    "keeps the latest matches when an older request finishes with %s",
    async (olderOutcome) => {
      const anchor = makeCard("anchor");
      const page = makePage("p1", { placements: { "0-0": anchor.id } });
      const older = Promise.withResolvers<Awaited<ReturnType<typeof getSlotRecommendationsClient>>>();
      const latestMatch = { ...makeCard("latest"), reason: "Matches the anchor card" };
      vi.mocked(getSlotRecommendationsClient)
        .mockReturnValueOnce(older.promise)
        .mockResolvedValueOnce({ recommendations: [latestMatch], cached: false });

      const { result } = renderHook(() =>
        useSlotRecommendations({
          activePage: page,
          activeTemplate: getTemplate("2x2"),
          resolvedCardPool: [anchor],
          selectedSlotId: "0-1",
          selectedCard: null,
          setErrorMessage: vi.fn(),
          placeCardInSlot: vi.fn(),
          upsertCardSnapshot: vi.fn(),
        }),
      );

      act(() => {
        void result.current.openRecommendations("0-1");
      });
      await act(async () => {
        await result.current.openRecommendations("0-1");
      });
      expect(result.current.recommendations).toEqual([latestMatch]);

      await act(async () => {
        if (olderOutcome === "success") {
          older.resolve({ recommendations: [], cached: false });
        } else {
          older.reject(new Error("The earlier request failed"));
        }
      });

      expect(result.current.recommendationPanelOpen).toBe(true);
      expect(result.current.recommendations).toEqual([latestMatch]);
    },
  );
});

describe("computeCanvasFitScale", () => {
  it("caps scale at 1 when the page already fits the viewport", () => {
    expect(computeCanvasFitScale(1000, 900, 456, 620)).toBe(1);
    expect(computeCanvasFitScale(0, 0, 674, 920)).toBe(1);
  });

  it("scales 3x3 and 4x4 pages down to fit inside a laptop viewport", () => {
    const scale3x3 = computeCanvasFitScale(832, 804, 674, 920);
    expect(scale3x3).toBeCloseTo(804 / 920, 4);

    const scale4x4 = computeCanvasFitScale(832, 804, 892, 1220);
    expect(scale4x4).toBeCloseTo(804 / 1220, 4);
  });
});
