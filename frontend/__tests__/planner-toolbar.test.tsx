import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { PlannerToolbar } from "@/components/planner/planner-toolbar";
import { getTemplate, type TemplateResizeValidation } from "@/lib/planner";
import type { BinderTemplateId } from "@/lib/types";

function makeValidationMap(
  overrides?: Partial<Record<BinderTemplateId, Partial<TemplateResizeValidation>>>,
) {
  const ids: BinderTemplateId[] = ["1x1", "2x2", "3x3", "4x4"];
  return new Map<BinderTemplateId, TemplateResizeValidation>(
    ids.map((id) => {
      const template = getTemplate(id);
      const base: TemplateResizeValidation = {
        canApply: true,
        cardCount: 0,
        templateCapacity: template.rows * template.cols,
        hasTooManyCards: false,
        hasOutOfBoundsArt: false,
        reason: null,
      };
      return [id, { ...base, ...(overrides?.[id] ?? {}) }];
    }),
  );
}

describe("PlannerToolbar", () => {
  afterEach(() => {
    cleanup();
  });

  it("shows page position, formatted value, and fires page navigation callbacks", () => {
    const goToPreviousPage = vi.fn();
    const goToNextPage = vi.fn();

    render(
      <PlannerToolbar
        activePageIndex={1}
        activePageTotal={142.37}
        activeTemplate={getTemplate("3x3")}
        activeTemplateId="3x3"
        exportLayouts={vi.fn()}
        goToNextPage={goToNextPage}
        goToPreviousPage={goToPreviousPage}
        openAddCards={vi.fn()}
        openClearPage={vi.fn()}
        openDownload={vi.fn()}
        setTemplate={vi.fn()}
        setZoomMode={vi.fn()}
        templateValidationById={makeValidationMap()}
        totalPages={5}
        triggerImport={vi.fn()}
        zoomMode="fit"
      />,
    );

    expect(screen.getByText("Page 2 of 5")).toBeTruthy();
    expect(screen.getByText("$142.37")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Previous page" }));
    fireEvent.click(screen.getByRole("button", { name: "Next page" }));

    expect(goToPreviousPage).toHaveBeenCalledTimes(1);
    expect(goToNextPage).toHaveBeenCalledTimes(1);
  });

  it("disables previous on first page and next on last page", () => {
    const { rerender } = render(
      <PlannerToolbar
        activePageIndex={0}
        activePageTotal={0}
        activeTemplate={getTemplate("3x3")}
        activeTemplateId="3x3"
        exportLayouts={vi.fn()}
        goToNextPage={vi.fn()}
        goToPreviousPage={vi.fn()}
        openAddCards={vi.fn()}
        openClearPage={vi.fn()}
        openDownload={vi.fn()}
        setTemplate={vi.fn()}
        setZoomMode={vi.fn()}
        templateValidationById={makeValidationMap()}
        totalPages={1}
        triggerImport={vi.fn()}
        zoomMode="fit"
      />,
    );

    expect((screen.getByRole("button", { name: "Previous page" }) as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByRole("button", { name: "Next page" }) as HTMLButtonElement).disabled).toBe(true);

    rerender(
      <PlannerToolbar
        activePageIndex={2}
        activePageTotal={0}
        activeTemplate={getTemplate("3x3")}
        activeTemplateId="3x3"
        exportLayouts={vi.fn()}
        goToNextPage={vi.fn()}
        goToPreviousPage={vi.fn()}
        openAddCards={vi.fn()}
        openClearPage={vi.fn()}
        openDownload={vi.fn()}
        setTemplate={vi.fn()}
        setZoomMode={vi.fn()}
        templateValidationById={makeValidationMap()}
        totalPages={3}
        triggerImport={vi.fn()}
        zoomMode="fit"
      />,
    );

    expect((screen.getByRole("button", { name: "Previous page" }) as HTMLButtonElement).disabled).toBe(false);
    expect((screen.getByRole("button", { name: "Next page" }) as HTMLButtonElement).disabled).toBe(true);
  });

  it("exposes grid size options with validation reasons and invokes setTemplate", () => {
    const setTemplate = vi.fn();

    render(
      <PlannerToolbar
        activePageIndex={0}
        activePageTotal={0}
        activeTemplate={getTemplate("3x3")}
        activeTemplateId="3x3"
        exportLayouts={vi.fn()}
        goToNextPage={vi.fn()}
        goToPreviousPage={vi.fn()}
        openAddCards={vi.fn()}
        openClearPage={vi.fn()}
        openDownload={vi.fn()}
        setTemplate={setTemplate}
        setZoomMode={vi.fn()}
        templateValidationById={makeValidationMap({
          "1x1": { canApply: false, reason: "5 cards exceed 1 slots." },
        })}
        totalPages={1}
        triggerImport={vi.fn()}
        zoomMode="fit"
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: /3×3/ }));

    const blocked = screen.getByRole("menuitem", { name: /1×1/ }) as HTMLButtonElement;
    expect(blocked.disabled).toBe(true);
    expect(screen.getByText("5 cards exceed 1 slots.")).toBeTruthy();

    fireEvent.click(screen.getByRole("menuitem", { name: /4×4/ }));
    expect(setTemplate).toHaveBeenCalledWith("4x4");
  });

  it("exposes Add cards, Download, Import JSON, Export JSON, and Clear page actions", () => {
    const openAddCards = vi.fn();
    const openDownload = vi.fn();
    const triggerImport = vi.fn();
    const exportLayouts = vi.fn();
    const openClearPage = vi.fn();

    render(
      <PlannerToolbar
        activePageIndex={0}
        activePageTotal={0}
        activeTemplate={getTemplate("3x3")}
        activeTemplateId="3x3"
        exportLayouts={exportLayouts}
        goToNextPage={vi.fn()}
        goToPreviousPage={vi.fn()}
        openAddCards={openAddCards}
        openClearPage={openClearPage}
        openDownload={openDownload}
        setTemplate={vi.fn()}
        setZoomMode={vi.fn()}
        templateValidationById={makeValidationMap()}
        totalPages={1}
        triggerImport={triggerImport}
        zoomMode="fit"
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: /Add cards/ }));
    expect(openAddCards).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole("button", { name: /Download/ }));
    expect(openDownload).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole("button", { name: "More actions" }));
    fireEvent.click(screen.getByRole("menuitem", { name: "Import JSON" }));
    expect(triggerImport).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole("button", { name: "More actions" }));
    fireEvent.click(screen.getByRole("menuitem", { name: "Export JSON" }));
    expect(exportLayouts).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole("button", { name: "More actions" }));
    fireEvent.click(screen.getByRole("menuitem", { name: "Clear page" }));
    expect(openClearPage).toHaveBeenCalledTimes(1);
  });

  it("toggles between Fit and 100% canvas zoom modes", () => {
    const setZoomMode = vi.fn();

    render(
      <PlannerToolbar
        activePageIndex={0}
        activePageTotal={0}
        activeTemplate={getTemplate("3x3")}
        activeTemplateId="3x3"
        exportLayouts={vi.fn()}
        goToNextPage={vi.fn()}
        goToPreviousPage={vi.fn()}
        openAddCards={vi.fn()}
        openClearPage={vi.fn()}
        openDownload={vi.fn()}
        setTemplate={vi.fn()}
        setZoomMode={setZoomMode}
        templateValidationById={makeValidationMap()}
        totalPages={1}
        triggerImport={vi.fn()}
        zoomMode="fit"
      />,
    );

    expect(screen.getByRole("button", { name: "Fit" }).getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByRole("button", { name: "100%" }).getAttribute("aria-pressed")).toBe("false");

    fireEvent.click(screen.getByRole("button", { name: "100%" }));
    expect(setZoomMode).toHaveBeenCalledWith("actual");

    fireEvent.click(screen.getByRole("button", { name: "Fit" }));
    expect(setZoomMode).toHaveBeenCalledWith("fit");
  });
});
