"use client";

import { useMemo, useRef, useState } from "react";
import { captureAnalytics, catalogSetCode } from "@/lib/analytics";
import type { CardRecord, SetRecord } from "@/lib/types";

type UseCatalogModalArgs = {
  sets: SetRecord[];
  cardsBySetId: Record<string, CardRecord[]>;
  loadingBySetId: Record<string, boolean>;
  ensureSetCardsLoaded: (setId: string) => Promise<number | undefined>;
  ensureNameSearchLoaded: (sourceId: string, cardName: string) => Promise<number | undefined>;
};

export function useCatalogModal({
  sets,
  cardsBySetId,
  loadingBySetId,
  ensureSetCardsLoaded,
  ensureNameSearchLoaded,
}: UseCatalogModalArgs) {
  const [selectedSetId, setSelectedSetId] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [modalSearch, setModalSearch] = useState("");
  const [catalogMode, setCatalogMode] = useState<"bulk" | "single-slot">("bulk");
  const [singleSlotId, setSingleSlotId] = useState<string | null>(null);
  const sourceRequest = useRef(0);

  const selectedSet = useMemo(() => sets.find((set) => set.id === selectedSetId) ?? null, [
    selectedSetId,
    sets,
  ]);
  const cards = selectedSetId ? cardsBySetId[selectedSetId] ?? [] : [];
  const cardLoading = selectedSetId ? loadingBySetId[selectedSetId] ?? false : false;
  const actionSource = catalogMode === "bulk" ? "bulk_catalog" : "slot_catalog";

  async function selectModalSet(setId: string) {
    if (selectedSetId === setId && cardsBySetId[setId]) return;

    const request = ++sourceRequest.current;
    setSelectedSetId(setId);
    const resultCount = await ensureSetCardsLoaded(setId);
    if (request === sourceRequest.current && resultCount !== undefined) {
      captureAnalytics("filter_applied", {
        filter_type: "set",
        filter_value: catalogSetCode(sets.find((set) => set.id === setId)?.code),
        result_count: resultCount,
        action_source: actionSource,
      });
    }
  }

  async function submitModalSearch(cardName: string) {
    const trimmed = cardName.trim();
    if (!trimmed) {
      return;
    }

    const syntheticSetId = `name-search:${trimmed.toLowerCase()}`;
    const request = ++sourceRequest.current;
    setSelectedSetId(syntheticSetId);
    const resultCount = await ensureNameSearchLoaded(syntheticSetId, trimmed);
    if (request === sourceRequest.current && resultCount !== undefined) {
      captureAnalytics("card_searched", { result_count: resultCount, action_source: actionSource });
    }
  }

  function resetModalContext(mode: "bulk" | "single-slot", slotId: string | null) {
    sourceRequest.current += 1;
    setCatalogMode(mode);
    setSingleSlotId(slotId);
    setSelectedSetId("");
    setModalSearch("");
  }

  function openBulkCatalogModal() {
    resetModalContext("bulk", null);
    setModalOpen(true);
  }

  function openSingleSlotCatalogModal(slotId: string) {
    resetModalContext("single-slot", slotId);
    setModalOpen(true);
  }

  function closeSetModal() {
    setModalOpen(false);
    resetModalContext("bulk", null);
  }

  return {
    selectedSetId,
    selectedSet,
    modalOpen,
    modalSearch,
    filteredCards: cards,
    cardLoading,
    catalogMode,
    singleSlotId,
    openBulkCatalogModal,
    openSingleSlotCatalogModal,
    selectModalSet,
    submitModalSearch,
    closeSetModal,
    setModalSearch,
  };
}
