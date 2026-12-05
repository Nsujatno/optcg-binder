"use client";

import { track } from "@vercel/analytics";
import { ChangeEvent, DragEvent, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { ToastVariant } from "@/hooks/use-toast";
import { captureAnalytics, catalogCardProperties, type AnalyticsCard } from "@/lib/analytics";
import { portableLayouts, rememberBinderDraft, type BinderWorkspace } from "@/lib/binder-cloud";
import { optimizeImportedMichiArt } from "@/lib/michi-art";
import { useBinderSync } from "@/hooks/use-binder-sync";
import type { BinderLayout, BinderPage, BinderTemplateId, CardRecord } from "@/lib/types";
import {
  buildLayoutExport,
  createDuplicatedLayout,
  addPageToLayout,
  applyCardDropToPage,
  applyTemplateToLayout,
  clearSlotPlacement,
  clearPagePlacementsAndArt,
  deletePageFromLayout,
  duplicatePageInLayout,
  markLayoutsUpdated,
  parseImportedLayouts,
  placeCardInPageSlot,
  placeCardsInSlots,
  renameLayout as renameLayoutRecord,
  updateLayoutById,
  updateLayoutTheme,
  updatePageByIndex,
  upsertCardSnapshot as upsertCardSnapshotRecord,
} from "@/lib/planner-layout-editor";
import {
  getActiveLayout,
  getActivePagePlacedCardIds,
  getAvailableSlotIds,
  getCurrentSlotPosition,
  getOccupiedByArt,
  getPlacementCardSnapshots,
  getSelectedCard,
  getSelectedRegion,
  getTemplateValidationById,
  resolveCardPool,
} from "@/lib/planner-layout-selectors";
import {
  BINDER_BACKGROUNDS,
  createLayout,
  createId,
  getTemplate,
  loadPersistedState,
  matchesCardPlacementId,
  PAGE_BACKGROUNDS,
  PersistedState,
  STORAGE_KEY,
  validateLayoutForTemplate,
} from "@/lib/planner";

function getBinderStats(layout: BinderLayout) {
  return {
    binder_layout: getTemplate(layout.templateId).id,
    page_count: layout.pages.length,
    card_count: layout.pages.reduce((count, page) => count + Object.keys(page.placements).length, 0),
  };
}

export function useLayoutManager(
  cards: CardRecord[],
  onError?: (message: string, variant?: ToastVariant) => void,
  workspace?: BinderWorkspace,
) {
  const [layouts, setLayouts] = useState<BinderLayout[]>([]);
  const currentLayouts = useRef<BinderLayout[]>([]);
  const guestEditStarted = useRef(false);
  const [activeLayoutId, setActiveLayoutId] = useState<string>("");
  const [persistedCardSnapshots, setPersistedCardSnapshots] = useState<CardRecord[]>([]);
  const [activePageIndex, setActivePageIndex] = useState(0);
  const [selectedSlotId, setSelectedSlotId] = useState<string | null>(null);
  const [selectedRegionId, setSelectedRegionId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState("");
  const importInputRef = useRef<HTMLInputElement | null>(null);
  const hasHydrated = useRef(false);
  const onErrorRef = useRef(onError);
  useEffect(() => {
    onErrorRef.current = onError;
  });

  useEffect(() => {
    const persisted = workspace?.draft?.state ?? workspace?.state ?? loadPersistedState();
    currentLayouts.current = persisted.layouts;
    setLayouts(persisted.layouts);
    setActiveLayoutId(persisted.activeLayoutId);
    setPersistedCardSnapshots(persisted.cardSnapshots ?? []);
    hasHydrated.current = true;
  }, [workspace]);

  const resolvedCardPool = useMemo(() => {
    return resolveCardPool(cards, persistedCardSnapshots);
  }, [cards, persistedCardSnapshots]);

  const placementCardSnapshots = useMemo(
    () => getPlacementCardSnapshots(layouts, resolvedCardPool),
    [layouts, resolvedCardPool],
  );
  const cloudSave = useBinderSync(workspace, layouts, placementCardSnapshots);

  useLayoutEffect(() => {
    if (!workspace || !layouts.length || !activeLayoutId) return;
    rememberBinderDraft(workspace, cloudSave.dirty ? {
      state: { layouts, activeLayoutId, cardSnapshots: placementCardSnapshots },
      sync: cloudSave.store,
    } : undefined);
  }, [activeLayoutId, cloudSave.dirty, cloudSave.store, layouts, placementCardSnapshots, workspace]);

  useEffect(() => {
    if (!hasHydrated.current || !layouts.length || !activeLayoutId) {
      return;
    }

    if (workspace) {
      workspace.cloud.rememberSelection(activeLayoutId);
      return;
    }

    const state: PersistedState = {
      layouts,
      activeLayoutId,
      cardSnapshots: placementCardSnapshots,
    };
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      onErrorRef.current?.(
        "Unable to save binder changes to browser storage. Storage may be full or unavailable.",
      );
    }
  }, [activeLayoutId, layouts, placementCardSnapshots, workspace]);

  const activeLayout = useMemo(
    () => getActiveLayout(layouts, activeLayoutId),
    [activeLayoutId, layouts],
  );
  const activeTemplate = useMemo(
    () => getTemplate(activeLayout?.templateId ?? "3x3"),
    [activeLayout?.templateId],
  );
  const activePage = activeLayout?.pages[activePageIndex] ?? null;
  const selectedCard = useMemo(
    () => getSelectedCard(activePage, resolvedCardPool, selectedSlotId),
    [activePage?.placements, resolvedCardPool, selectedSlotId],
  );
  const selectedRegion = useMemo(
    () => getSelectedRegion(activePage, selectedRegionId),
    [activePage?.artRegions, selectedRegionId],
  );
  const occupiedByArt = useMemo(() => {
    return getOccupiedByArt(activePage);
  }, [activePage?.artRegions]);
  const currentSlotPosition = useMemo(() => {
    return getCurrentSlotPosition(selectedSlotId);
  }, [selectedSlotId]);
  const activeLayoutAssets = activeLayout?.assets ?? [];
  const activePagePlacedCardIds = useMemo(
    () => getActivePagePlacedCardIds(activePage),
    [activePage?.placements],
  );
  const activePagePlacedCardCount = activePagePlacedCardIds.length;
  const availableSlotIds = useMemo(() => {
    return getAvailableSlotIds(activePage, activeTemplate, occupiedByArt);
  }, [activePage, activeTemplate.cols, activeTemplate.rows, occupiedByArt]);
  const remainingPageCapacity = availableSlotIds.length;
  const templateValidationById = useMemo(() => {
    return getTemplateValidationById(activeLayout);
  }, [activeLayout]);

  function recordGuestEdit() {
    if (workspace || guestEditStarted.current) return;
    guestEditStarted.current = true;
    captureAnalytics("guest_edit_started", {});
  }

  function updateLayouts(
    updater: (layouts: BinderLayout[]) => BinderLayout[],
    nextActiveLayoutId?: string,
  ) {
    // Keep successive editor actions on the latest accepted state, even when React batches renders.
    const previous = currentLayouts.current;
    const updatedLayouts = markLayoutsUpdated(updater(previous), previous);
    currentLayouts.current = updatedLayouts;
    setLayouts(updatedLayouts);
    recordGuestEdit();
    const targetLayoutId = nextActiveLayoutId ?? activeLayoutId;
    if (targetLayoutId) setActiveLayoutId(targetLayoutId);
  }

  function updateActiveLayout(updater: (layout: BinderLayout) => BinderLayout) {
    const before = currentLayouts.current.find((layout) => layout.id === activeLayout?.id);
    if (!before) return;

    const after = updater(before);
    if (after === before) return;

    updateLayouts((current) => updateLayoutById(current, before.id, () => after));
    return { before, after };
  }

  function updateActivePage(updater: (page: BinderPage) => BinderPage) {
    return updateActiveLayout((layout) => {
      const page = layout.pages[activePageIndex];
      if (!page) return layout;
      const updatedPage = updater(page);
      return updatedPage === page ? layout : updatePageByIndex(layout, activePageIndex, () => updatedPage);
    });
  }

  function createNewLayout() {
    const layout = createLayout(`Binder ${currentLayouts.current.length + 1}`);
    setActivePageIndex(0);
    setSelectedSlotId("0-0");
    updateLayouts((currentLayouts) => [...currentLayouts, layout], layout.id);
    const stats = getBinderStats(layout);
    captureAnalytics("binder_created", { ...stats, quantity: 1, is_bulk: false });
    captureAnalytics("page_created", {
      page_layout: stats.binder_layout,
      page_count: stats.page_count,
      quantity: stats.page_count,
      is_bulk: false,
      action_source: "new_binder",
    });
    track("binder_created");
  }

  function duplicateLayout() {
    const source = currentLayouts.current.find((layout) => layout.id === activeLayout?.id);
    if (!source) return;
    const duplicate = createDuplicatedLayout(source);
    updateLayouts((currentLayouts) => [...currentLayouts, duplicate], duplicate.id);
    captureAnalytics("binder_duplicated", { ...getBinderStats(duplicate), quantity: 1, is_bulk: false });
  }

  function deleteLayout() {
    const deleting = currentLayouts.current.find((layout) => layout.id === activeLayout?.id);
    if (!deleting || currentLayouts.current.length <= 1) return;

    const remainingLayouts = currentLayouts.current.filter((layout) => layout.id !== deleting.id);
    setActivePageIndex(0);
    setSelectedRegionId(null);
    updateLayouts(() => remainingLayouts, remainingLayouts[0]?.id ?? "");
    captureAnalytics("binder_deleted", { ...getBinderStats(deleting), quantity: 1, is_bulk: false });
  }

  function renameLayout() {
    const name = renameDraft.trim();
    if (!activeLayout || !name) return;

    const updated = updateActiveLayout((layout) => layout.name === name ? layout : renameLayoutRecord(layout, name));
    setRenameDraft("");
    if (updated) {
      captureAnalytics("binder_renamed", { ...getBinderStats(updated.after), quantity: 1, is_bulk: false });
    }
  }

  function addPage() {
    const updated = updateActiveLayout(addPageToLayout);
    if (!updated) return;

    setActivePageIndex(updated.after.pages.length - 1);
    captureAnalytics("page_created", {
      page_layout: getTemplate(updated.after.templateId).id,
      page_count: updated.after.pages.length,
      quantity: 1,
      is_bulk: false,
      action_source: "add_page",
    });
    track("page_added", { method: "new" });
  }

  function duplicatePage(pageIndex?: number) {
    const targetIndex = typeof pageIndex === "number" ? pageIndex : activePageIndex;
    const updated = updateActiveLayout((layout) => duplicatePageInLayout(layout, targetIndex));
    if (!updated) return;

    const duplicate = updated.after.pages[targetIndex + 1];
    setActivePageIndex(targetIndex + 1);
    setSelectedRegionId(null);
    captureAnalytics("page_duplicated", {
      page_layout: getTemplate(updated.after.templateId).id,
      page_count: updated.after.pages.length,
      card_count: Object.keys(duplicate.placements).length,
      art_count: duplicate.artRegions.length,
      quantity: 1,
      is_bulk: false,
    });
    track("page_added", { method: "duplicate" });
  }

  function deletePage(pageIndex?: number) {
    const targetIndex = typeof pageIndex === "number" ? pageIndex : activePageIndex;
    const updated = updateActiveLayout((layout) =>
      layout.pages[targetIndex] ? deletePageFromLayout(layout, targetIndex) : layout,
    );
    if (!updated) return;

    if (targetIndex < activePageIndex) {
      setActivePageIndex(activePageIndex - 1);
    } else if (targetIndex === activePageIndex) {
      setActivePageIndex(Math.min(activePageIndex, updated.after.pages.length - 1));
      setSelectedRegionId(null);
      setSelectedSlotId(null);
    }

    const deletedPage = updated.before.pages[targetIndex];
    captureAnalytics("page_deleted", {
      page_layout: getTemplate(updated.after.templateId).id,
      page_count: updated.after.pages.length,
      card_count: Object.keys(deletedPage.placements).length,
      art_count: deletedPage.artRegions.length,
      quantity: 1,
      is_bulk: false,
    });
  }

  function clearSelectedSlot() {
    if (selectedSlotId) clearSlotById(selectedSlotId, "inspector");
  }

  function clearSlotById(slotId: string, actionSource: "canvas" | "inspector" = "canvas") {
    if (!slotId) return;

    const updated = updateActivePage((page) => page.placements[slotId] ? clearSlotPlacement(page, slotId) : page);
    if (!updated) return;

    const removed = updated.before.pages[activePageIndex].placements[slotId];
    captureAnalytics("card_removed", {
      ...catalogCardProperties(resolvedCardPool.find((card) => matchesCardPlacementId(card, removed))),
      page_layout: getTemplate(updated.after.templateId).id,
      action_source: actionSource,
      quantity: 1,
      is_bulk: false,
    });
  }

  function clearActivePage() {
    if (!activePage) {
      return;
    }

    const updated = updateActivePage((page) =>
      Object.keys(page.placements).length || page.artRegions.length ? clearPagePlacementsAndArt(page) : page,
    );
    setSelectedRegionId(null);
    setSelectedSlotId("0-0");
    if (updated) {
      const cleared = updated.before.pages[activePageIndex];
      captureAnalytics("page_cleared", {
        page_layout: getTemplate(updated.after.templateId).id,
        card_count: Object.keys(cleared.placements).length,
        art_count: cleared.artRegions.length,
      });
    }
  }

  function setTemplate(templateId: BinderTemplateId) {
    if (!activeLayout) {
      return;
    }

    if (activeLayout.templateId === templateId) {
      return;
    }

    const template = getTemplate(templateId);
    const validation = validateLayoutForTemplate(activeLayout, template);
    if (!validation.canApply) {
      onError?.(
        validation.reason
          ? `Unable to use ${template.name}: ${validation.reason}`
          : `Unable to use ${template.name}.`,
      );
      return;
    }

    const updated = updateActiveLayout((layout) => applyTemplateToLayout(layout, templateId));
    if (!updated) return;

    setSelectedRegionId(null);
    setSelectedSlotId("0-0");
    const pageCount = updated.after.pages.length;
    captureAnalytics("page_layout_changed", {
      page_layout: template.id,
      previous_page_layout: getTemplate(updated.before.templateId).id,
      page_count: pageCount,
      quantity: pageCount,
      is_bulk: pageCount > 1,
    });
  }

  function placeCardInSlot(
    targetSlotId: string,
    cardId: string,
    actionSource: "slot_catalog" | "visual_match" | "card_drop" = "slot_catalog",
    catalogCard?: AnalyticsCard,
  ) {
    if (!cardId) return;

    const updated = updateActivePage((page) =>
      page.placements[targetSlotId] === cardId || getOccupiedByArt(page).has(targetSlotId)
        ? page
        : placeCardInPageSlot(page, targetSlotId, cardId),
    );
    if (!updated) return;

    const previousId = updated.before.pages[activePageIndex].placements[targetSlotId];
    const resolvedCard = resolvedCardPool.find((entry) => matchesCardPlacementId(entry, cardId));
    const previousCard = previousId
      ? resolvedCardPool.find((entry) => matchesCardPlacementId(entry, previousId))
      : undefined;
    // Older saved pages can refer to the same catalog card by its printed code.
    if (previousCard && previousCard.id === resolvedCard?.id) return;
    if (actionSource === "card_drop" && !resolvedCard) return;

    const properties = {
      ...catalogCardProperties(catalogCard ?? resolvedCard),
      page_layout: getTemplate(updated.after.templateId).id,
      action_source: actionSource,
      quantity: 1,
      is_bulk: false,
    };
    if (previousId) {
      captureAnalytics("card_replaced", properties);
    } else {
      captureAnalytics("card_added", { ...properties, card_ids: properties.card_id ? [properties.card_id] : [] });
    }
  }

  function updateTheme<K extends keyof BinderLayout["theme"]>(
    key: K,
    value: BinderLayout["theme"][K],
  ) {
    const updated = updateActiveLayout((layout) => layout.theme[key] === value ? layout : updateLayoutTheme(layout, key, value));
    if (!updated || (key !== "binderBackground" && key !== "pageBackground")) return;

    const palette = key === "binderBackground" ? BINDER_BACKGROUNDS : PAGE_BACKGROUNDS;
    const presetColor = palette.find((color) => color === value);
    const background = {
      color_source: presetColor ? "preset" as const : "custom" as const,
      preset_color: presetColor,
    };
    if (key === "binderBackground") {
      captureAnalytics("binder_customized", {
        ...getBinderStats(updated.after), ...background, customization_type: "binder_background",
      });
    } else {
      captureAnalytics("page_customized", {
        page_layout: getTemplate(updated.after.templateId).id,
        page_count: updated.after.pages.length,
        ...background,
        customization_type: "page_background",
      });
    }
  }

  async function exportLayouts() {
    let exportedLayouts = layouts;
    try {
      if (workspace) exportedLayouts = await portableLayouts(layouts);
    } catch {
      onError?.("The binder backup could not be downloaded. Please try again.");
      return;
    }
    const blob = new Blob(
      [buildLayoutExport(exportedLayouts, activeLayoutId, placementCardSnapshots)],
      { type: "application/json" },
    );
    const url = window.URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "one-piece-binder-layouts.json";
    link.click();
    window.URL.revokeObjectURL(url);
    if (layouts.length) {
      captureAnalytics("binder_backup_downloaded", {
        export_format: "json",
        quantity: layouts.length,
        page_count: layouts.reduce((count, layout) => count + layout.pages.length, 0),
        is_bulk: layouts.length > 1,
      });
    }
  }

  async function importLayouts(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) {
      return;
    }

    const text = await file.text();
    const parsed = parseImportedLayouts(text) as PersistedState;
    for (const layout of parsed.layouts) {
      const assets = [];
      for (const asset of layout.assets) assets.push(await optimizeImportedMichiArt(asset));
      layout.assets = assets;
    }
    if (workspace) {
      const copies = parsed.layouts.map((layout) => ({ ...layout, id: createId("layout") }));
      const selected = copies[parsed.layouts.findIndex((layout) => layout.id === parsed.activeLayoutId)] ?? copies[0];
      updateLayouts((existing) => [...existing, ...copies], selected.id);
      setPersistedCardSnapshots((existing) => resolveCardPool(parsed.cardSnapshots ?? [], existing));
    } else {
      currentLayouts.current = parsed.layouts;
      setLayouts(parsed.layouts);
      setActiveLayoutId(parsed.activeLayoutId ?? parsed.layouts[0].id);
      recordGuestEdit();
      setPersistedCardSnapshots(parsed.cardSnapshots ?? []);
    }
    setActivePageIndex(0);
    setSelectedSlotId("0-0");
    setSelectedRegionId(null);
    const stats = parsed.layouts.map(getBinderStats);
    captureAnalytics("binders_imported", {
      import_format: "json",
      quantity: parsed.layouts.length,
      page_count: stats.reduce((count, item) => count + item.page_count, 0),
      card_count: stats.reduce((count, item) => count + item.card_count, 0),
      is_bulk: parsed.layouts.length > 1,
    });
  }

  function handleCardDrop(event: DragEvent<HTMLElement>, targetSlotId: string) {
    event.preventDefault();

    if (!activePage || occupiedByArt.has(targetSlotId)) {
      return;
    }

    const cardId = event.dataTransfer.getData("text/plain");
    const sourceSlotId = event.dataTransfer.getData("application/x-source-slot");
    if (!cardId) {
      return;
    }

    if (!sourceSlotId) {
      placeCardInSlot(targetSlotId, cardId, "card_drop");
      return;
    }

    const updated = updateActivePage((page) => applyCardDropToPage(page, targetSlotId, cardId, sourceSlotId));
    if (!updated) return;

    const before = updated.before.pages[activePageIndex].placements;
    if (before[sourceSlotId] !== cardId || before[targetSlotId] === cardId) return;

    const swap = Boolean(before[targetSlotId]);
    captureAnalytics("card_moved", {
      ...catalogCardProperties(resolvedCardPool.find((card) => matchesCardPlacementId(card, cardId))),
      page_layout: getTemplate(updated.after.templateId).id,
      move_type: swap ? "swap" : "move",
      quantity: swap ? 2 : 1,
      is_bulk: false,
    });
  }

  function placeCardsInNextEmptySlots(cardIds: string[]) {
    if (!activePage || !cardIds.length) {
      return;
    }

    const targetSlotIds = availableSlotIds.slice(0, cardIds.length);
    if (!targetSlotIds.length) {
      return;
    }

    const updated = updateActivePage((page) => placeCardsInSlots(page, targetSlotIds, cardIds));
    if (!updated) return;

    const before = updated.before.pages[activePageIndex].placements;
    const after = updated.after.pages[activePageIndex].placements;
    const added = targetSlotIds.filter((slotId) => !before[slotId] && after[slotId]);
    if (!added.length) return;

    const cardsAdded = added.map((slotId) =>
      catalogCardProperties(resolvedCardPool.find((card) => matchesCardPlacementId(card, after[slotId]))),
    );
    captureAnalytics("card_added", {
      ...(cardsAdded.length === 1 ? cardsAdded[0] : {}),
      card_ids: cardsAdded.flatMap(({ card_id }) => card_id ? [card_id] : []),
      page_layout: getTemplate(updated.after.templateId).id,
      action_source: "bulk_catalog",
      quantity: added.length,
      is_bulk: true,
    });
  }

  function upsertCardSnapshot(card: CardRecord) {
    setPersistedCardSnapshots((current) => upsertCardSnapshotRecord(current, card));
  }

  function addImportedBinders(imported: Awaited<ReturnType<BinderWorkspace["cloud"]["importBinder"]>>[]) {
    if (!workspace || !imported.length) return;
    const existing = currentLayouts.current;
    const newBinders = imported.filter(({ layout }) => !existing.some(({ id }) => id === layout.id));
    if (!newBinders.length) return;
    for (const { layout, revision } of newBinders) cloudSave.registerImported(layout, revision);

    const emptyStarter = workspace.revisions.size === 0 && existing.length === 1 && existing[0] === workspace.state.layouts[0];
    currentLayouts.current = [...(emptyStarter ? [] : existing), ...newBinders.map(({ layout }) => layout)];
    setLayouts(currentLayouts.current);
    setActiveLayoutId(newBinders[0].layout.id);
    setActivePageIndex(0);
    setSelectedSlotId(null);
    setSelectedRegionId(null);
    setPersistedCardSnapshots((snapshots) => resolveCardPool(newBinders.flatMap(({ cardSnapshots }) => cardSnapshots), snapshots));
  }

  return {
    layouts,
    activeLayoutId,
    setActiveLayoutId,
    activePageIndex,
    setActivePageIndex,
    selectedSlotId,
    setSelectedSlotId,
    selectedRegionId,
    setSelectedRegionId,
    renameDraft,
    setRenameDraft,
    importInputRef,
    activeLayout,
    activeTemplate,
    activePage,
    selectedCard,
    selectedRegion,
    occupiedByArt,
    currentSlotPosition,
    activeLayoutAssets,
    resolvedCardPool,
    activePagePlacedCardIds,
    activePagePlacedCardCount,
    availableSlotIds,
    remainingPageCapacity,
    templateValidationById,
    updateLayouts,
    updateActiveLayout,
    updateActivePage,
    createNewLayout,
    duplicateLayout,
    deleteLayout,
    renameLayout,
    addPage,
    duplicatePage,
    deletePage,
    clearSelectedSlot,
    clearSlotById,
    clearActivePage,
    placeCardInSlot,
    setTemplate,
    updateTheme,
    exportLayouts,
    importLayouts,
    handleCardDrop,
    placeCardsInNextEmptySlots,
    upsertCardSnapshot,
    cloudSave,
    addImportedBinders,
  };
}

export type LayoutManager = ReturnType<typeof useLayoutManager>;
