"use client";

import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { Check, MagnifyingGlass, X } from "@phosphor-icons/react";
import type { PlannerState } from "@/hooks/use-planner-state";
import { analyticsAttributes } from "@/lib/analytics";
import { formatPrice, groupSetsByCategory } from "@/lib/planner";

// How many cards to render initially and to reveal each time the user scrolls near the end.
const CARD_PAGE_SIZE = 12;

type SetCardsModalProps = Pick<
  PlannerState,
  | "sets"
  | "selectedSetId"
  | "modalOpen"
  | "closeSetModal"
  | "selectedSet"
  | "cardLoading"
  | "filteredCards"
  | "modalSearch"
  | "setModalSearch"
  | "remainingPageCapacity"
  | "activePagePlacedCardIds"
  | "placeCardsInNextEmptySlots"
  | "catalogMode"
  | "singleSlotId"
  | "selectModalSet"
  | "submitModalSearch"
  | "placeCardInSlot"
>;

export function SetCardsModal({
  sets,
  selectedSetId,
  modalOpen,
  closeSetModal,
  selectedSet,
  cardLoading,
  filteredCards,
  modalSearch,
  setModalSearch,
  remainingPageCapacity,
  activePagePlacedCardIds,
  placeCardsInNextEmptySlots,
  catalogMode,
  singleSlotId,
  selectModalSet,
  submitModalSearch,
  placeCardInSlot,
}: SetCardsModalProps) {
  const [selectedCardIds, setSelectedCardIds] = useState<string[]>([]);
  const [visibleCount, setVisibleCount] = useState(CARD_PAGE_SIZE);
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const sentinelRef = useRef<HTMLDivElement>(null);
  const placedCardIds = useMemo(() => new Set(activePagePlacedCardIds), [activePagePlacedCardIds]);

  const visibleCards = filteredCards.slice(0, visibleCount);
  const hasMoreCards = visibleCount < filteredCards.length;

  useEffect(() => {
    if (!modalOpen) {
      setSelectedCardIds([]);
      return;
    }

    const originalOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const onEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        closeSetModal();
      }
    };

    window.addEventListener("keydown", onEscape);
    return () => {
      document.body.style.overflow = originalOverflow;
      window.removeEventListener("keydown", onEscape);
    };
  }, [closeSetModal, modalOpen]);

  useEffect(() => {
    setSelectedCardIds([]);
  }, [selectedSetId]);

  // Reset the visible window when switching source/search (adjust state during render).
  const [windowedSetId, setWindowedSetId] = useState(selectedSetId);
  if (windowedSetId !== selectedSetId) {
    setWindowedSetId(selectedSetId);
    setVisibleCount(CARD_PAGE_SIZE);
  }

  // Scroll back to the top when the shown source/search changes.
  useEffect(() => {
    scrollContainerRef.current?.scrollTo?.({ top: 0 });
  }, [selectedSetId]);

  // Reveal more cards as the sentinel near the bottom scrolls into view.
  useEffect(() => {
    if (!hasMoreCards) {
      return;
    }

    const root = scrollContainerRef.current;
    const target = sentinelRef.current;
    if (!root || !target) {
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          setVisibleCount((count) => count + CARD_PAGE_SIZE);
        }
      },
      { root, rootMargin: "200px" },
    );
    observer.observe(target);
    return () => observer.disconnect();
  }, [hasMoreCards, visibleCount, filteredCards]);

  useEffect(() => {
    setSelectedCardIds((current) =>
      current.filter((cardId) => !placedCardIds.has(cardId)).slice(0, remainingPageCapacity),
    );
  }, [placedCardIds, remainingPageCapacity]);

  if (!modalOpen) {
    return null;
  }

  const selectedCardIdSet = new Set(selectedCardIds);

  function toggleCard(cardId: string) {
    if (placedCardIds.has(cardId)) {
      return;
    }

    setSelectedCardIds((current) => {
      if (current.includes(cardId)) {
        return current.filter((id) => id !== cardId);
      }

      if (current.length >= remainingPageCapacity) {
        return current;
      }

      return [...current, cardId];
    });
  }

  function handleConfirm() {
    if (!selectedCardIds.length) {
      return;
    }

    placeCardsInNextEmptySlots(selectedCardIds);
    closeSetModal();
  }

  async function handleSearchSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await submitModalSearch(modalSearch);
  }

  const searchQueryLabel = selectedSetId.startsWith("name-search:")
    ? `Search: "${selectedSetId.slice("name-search:".length)}"`
    : null;

  return (
    <div
      aria-modal="true"
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/75 p-4"
      onClick={closeSetModal}
      role="dialog"
    >
      <div
        className="flex max-h-[90vh] w-full max-w-[90rem] flex-col overflow-hidden rounded-xl border border-[#313131] bg-[#181818] shadow-2xl"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 border-b border-[#313131] px-6 py-4">
          <div>
            <h2 className="title-1 text-[#F5F5F5]">
              {catalogMode === "bulk" ? "Add cards to page" : "Pick a card for this slot"}
            </h2>
            <p className="mt-1 caption-2 text-[#A3A3A3]">
              {catalogMode === "bulk"
                ? `Select up to ${remainingPageCapacity} card${remainingPageCapacity === 1 ? "" : "s"}, then confirm.`
                : "Click a card to place it immediately."}
            </p>
          </div>
          <button
            aria-label="Close"
            className="ui-focus-ring ui-transition flex h-8 w-8 items-center justify-center rounded-md text-[#A3A3A3] hover:bg-[#272727] hover:text-[#F5F5F5]"
            onClick={closeSetModal}
            type="button"
          >
            <X size={16} weight="bold" />
          </button>
        </div>

        <form
          className="flex items-center gap-2 border-b border-[#313131] px-6 py-3"
          onSubmit={handleSearchSubmit}
        >
          <div className="relative flex-1">
            <MagnifyingGlass
              className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-[#A3A3A3]"
              size={16}
            />
            <input
              aria-label="Search cards by name"
              className="ui-focus-ring h-9 w-full rounded-md border border-[#313131] bg-[#1F1F1F] pr-3 pl-9 body-6 text-[#F5F5F5] placeholder:text-[#737373]"
              data-ph-no-autocapture=""
              onChange={(event) => setModalSearch(event.target.value)}
              placeholder="Search cards by name"
              value={modalSearch}
            />
          </div>
          <button
            {...analyticsAttributes("search-cards")}
            className="ui-focus-ring ui-transition flex h-9 shrink-0 items-center gap-2 rounded-md border border-[#313131] bg-[#1F1F1F] px-4 button-sm text-[#F5F5F5] hover:bg-[#272727] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-45"
            disabled={!modalSearch.trim()}
            type="submit"
          >
            <MagnifyingGlass size={15} weight="bold" />
            <span>Search</span>
          </button>
        </form>

        <div className="grid min-h-0 flex-1 lg:grid-cols-[260px_minmax(0,1fr)]">
          <aside className="planner-scrollbar space-y-4 overflow-y-auto border-r border-[#313131] bg-[#181818] p-3">
            {groupSetsByCategory(sets).map((group) => (
              <div key={group.category} className="space-y-1">
                <p className="px-2 py-1 caption-4 text-[#A3A3A3]">{group.label}</p>
                {group.sets.map((set) => {
                  const isActive = selectedSetId === set.id;

                  return (
                    <button
                      key={set.id}
                      {...analyticsAttributes("filter-cards")}
                      className={`ui-focus-ring ui-transition flex w-full items-center gap-2 rounded-md px-2 py-2 text-left body-5 ${
                        isActive
                          ? "bg-[#272727] text-[#F5F5F5]"
                          : "text-[#A3A3A3] hover:bg-[#1F1F1F] hover:text-[#F5F5F5]"
                      }`}
                      onClick={() => void selectModalSet(set.id)}
                      type="button"
                    >
                      <span className="shrink-0 font-mono caption-4 text-[#737373]">
                        {set.code}
                      </span>
                      <span className="truncate">{set.name}</span>
                    </button>
                  );
                })}
              </div>
            ))}
          </aside>

          <div
            className="planner-scrollbar min-h-0 overflow-y-auto bg-[#131209] p-4"
            ref={scrollContainerRef}
          >
            {!selectedSetId ? (
              <div className="flex h-full min-h-[280px] flex-col items-center justify-center rounded-lg border border-[#313131] bg-[#181818] px-6 py-12 text-center">
                <p className="title-4 text-[#F5F5F5]">Choose a set or search for a card</p>
                <p className="mt-1 caption-2 text-[#A3A3A3]">
                  Pick a set on the left or search by card name above.
                </p>
              </div>
            ) : cardLoading ? (
              <div
                aria-label="Loading cards"
                className="grid grid-cols-2 gap-3 lg:grid-cols-4"
              >
                {Array.from({ length: 8 }).map((_, index) => (
                  <div
                    key={index}
                    className="rounded-lg border border-[#313131] bg-[#181818] p-2"
                  >
                    <div className="aspect-[206/288] w-full animate-pulse rounded bg-[#272727]" />
                    <div className="mt-3 space-y-2 px-1">
                      <div className="h-4 w-3/4 animate-pulse rounded bg-[#272727]" />
                      <div className="h-3 w-1/2 animate-pulse rounded bg-[#272727]" />
                      <div className="h-3 w-1/3 animate-pulse rounded bg-[#272727]" />
                    </div>
                  </div>
                ))}
              </div>
            ) : filteredCards.length === 0 ? (
              <div className="flex h-full min-h-[280px] flex-col items-center justify-center rounded-lg border border-[#313131] bg-[#181818] px-6 py-12 text-center">
                <p className="title-4 text-[#F5F5F5]">No cards found</p>
                <p className="mt-1 caption-2 text-[#A3A3A3]">
                  Try another search term or pick a different set.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                {visibleCards.map((card) => {
                  const isSelected = selectedCardIdSet.has(card.id);
                  const isPlaced = placedCardIds.has(card.id);
                  const atSelectionLimit =
                    catalogMode === "bulk" &&
                    !isSelected &&
                    selectedCardIds.length >= remainingPageCapacity;

                  return (
                    <button
                      key={card.id}
                      {...(catalogMode === "single-slot" ? analyticsAttributes("place-card") : {})}
                      aria-pressed={catalogMode === "bulk" ? isSelected : undefined}
                      className={`ui-focus-ring ui-transition relative rounded-lg border p-2 text-left ${
                        isSelected
                          ? "border-[#F5F5F5] bg-[#272727]"
                          : "border-[#313131] bg-[#181818] hover:border-[#525252] hover:bg-[#1F1F1F]"
                      } ${
                        isPlaced || atSelectionLimit
                          ? "cursor-not-allowed opacity-45 hover:border-[#313131] hover:bg-[#181818]"
                          : ""
                      }`}
                      disabled={isPlaced}
                      onClick={() => {
                        if (catalogMode === "single-slot" && singleSlotId) {
                          placeCardInSlot(singleSlotId, card.id);
                          closeSetModal();
                          return;
                        }
                        toggleCard(card.id);
                      }}
                      type="button"
                    >
                      {isSelected ? (
                        <span
                          aria-label="Selected"
                          className="absolute top-3 right-3 z-10 flex h-6 w-6 items-center justify-center rounded-md bg-[#FFFFFF] text-[#000000] shadow"
                        >
                          <Check size={14} weight="bold" />
                        </span>
                      ) : null}

                      {isPlaced ? (
                        <span className="absolute top-3 right-3 z-10 rounded-md border border-[#313131] bg-[#181818]/90 px-2 py-0.5 caption-4 text-[#A3A3A3]">
                          On page
                        </span>
                      ) : null}

                      <img
                        alt={card.name}
                        className="aspect-[206/288] w-full rounded bg-[#1F1F1F] object-contain"
                        loading="lazy"
                        src={card.imageUrl}
                      />
                      <div className="mt-2 px-1">
                        <p className="truncate body-4 text-[#F5F5F5]">{card.name}</p>
                        <p className="mt-1 caption-5 text-[#A3A3A3]">
                          {card.cardSetId} · {card.rarity}
                        </p>
                        <p className="mt-1 body-5 tabular-nums text-emerald-400">
                          {formatPrice(card.marketPrice)}
                        </p>
                      </div>
                    </button>
                  );
                })}
                {hasMoreCards ? (
                  <div
                    className="col-span-full py-4 text-center caption-5 text-[#737373]"
                    ref={sentinelRef}
                  >
                    Loading more cards...
                  </div>
                ) : null}
              </div>
            )}
          </div>
        </div>

        {catalogMode === "bulk" ? (
          <div className="sticky bottom-0 flex items-center justify-between gap-4 border-t border-[#313131] bg-[#181818] px-6 py-3">
            <div className="flex min-w-0 items-center gap-3">
              <span className="body-5 tabular-nums text-[#F5F5F5]">
                {selectedCardIds.length} of {remainingPageCapacity} selected
              </span>
              {selectedSet || searchQueryLabel ? (
                <>
                  <span aria-hidden="true" className="h-4 w-px bg-[#313131]" />
                  <p className="truncate caption-2 text-[#A3A3A3]" data-ph-no-autocapture="">
                    {selectedSet ? `${selectedSet.code} · ${selectedSet.name}` : searchQueryLabel}
                  </p>
                </>
              ) : null}
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <button
                className="ui-focus-ring ui-transition flex h-8 items-center justify-center rounded-md border border-[#313131] bg-[#1F1F1F] px-3 button-sm text-[#F5F5F5] hover:bg-[#272727] active:scale-[0.98]"
                onClick={closeSetModal}
                type="button"
              >
                Cancel
              </button>
              <button
                {...analyticsAttributes("add-cards-to-page")}
                className="ui-focus-ring ui-transition flex h-8 items-center justify-center rounded-md bg-[#FFFFFF] px-3 button-sm text-[#000000] hover:bg-[#E5E5E5] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-45"
                disabled={!selectedCardIds.length}
                onClick={handleConfirm}
                type="button"
              >
                {selectedCardIds.length
                  ? `Add ${selectedCardIds.length} card${selectedCardIds.length === 1 ? "" : "s"}`
                  : "Add cards"}
              </button>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}
