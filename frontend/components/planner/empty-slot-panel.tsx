"use client";

import { Info, Sparkle, X } from "@phosphor-icons/react";
import type { PlannerState } from "@/hooks/use-planner-state";
import { analyticsAttributes } from "@/lib/analytics";
import { formatPrice } from "@/lib/planner";

type EmptySlotPanelProps = Pick<
  PlannerState,
  | "selectedSlotId"
  | "recommendationFeatureEligible"
  | "recommendationPanelOpen"
  | "recommendationLoading"
  | "recommendationEmptyState"
  | "recommendations"
  | "openRecommendations"
  | "closeRecommendations"
  | "applyRecommendation"
>;

export function EmptySlotPanel({
  selectedSlotId,
  recommendationFeatureEligible,
  recommendationPanelOpen,
  recommendationLoading,
  recommendationEmptyState,
  recommendations,
  openRecommendations,
  closeRecommendations,
  applyRecommendation,
}: EmptySlotPanelProps) {
  if (!selectedSlotId) {
    return null;
  }

  return (
    <section className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <h4 className="title-4 text-[#F5F5F5]">Visual matches</h4>
          <div className="group relative">
            <span
              aria-label="Visual matching info"
              className="inline-flex h-5 w-5 cursor-help items-center justify-center rounded text-[#A3A3A3] hover:text-[#F5F5F5]"
              role="img"
            >
              <Info size={14} />
            </span>
            <div className="pointer-events-none absolute right-0 top-[calc(100%+4px)] z-20 w-56 rounded-md border border-[#313131] bg-[#000000] px-3 py-2 caption-5 text-[#F5F5F5] opacity-0 shadow-lg transition-opacity duration-200 group-hover:opacity-100">
              Suggests cards that pair visually with the artwork already on this page.
            </div>
          </div>
        </div>

        {recommendationPanelOpen ? (
          <button
            aria-label="Close visual matches"
            className="ui-focus-ring ui-transition flex h-6 w-6 items-center justify-center rounded text-[#A3A3A3] hover:bg-[#272727] hover:text-[#F5F5F5]"
            onClick={closeRecommendations}
            type="button"
          >
            <X size={14} weight="bold" />
          </button>
        ) : null}
      </div>

      {recommendationFeatureEligible ? (
        <div className="space-y-3">
          {!recommendationPanelOpen ? (
            <button
              className="ui-focus-ring ui-transition flex h-8 w-full items-center justify-center gap-2 rounded-md border border-[#313131] bg-[#1F1F1F] px-3 button-sm text-[#F5F5F5] hover:bg-[#272727] active:scale-[0.98]"
              {...analyticsAttributes("request-visual-matches")}
              onClick={() => void openRecommendations()}
              type="button"
            >
              <Sparkle size={15} />
              <span>What matches here?</span>
            </button>
          ) : null}

          {recommendationLoading ? (
            <div aria-label="Loading visual matches" className="space-y-2">
              {Array.from({ length: 3 }).map((_, index) => (
                <div
                  key={index}
                  className="flex gap-3 rounded-lg border border-[#313131] bg-[#1F1F1F] p-3"
                >
                  <div className="h-20 w-14 shrink-0 animate-pulse rounded bg-[#272727]" />
                  <div className="flex-1 space-y-2 py-1">
                    <div className="h-4 w-3/4 animate-pulse rounded bg-[#272727]" />
                    <div className="h-3 w-1/2 animate-pulse rounded bg-[#272727]" />
                    <div className="h-3 w-1/3 animate-pulse rounded bg-[#272727]" />
                  </div>
                </div>
              ))}
            </div>
          ) : null}

          {recommendationEmptyState ? (
            <p className="rounded-lg border border-[#313131] bg-[#1F1F1F] p-3 body-6 text-[#A3A3A3]">
              No matches stood out for this slot.
            </p>
          ) : null}

          {recommendationPanelOpen && !recommendationLoading && recommendations.length ? (
            <div className="space-y-2">
              {recommendations.map((recommendation) => (
                <button
                  key={recommendation.id}
                  {...analyticsAttributes("apply-visual-match")}
                  className="ui-focus-ring ui-transition flex w-full gap-3 rounded-lg border border-[#313131] bg-[#1F1F1F] p-3 text-left hover:border-[#F5F5F5]/60 hover:bg-[#272727] active:scale-[0.99]"
                  onClick={() => applyRecommendation(recommendation.id)}
                  type="button"
                >
                  <img
                    alt={recommendation.name}
                    className="h-20 w-14 shrink-0 rounded object-cover"
                    src={recommendation.imageUrl}
                  />
                  <div className="min-w-0 flex-1">
                    <p className="truncate body-4 text-[#F5F5F5]">{recommendation.name}</p>
                    <p className="mt-1 caption-5 text-[#A3A3A3]">
                      {recommendation.cardSetId} · {recommendation.rarity}
                    </p>
                    <p className="mt-1 body-5 tabular-nums text-emerald-400">
                      {formatPrice(recommendation.marketPrice)}
                    </p>
                    <p className="mt-1 caption-5 text-[#A3A3A3]">{recommendation.reason}</p>
                  </div>
                </button>
              ))}
            </div>
          ) : null}
        </div>
      ) : (
        <p className="rounded-lg border border-[#313131] bg-[#1F1F1F] p-3 caption-2 text-[#A3A3A3]">
          Add at least one card to a 2 × 2 or larger page to get visual matches.
        </p>
      )}
    </section>
  );
}
