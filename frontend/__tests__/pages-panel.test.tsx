import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { PagesPanel } from "@/components/planner/pages-panel";
import { getTemplate } from "@/lib/planner";
import { makeCard, makeLayout, makePage } from "@/__tests__/fixtures";

describe("PagesPanel", () => {
  afterEach(() => {
    cleanup();
  });

  function renderPanel(overrides?: Partial<React.ComponentProps<typeof PagesPanel>>) {
    const card = makeCard("op01-001", { name: "Luffy" });
    const layoutA = makeLayout({
      id: "binder-a",
      name: "East Blue",
      pages: [
        makePage("p1", { placements: { "0-0": card.id } }),
        makePage("p2"),
      ],
    });
    const layoutB = makeLayout({
      id: "binder-b",
      name: "Wano",
      pages: [makePage("p3")],
    });

    const props: React.ComponentProps<typeof PagesPanel> = {
      layouts: [layoutA, layoutB],
      activeLayoutId: layoutA.id,
      setActiveLayoutId: vi.fn(),
      activeLayout: layoutA,
      activeTemplate: getTemplate("3x3"),
      activePageIndex: 0,
      setActivePageIndex: vi.fn(),
      activeLayoutAssets: [],
      resolvedCardPool: [card],
      renameDraft: "",
      setRenameDraft: vi.fn(),
      renameLayout: vi.fn(),
      deleteLayout: vi.fn(),
      createNewLayout: vi.fn(),
      duplicateLayout: vi.fn(),
      addPage: vi.fn(),
      duplicatePage: vi.fn(),
      deletePage: vi.fn(),
      setSelectedRegionId: vi.fn(),
      setSelectedSlotId: vi.fn(),
      ...overrides,
    };

    render(<PagesPanel {...props} />);
    return props;
  }

  it("renders wordmark, binder switcher menu actions, and switches binders", () => {
    const props = renderPanel();

    expect(screen.getByText("OPTCG Binder")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Switch binder" }));

    fireEvent.click(screen.getByRole("menuitem", { name: "Wano" }));
    expect(props.setActiveLayoutId).toHaveBeenCalledWith("binder-b");
    expect(props.setActivePageIndex).toHaveBeenCalledWith(0);

    fireEvent.click(screen.getByRole("button", { name: "Switch binder" }));
    fireEvent.click(screen.getByRole("menuitem", { name: "New binder" }));
    expect(props.createNewLayout).toHaveBeenCalledTimes(1);
  });

  it("navigates between pages via thumbnails and opens delete confirmation", () => {
    const props = renderPanel();

    fireEvent.click(screen.getByRole("button", { name: "Go to Page 2" }));
    expect(props.setActivePageIndex).toHaveBeenCalledWith(1);

    fireEvent.click(screen.getByRole("button", { name: "Page 2 actions" }));
    fireEvent.click(screen.getByRole("menuitem", { name: "Delete page" }));

    expect(screen.getByText("Delete Page 2?")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Delete page" }));
    expect(props.deletePage).toHaveBeenCalledWith(1);
  });

  it("disables Delete page on the last remaining page", () => {
    const singlePageLayout = makeLayout({
      id: "solo",
      name: "Solo Binder",
      pages: [makePage("only")],
    });
    renderPanel({
      layouts: [singlePageLayout],
      activeLayoutId: singlePageLayout.id,
      activeLayout: singlePageLayout,
    });

    fireEvent.click(screen.getByRole("button", { name: "Page 1 actions" }));
    const deleteItem = screen.getByRole("menuitem", { name: "Delete page" }) as HTMLButtonElement;
    expect(deleteItem.disabled).toBe(true);
  });

  it("opens the About modal from the footer", () => {
    renderPanel();

    fireEvent.click(screen.getByRole("button", { name: "About / credits" }));
    expect(screen.getByText("About OPTCG Binder")).toBeTruthy();
    expect(screen.getByText(/domoslime/i)).toBeTruthy();
  });
});
