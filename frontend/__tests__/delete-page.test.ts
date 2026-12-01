import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useLayoutManager } from "@/hooks/use-layout-manager";
import { STORAGE_KEY } from "@/lib/planner";
import { deletePageFromLayout } from "@/lib/planner-layout-editor";
import { makeLayout, makePage } from "@/__tests__/fixtures";

vi.mock("@vercel/analytics", () => ({
  track: vi.fn(),
}));

describe("delete page", () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  describe("deletePageFromLayout", () => {
    it("removes the page at the requested index", () => {
      const layout = makeLayout({
        pages: [makePage("p1"), makePage("p2"), makePage("p3")],
      });

      const updated = deletePageFromLayout(layout, 1);

      expect(updated.pages.map((page) => page.id)).toEqual(["p1", "p3"]);
    });

    it("refuses to delete the last remaining page", () => {
      const layout = makeLayout({
        pages: [makePage("only-page")],
      });

      const updated = deletePageFromLayout(layout, 0);

      expect(updated).toBe(layout);
      expect(updated.pages.map((page) => page.id)).toEqual(["only-page"]);
    });

    it("ignores out of bounds page indices", () => {
      const layout = makeLayout({
        pages: [makePage("p1"), makePage("p2")],
      });

      expect(deletePageFromLayout(layout, -1)).toBe(layout);
      expect(deletePageFromLayout(layout, 2)).toBe(layout);
    });
  });

  describe("useLayoutManager.deletePage", () => {
    it("removes the active middle page and clears selection", () => {
      const layout = makeLayout({
        id: "binder-1",
        pages: [makePage("p1"), makePage("p2"), makePage("p3")],
      });
      window.localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({ layouts: [layout], activeLayoutId: layout.id, cardSnapshots: [] }),
      );

      const { result } = renderHook(() => useLayoutManager([]));
      act(() => {
        result.current.setActivePageIndex(1);
        result.current.setSelectedSlotId("0-1");
        result.current.setSelectedRegionId("art-1");
      });

      act(() => {
        result.current.deletePage(1);
      });

      expect(result.current.activeLayout?.pages.map((p) => p.id)).toEqual(["p1", "p3"]);
      expect(result.current.activePageIndex).toBe(1);
      expect(result.current.activePage?.id).toBe("p3");
      expect(result.current.selectedSlotId).toBeNull();
      expect(result.current.selectedRegionId).toBeNull();
    });

    it("clamps activePageIndex when deleting the active last page", () => {
      const layout = makeLayout({
        id: "binder-1",
        pages: [makePage("p1"), makePage("p2")],
      });
      window.localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({ layouts: [layout], activeLayoutId: layout.id, cardSnapshots: [] }),
      );

      const { result } = renderHook(() => useLayoutManager([]));
      act(() => {
        result.current.setActivePageIndex(1);
      });

      act(() => {
        result.current.deletePage(1);
      });

      expect(result.current.activeLayout?.pages.map((p) => p.id)).toEqual(["p1"]);
      expect(result.current.activePageIndex).toBe(0);
      expect(result.current.activePage?.id).toBe("p1");
    });

    it("decrements activePageIndex when deleting an earlier page so the viewed page stays active", () => {
      const layout = makeLayout({
        id: "binder-1",
        pages: [makePage("p1"), makePage("p2"), makePage("p3")],
      });
      window.localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({ layouts: [layout], activeLayoutId: layout.id, cardSnapshots: [] }),
      );

      const { result } = renderHook(() => useLayoutManager([]));
      act(() => {
        result.current.setActivePageIndex(2);
      });

      act(() => {
        result.current.deletePage(0);
      });

      expect(result.current.activeLayout?.pages.map((p) => p.id)).toEqual(["p2", "p3"]);
      expect(result.current.activePageIndex).toBe(1);
      expect(result.current.activePage?.id).toBe("p3");
    });

    it("keeps activePageIndex unchanged when deleting a later page", () => {
      const layout = makeLayout({
        id: "binder-1",
        pages: [makePage("p1"), makePage("p2"), makePage("p3")],
      });
      window.localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({ layouts: [layout], activeLayoutId: layout.id, cardSnapshots: [] }),
      );

      const { result } = renderHook(() => useLayoutManager([]));
      act(() => {
        result.current.setActivePageIndex(0);
      });

      act(() => {
        result.current.deletePage(2);
      });

      expect(result.current.activeLayout?.pages.map((p) => p.id)).toEqual(["p1", "p2"]);
      expect(result.current.activePageIndex).toBe(0);
      expect(result.current.activePage?.id).toBe("p1");
    });

    it("blocks deleting the last remaining page", () => {
      const layout = makeLayout({
        id: "binder-1",
        pages: [makePage("only-page")],
      });
      window.localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({ layouts: [layout], activeLayoutId: layout.id, cardSnapshots: [] }),
      );

      const { result } = renderHook(() => useLayoutManager([]));
      act(() => {
        result.current.deletePage(0);
      });

      expect(result.current.activeLayout?.pages.map((p) => p.id)).toEqual(["only-page"]);
      expect(result.current.activePageIndex).toBe(0);
    });
  });
});
