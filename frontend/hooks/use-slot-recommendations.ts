"use client";

import { useMemo, useRef, useState } from "react";
import type { ToastVariant } from "@/hooks/use-toast";
import { captureAnalytics, type AnalyticsCard } from "@/lib/analytics";
import { ApiError, getSlotRecommendationsClient } from "@/lib/api-client";
import type {
  BinderPage,
  BinderTemplate,
  CardRecord,
  RecommendationPlacementRecord,
  SlotRecommendationRecord,
} from "@/lib/types";
import { matchesCardPlacementId } from "@/lib/planner";

type UseSlotRecommendationsArgs = {
  activePage: BinderPage | null;
  activeTemplate: BinderTemplate;
  resolvedCardPool: CardRecord[];
  selectedSlotId: string | null;
  selectedCard: CardRecord | null;
  setErrorMessage: (message: string, variant?: ToastVariant) => void;
  placeCardInSlot: (slotId: string, cardId: string, actionSource: "visual_match", card?: AnalyticsCard) => void;
  upsertCardSnapshot: (card: CardRecord) => void;
};

function buildPlacementRecords(
  activePage: BinderPage | null,
  resolvedCardPool: CardRecord[],
): RecommendationPlacementRecord[] {
  if (!activePage) {
    return [];
  }

  return Object.entries(activePage.placements)
    .map(([slotId, placementId]) => {
      const card = resolvedCardPool.find((entry) => matchesCardPlacementId(entry, placementId));
      if (!card) {
        return null;
      }

      return {
        slotId,
        id: card.id,
        setId: card.setId,
        setName: card.setName,
        cardSetId: card.cardSetId,
        name: card.name,
        imageUrl: card.imageUrl,
        marketPrice: card.marketPrice,
        rarity: card.rarity,
        color: card.color,
        type: card.type,
        subTypes: card.subTypes,
      };
    })
    .filter((item): item is RecommendationPlacementRecord => item !== null);
}

export function useSlotRecommendations({
  activePage,
  activeTemplate,
  resolvedCardPool,
  selectedSlotId,
  selectedCard,
  setErrorMessage,
  placeCardInSlot,
  upsertCardSnapshot,
}: UseSlotRecommendationsArgs) {
  const [panelOpen, setPanelOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [recommendations, setRecommendations] = useState<SlotRecommendationRecord[]>([]);
  const [emptyState, setEmptyState] = useState(false);
  const [requestedSlotId, setRequestedSlotId] = useState<string | null>(null);
  const latestRequest = useRef(0);

  const placementRecords = useMemo(
    () => buildPlacementRecords(activePage, resolvedCardPool),
    [activePage, resolvedCardPool],
  );
  const pageEligible = Boolean(
    activeTemplate.rows >= 2 &&
      activeTemplate.cols >= 2 &&
      placementRecords.length >= 1,
  );
  const featureEligible = Boolean(selectedSlotId && !selectedCard && pageEligible);
  const panelVisible = Boolean(
    panelOpen &&
      featureEligible &&
      selectedSlotId &&
      requestedSlotId === selectedSlotId,
  );

  async function openRecommendations(targetSlotId?: string) {
    const slotId = typeof targetSlotId === "string" ? targetSlotId : selectedSlotId;
    if (!slotId || !pageEligible || activePage?.placements[slotId]) {
      return;
    }

    const requestId = ++latestRequest.current;
    setRequestedSlotId(slotId);
    setLoading(true);
    setPanelOpen(true);
    setRecommendations([]);
    setEmptyState(false);

    try {
      const payload = await getSlotRecommendationsClient({
        selectedSlotId: slotId,
        templateId: activeTemplate.id,
        placements: placementRecords,
      });
      if (requestId !== latestRequest.current) return;

      setRecommendations(payload.recommendations);
      setEmptyState(payload.recommendations.length === 0);
      setErrorMessage("");
      captureAnalytics("visual_matches_loaded", {
        page_layout: activeTemplate.id,
        result_count: payload.recommendations.length,
      });
    } catch (error) {
      if (requestId !== latestRequest.current) return;

      setRequestedSlotId(null);
      setPanelOpen(false);
      setRecommendations([]);
      setEmptyState(false);
      if (error instanceof ApiError && error.status === 429) {
        setErrorMessage(
          "You hit the recommendation rate limit. Please wait and try again.",
          "warning",
        );
      } else {
        setErrorMessage("Could not load matches right now.");
      }
    } finally {
      if (requestId === latestRequest.current) {
        setLoading(false);
      }
    }
  }

  function closeRecommendations() {
    latestRequest.current += 1;
    setRequestedSlotId(null);
    setLoading(false);
    setPanelOpen(false);
    setRecommendations([]);
    setEmptyState(false);
  }

  function applyRecommendation(cardId: string) {
    if (!selectedSlotId) {
      return;
    }

    const selectedRecommendation = recommendations.find((item) => item.id === cardId);
    if (selectedRecommendation) {
      upsertCardSnapshot({
        id: selectedRecommendation.id,
        setId: selectedRecommendation.setId,
        setName: selectedRecommendation.setName,
        cardSetId: selectedRecommendation.cardSetId,
        name: selectedRecommendation.name,
        imageUrl: selectedRecommendation.imageUrl,
        marketPrice: selectedRecommendation.marketPrice,
        rarity: selectedRecommendation.rarity,
        color: selectedRecommendation.color,
        type: selectedRecommendation.type,
        cost: null,
        power: null,
        life: null,
        counter: null,
        attribute: null,
        subTypes: selectedRecommendation.subTypes,
        text: "",
        scrapedAt: null,
      });
    }

    placeCardInSlot(selectedSlotId, cardId, "visual_match", selectedRecommendation);
    closeRecommendations();
  }

  return {
    recommendationPanelOpen: panelVisible,
    recommendationLoading: loading,
    recommendationEmptyState: emptyState,
    recommendations,
    recommendationPageEligible: pageEligible,
    recommendationFeatureEligible: featureEligible,
    openRecommendations,
    closeRecommendations,
    applyRecommendation,
  };
}
