import { act, renderHook, waitFor } from "@testing-library/react";
import { StrictMode, type ChangeEvent, type DragEvent, type ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { makeArtRegion, makeAsset, makeCard, makeLayout, makePage } from "@/__tests__/fixtures";
import { useCatalogData } from "@/hooks/catalog";
import { useArtPlacement } from "@/hooks/use-art-placement";
import { useLayoutManager } from "@/hooks/use-layout-manager";
import { setAnalyticsClient } from "@/lib/analytics";
import { getCardsBySetClient, getFilteredCardsClient, getSetsClient } from "@/lib/api-client";
import { STORAGE_KEY } from "@/lib/planner";
import type { BinderLayout, CardRecord } from "@/lib/types";

vi.mock("@vercel/analytics", () => ({ track: vi.fn() }));
vi.mock("@/lib/api-client", () => ({
  getSetsClient: vi.fn(),
  getCardsBySetClient: vi.fn(),
  getFilteredCardsClient: vi.fn(),
}));

const capture = vi.fn();
const firstCard = makeCard("https://example.com/private-image-1.png", { cardSetId: "OP01-001" });
const secondCard = makeCard("https://example.com/private-image-2.png", { cardSetId: "OP01-002" });
const thirdCard = makeCard("https://example.com/private-image-3.png", { cardSetId: "OP01-003" });
const cards = [firstCard, secondCard, thirdCard];

function saveBinder(layout: BinderLayout) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify({ layouts: [layout], activeLayoutId: layout.id, cardSnapshots: cards }));
}

function strictMode({ children }: { children: ReactNode }) {
  return <StrictMode>{children}</StrictMode>;
}

beforeEach(() => {
  localStorage.clear();
  capture.mockReset();
  setAnalyticsClient({ capture });
});

