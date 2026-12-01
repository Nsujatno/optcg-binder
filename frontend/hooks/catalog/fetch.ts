"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ToastVariant } from "@/hooks/use-toast";
import { getCardsBySetClient, getFilteredCardsClient, getSetsClient } from "@/lib/api-client";
import type { CardRecord, SetRecord } from "@/lib/types";

export function useCatalogFetch(onError?: (message: string, variant?: ToastVariant) => void) {
  const [sets, setSets] = useState<SetRecord[]>([]);
  const [cardsBySetId, setCardsBySetId] = useState<Record<string, CardRecord[]>>({});
  const [loadingBySetId, setLoadingBySetId] = useState<Record<string, boolean>>({});
  const [setLoading, setSetLoading] = useState(false);
  const pendingCards = useRef(new Map<string, Promise<number | undefined>>());

  const setErrorMessage = useCallback(
    (message: string, variant: ToastVariant = "error") => {
      if (!message.trim()) {
        return;
      }
      onError?.(message, variant);
    },
    [onError],
  );

  useEffect(() => {
    let cancelled = false;

    async function loadSets() {
      setSetLoading(true);
      try {
        const payload = await getSetsClient();
        if (!cancelled) {
          setSets(payload.sets);
        }
      } catch {
        if (!cancelled) {
          setErrorMessage("Could not load sets right now.");
        }
      } finally {
        if (!cancelled) {
          setSetLoading(false);
        }
      }
    }

    loadSets();
    return () => {
      cancelled = true;
    };
  }, [setErrorMessage]);

  const allLoadedCards = useMemo(() => Object.values(cardsBySetId).flat(), [cardsBySetId]);

  function loadCards(
    sourceId: string,
    requestCards: () => Promise<{ cards: CardRecord[] }>,
    errorMessage: string,
  ) {
    const cached = cardsBySetId[sourceId];
    if (cached) return Promise.resolve(cached.length);

    const pending = pendingCards.current.get(sourceId);
    if (pending) return pending;

    setLoadingBySetId((current) => ({ ...current, [sourceId]: true }));
    const request = requestCards().then(({ cards }) => {
      setCardsBySetId((current) => ({ ...current, [sourceId]: cards }));
      return cards.length;
    }).catch(() => {
      setErrorMessage(errorMessage);
      return undefined;
    }).finally(() => {
      pendingCards.current.delete(sourceId);
      setLoadingBySetId((current) => ({ ...current, [sourceId]: false }));
    });
    pendingCards.current.set(sourceId, request);
    return request;
  }

  function ensureSetCardsLoaded(setId: string) {
    return loadCards(setId, () => getCardsBySetClient(setId), "Could not load cards for that set right now.");
  }

  function ensureNameSearchLoaded(sourceId: string, cardName: string) {
    return loadCards(sourceId, () => getFilteredCardsClient(cardName), "Could not search cards right now.");
  }

  return {
    sets,
    cardsBySetId,
    loadingBySetId,
    setLoading,
    allLoadedCards,
    setErrorMessage,
    ensureSetCardsLoaded,
    ensureNameSearchLoaded,
  };
}