describe("planner analytics", () => {
  it("records only accepted user creations after Strict Mode hydration and rerenders", () => {
    saveBinder(makeLayout({ name: "Private binder" }));
    const { result, rerender } = renderHook(() => useLayoutManager(cards), { wrapper: strictMode });
    expect(result.current.activeLayout?.name).toBe("Private binder");
    expect(capture).not.toHaveBeenCalled();

    act(() => result.current.createNewLayout());
    act(() => {
      result.current.addPage();
      result.current.addPage();
    });
    rerender();

    expect(result.current.activeLayout?.pages).toHaveLength(3);
    expect(capture.mock.calls).toEqual([
      ["guest_edit_started", {}],
      ["binder_created", { binder_layout: "3x3", card_count: 0, page_count: 1, quantity: 1, is_bulk: false }],
      ["page_created", { page_layout: "3x3", page_count: 1, quantity: 1, is_bulk: false, action_source: "new_binder" }],
      ["page_created", { page_layout: "3x3", page_count: 2, quantity: 1, is_bulk: false, action_source: "add_page" }],
      ["page_created", { page_layout: "3x3", page_count: 3, quantity: 1, is_bulk: false, action_source: "add_page" }],
    ]);
  });

  it("records copies, renames, and deletes without cascading creation or removal events", () => {
    saveBinder(makeLayout({ pages: [makePage("first", { placements: { "0-1": firstCard.id } })] }));
    const { result } = renderHook(() => useLayoutManager(cards), { wrapper: strictMode });
    act(() => result.current.deletePage());
    act(() => result.current.deleteLayout());
    expect(capture).not.toHaveBeenCalled();

    act(() => result.current.duplicatePage(0));
    act(() => result.current.deletePage(1));
    act(() => result.current.setRenameDraft("Nobody's private binder"));
    act(() => {
      result.current.renameLayout();
      result.current.renameLayout();
    });
    act(() => result.current.duplicateLayout());
    act(() => result.current.deleteLayout());

    expect(capture.mock.calls.map(([event]) => event)).toEqual([
      "guest_edit_started", "page_duplicated", "page_deleted", "binder_renamed", "binder_duplicated", "binder_deleted",
    ]);
    expect(capture).toHaveBeenCalledWith("page_duplicated", expect.objectContaining({ quantity: 1, page_count: 2, card_count: 1 }));
    expect(capture).toHaveBeenCalledWith("binder_duplicated", expect.objectContaining({ quantity: 1, page_count: 1, card_count: 1 }));
    expect(JSON.stringify(capture.mock.calls)).not.toContain("Nobody");
  });

  it("counts the actual capacity-limited bulk placements and distinguishes moves, replacements, and clears", () => {
    saveBinder(makeLayout({
      templateId: "2x2",
      pages: [makePage("first", {
        placements: { "0-0": firstCard.cardSetId },
        artRegions: [makeArtRegion({ originRow: 0, originCol: 1 })],
      })],
    }));
    const { result } = renderHook(() => useLayoutManager(cards), { wrapper: strictMode });
    act(() => {
      const selection = [secondCard.id, thirdCard.id, firstCard.id];
      result.current.placeCardsInNextEmptySlots(selection);
      result.current.placeCardsInNextEmptySlots(selection);
    });
    act(() => result.current.placeCardInSlot("0-1", secondCard.id));
    act(() => result.current.placeCardInSlot("0-0", firstCard.id));
    act(() => result.current.placeCardInSlot("0-0", secondCard.id));
    act(() => result.current.handleCardDrop({
      preventDefault() {},
      dataTransfer: { getData: (key: string) => key === "text/plain" ? thirdCard.id : "1-1" },
    } as unknown as DragEvent<HTMLElement>, "0-0"));
    act(() => result.current.clearSlotById("1-0"));
    act(() => result.current.clearSlotById("1-0"));
    act(() => result.current.clearActivePage());
    act(() => result.current.clearActivePage());

    expect(capture.mock.calls.map(([event]) => event)).toEqual([
      "guest_edit_started", "card_added", "card_replaced", "card_moved", "card_removed", "page_cleared",
    ]);
    expect(capture).toHaveBeenCalledWith("card_added", {
      page_layout: "2x2", action_source: "bulk_catalog", card_ids: ["OP01-002", "OP01-003"], quantity: 2, is_bulk: true,
    });
    expect(capture).toHaveBeenCalledWith("card_replaced", expect.objectContaining({ card_id: "OP01-002", quantity: 1 }));
    expect(capture).toHaveBeenCalledWith("card_moved", expect.objectContaining({ move_type: "swap", quantity: 2 }));
    expect(capture).toHaveBeenCalledWith("page_cleared", { page_layout: "2x2", card_count: 2, art_count: 1 });
    expect(JSON.stringify(capture.mock.calls)).not.toContain("private-image");
  });

  it("tracks applied layouts, themes, and confirmed art without custom values or uploaded files", () => {
    saveBinder(makeLayout({ pages: [makePage(), makePage("second")] }));
    const { result } = renderHook(() => {
      const layout = useLayoutManager(cards);
      return { layout, art: useArtPlacement(layout, vi.fn()) };
    });
    act(() => result.current.layout.setTemplate("3x3"));
    act(() => result.current.layout.setTemplate("2x2"));
    act(() => result.current.layout.updateTheme("binderBackground", "#ffffff"));
    act(() => result.current.layout.updateTheme("pageBackground", "#123456"));
    act(() => result.current.art.setCropDraft({
      asset: makeAsset("private-filename"),
      rowSpan: 1, colSpan: 2, crop: { x: 0.5, y: 0.5 }, zoom: 1, rotation: 0, flipH: false, fitMode: "contain",
    }));
    expect(capture).toHaveBeenCalledTimes(4);
    act(() => result.current.art.confirmCropPlacement());
    act(() => result.current.art.deleteSelectedRegion());

    expect(capture.mock.calls.map(([event]) => event)).toEqual([
      "guest_edit_started", "page_layout_changed", "binder_customized", "page_customized", "michi_art_added", "page_customized",
    ]);
    expect(capture).toHaveBeenCalledWith("page_layout_changed", expect.objectContaining({ quantity: 2, is_bulk: true, previous_page_layout: "3x3" }));
    expect(capture).toHaveBeenCalledWith("binder_customized", expect.objectContaining({ color_source: "preset", preset_color: "#ffffff" }));
    expect(capture).toHaveBeenCalledWith("page_customized", expect.objectContaining({ color_source: "custom", page_count: 2 }));
    expect(capture).toHaveBeenCalledWith("michi_art_added", expect.objectContaining({ column_span: 2, fit_mode: "contain" }));
    expect(JSON.stringify(capture.mock.calls)).not.toMatch(/123456|private-filename|base64/);
  });

  it("records a valid JSON import even when the analytics client throws", async () => {
    capture.mockImplementation(() => { throw new Error("blocked analytics"); });
    const { result } = renderHook(() => useLayoutManager(cards));
    const layout = makeLayout({ id: "private-id", name: "Private name" });
    const file = { text: async () => JSON.stringify({ layouts: [layout], activeLayoutId: layout.id }) };
    await act(() => result.current.importLayouts({ target: { files: [file] } } as unknown as ChangeEvent<HTMLInputElement>));
    expect(result.current.activeLayout?.name).toBe(layout.name);
    expect(capture.mock.calls).toEqual([
      ["guest_edit_started", {}],
      ["binders_imported", { import_format: "json", quantity: 1, page_count: 1, card_count: 0, is_bulk: false }],
    ]);
  });

  it.each(["OP-01", "PRB-01", "OP14-EB04"])("preserves catalog set code %s in filter and card placement events", async (setCode) => {
    const card = { ...firstCard, setId: setCode };
    vi.mocked(getSetsClient).mockResolvedValue({ sets: [{ id: setCode, code: setCode, name: "Test set", cardCount: 1, category: "booster" }] });
    vi.mocked(getCardsBySetClient).mockResolvedValue({ cards: [card] });
    const { result } = renderHook(() => {
      const catalog = useCatalogData();
      const layout = useLayoutManager(catalog.allLoadedCards);
      return { catalog, layout };
    });
    await waitFor(() => expect(result.current.catalog.sets).toHaveLength(1));
    act(() => result.current.catalog.openSingleSlotCatalogModal("0-0"));
    await act(() => result.current.catalog.selectModalSet(setCode));
    act(() => result.current.layout.placeCardInSlot("0-0", card.id));

    expect(capture.mock.calls).toEqual([
      ["filter_applied", expect.objectContaining({ filter_value: setCode })],
      ["guest_edit_started", {}],
      ["card_added", expect.objectContaining({ card_set: setCode })],
    ]);
  });

  it("records only completed catalog lookups and omits the submitted query", async () => {
    vi.mocked(getSetsClient).mockResolvedValue({ sets: [{ id: "OP01", code: "OP01", name: "Romance Dawn", cardCount: 1, category: "booster" }] });
    vi.mocked(getCardsBySetClient).mockResolvedValue({ cards: [firstCard] });
    let finishSearch: (payload: { cards: CardRecord[] }) => void = () => {};
    vi.mocked(getFilteredCardsClient).mockImplementationOnce(() => new Promise((resolve) => { finishSearch = resolve; }));
    const { result } = renderHook(() => useCatalogData());
    await waitFor(() => expect(result.current.sets).toHaveLength(1));
    act(() => result.current.openBulkCatalogModal());
    await act(() => result.current.selectModalSet("OP01"));
    await act(() => result.current.selectModalSet("OP01"));
    const query = "private search@example.test";
    await act(async () => {
      const first = result.current.submitModalSearch(query);
      const repeated = result.current.submitModalSearch(query);
      expect(capture).toHaveBeenCalledTimes(1);
      finishSearch({ cards: [] });
      await Promise.all([first, repeated]);
    });
    vi.mocked(getFilteredCardsClient).mockRejectedValueOnce(new Error("network error"));
    await act(() => result.current.submitModalSearch("another private search"));

    expect(getFilteredCardsClient).toHaveBeenCalledTimes(2);
    expect(capture.mock.calls).toEqual([
      ["filter_applied", { filter_type: "set", filter_value: "OP01", action_source: "bulk_catalog", result_count: 1 }],
      ["card_searched", { action_source: "bulk_catalog", result_count: 0 }],
    ]);
  });
});
