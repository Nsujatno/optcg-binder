"use client";

import { useMemo, useState } from "react";
import { ClearPageModal } from "@/components/planner/clear-page-modal";
import { CropModal } from "@/components/planner/crop-modal";
import { DownloadModal } from "@/components/planner/download-modal";
import { InspectorSidebar } from "@/components/planner/inspector-sidebar";
import { PagesPanel } from "@/components/planner/pages-panel";
import { PlannerCanvas } from "@/components/planner/planner-canvas";
import { PlannerToolbar, type CanvasZoomMode } from "@/components/planner/planner-toolbar";
import { SetCardsModal } from "@/components/planner/set-cards-modal";
import { SmallScreenNotice } from "@/components/planner/small-screen-notice";
import { ToastStack } from "@/components/planner/toast-stack";
import { usePlannerState } from "@/hooks/use-planner-state";
import { useToast } from "@/hooks/use-toast";
import { downloadBinderImages, type DownloadScope } from "@/lib/binder-export";
import { matchesCardPlacementId } from "@/lib/planner";

export function PlannerApp() {
  const { toasts, showToast, dismissToast } = useToast();
  const planner = usePlannerState(showToast);
  const [downloadModalOpen, setDownloadModalOpen] = useState(false);
  const [clearPageModalOpen, setClearPageModalOpen] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [zoomMode, setZoomMode] = useState<CanvasZoomMode>("fit");

  const totalPages = planner.activeLayout?.pages.length ?? 0;
  const hasOpenModal = Boolean(
    planner.modalOpen || planner.cropDraft || downloadModalOpen || clearPageModalOpen,
  );

  const activePageTotal = useMemo(
    () =>
      Object.values(planner.activePage?.placements ?? {}).reduce((total, placedCardId) => {
        const placedCard = planner.resolvedCardPool.find((card) =>
          matchesCardPlacementId(card, placedCardId),
        );
        return total + (placedCard?.marketPrice ?? 0);
      }, 0),
    [planner.activePage?.placements, planner.resolvedCardPool],
  );

  async function handleDownload(scope: DownloadScope) {
    setDownloading(true);

    try {
      await downloadBinderImages({
        layouts: planner.layouts,
        activeLayoutId: planner.activeLayoutId,
        activePageIndex: planner.activePageIndex,
        cards: planner.resolvedCardPool,
        scope,
      });
      setDownloadModalOpen(false);
    } catch (error) {
      showToast(
        error instanceof Error ? error.message : "The binder image could not be downloaded.",
      );
    } finally {
      setDownloading(false);
    }
  }

  return (
    <div className="flex h-screen w-full overflow-hidden bg-[#181818] text-[#F5F5F5]">
      <PagesPanel
        activeLayout={planner.activeLayout}
        activeLayoutAssets={planner.activeLayoutAssets}
        activeLayoutId={planner.activeLayoutId}
        activePageIndex={planner.activePageIndex}
        activeTemplate={planner.activeTemplate}
        addPage={planner.addPage}
        createNewLayout={planner.createNewLayout}
        deleteLayout={planner.deleteLayout}
        deletePage={planner.deletePage}
        duplicateLayout={planner.duplicateLayout}
        duplicatePage={planner.duplicatePage}
        layouts={planner.layouts}
        renameDraft={planner.renameDraft}
        renameLayout={planner.renameLayout}
        resolvedCardPool={planner.resolvedCardPool}
        setActiveLayoutId={planner.setActiveLayoutId}
        setActivePageIndex={planner.setActivePageIndex}
        setRenameDraft={planner.setRenameDraft}
        setSelectedRegionId={planner.setSelectedRegionId}
        setSelectedSlotId={planner.setSelectedSlotId}
      />

      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        <PlannerToolbar
          activePageIndex={planner.activePageIndex}
          activePageTotal={activePageTotal}
          activeTemplate={planner.activeTemplate}
          activeTemplateId={planner.activeLayout?.templateId ?? "3x3"}
          exportLayouts={planner.exportLayouts}
          goToNextPage={() =>
            planner.setActivePageIndex((index) => Math.min(Math.max(0, totalPages - 1), index + 1))
          }
          goToPreviousPage={() =>
            planner.setActivePageIndex((index) => Math.max(0, index - 1))
          }
          openAddCards={planner.openBulkCatalogModal}
          openClearPage={() => setClearPageModalOpen(true)}
          openDownload={() => setDownloadModalOpen(true)}
          setTemplate={planner.setTemplate}
          setZoomMode={setZoomMode}
          templateValidationById={planner.templateValidationById}
          totalPages={totalPages}
          triggerImport={() => planner.importInputRef.current?.click()}
          zoomMode={zoomMode}
        />

        <PlannerCanvas
          activeLayout={planner.activeLayout}
          activeTemplate={planner.activeTemplate}
          activePage={planner.activePage}
          activeLayoutAssets={planner.activeLayoutAssets}
          selectedRegionId={planner.selectedRegionId}
          setSelectedRegionId={planner.setSelectedRegionId}
          setSelectedSlotId={planner.setSelectedSlotId}
          uploadInputRef={planner.uploadInputRef}
          handleUploadImage={planner.handleUploadImage}
          deleteRegionById={planner.deleteRegionById}
          openSingleSlotCatalogModal={planner.openSingleSlotCatalogModal}
          recommendationPageEligible={planner.recommendationPageEligible}
          openRecommendations={planner.openRecommendations}
          clearSlotById={planner.clearSlotById}
          resolvedCardPool={planner.resolvedCardPool}
          occupiedByArt={planner.occupiedByArt}
          selectedSlotId={planner.selectedSlotId}
          handleCardDrop={planner.handleCardDrop}
          handleArtRegionDrop={planner.handleArtRegionDrop}
          zoomMode={zoomMode}
        />
      </div>

      <InspectorSidebar
        activeLayout={planner.activeLayout}
        activeLayoutAssets={planner.activeLayoutAssets}
        applyRecommendation={planner.applyRecommendation}
        clearSelectedSlot={planner.clearSelectedSlot}
        closeRecommendations={planner.closeRecommendations}
        currentSlotPosition={planner.currentSlotPosition}
        deleteSelectedRegion={planner.deleteSelectedRegion}
        editSelectedRegion={planner.editSelectedRegion}
        hasOpenModal={hasOpenModal}
        onTriggerUploadArt={() => planner.uploadInputRef.current?.click()}
        openRecommendations={planner.openRecommendations}
        openSingleSlotCatalogModal={planner.openSingleSlotCatalogModal}
        recommendationEmptyState={planner.recommendationEmptyState}
        recommendationFeatureEligible={planner.recommendationFeatureEligible}
        recommendationLoading={planner.recommendationLoading}
        recommendationPanelOpen={planner.recommendationPanelOpen}
        recommendations={planner.recommendations}
        selectedCard={planner.selectedCard}
        selectedRegion={planner.selectedRegion}
        selectedSlotId={planner.selectedSlotId}
        setSelectedRegionId={planner.setSelectedRegionId}
        setSelectedSlotId={planner.setSelectedSlotId}
        updateTheme={planner.updateTheme}
      />

      <CropModal
        cropDraft={planner.cropDraft}
        setCropDraft={planner.setCropDraft}
        activeTemplate={planner.activeTemplate}
        activePage={planner.activePage}
        currentSlotPosition={planner.currentSlotPosition}
        confirmCropPlacement={planner.confirmCropPlacement}
      />

      <SetCardsModal
        sets={planner.sets}
        selectedSetId={planner.selectedSetId}
        modalOpen={planner.modalOpen}
        closeSetModal={planner.closeSetModal}
        selectedSet={planner.selectedSet}
        cardLoading={planner.cardLoading}
        filteredCards={planner.filteredCards}
        modalSearch={planner.modalSearch}
        setModalSearch={planner.setModalSearch}
        remainingPageCapacity={planner.remainingPageCapacity}
        activePagePlacedCardIds={planner.activePagePlacedCardIds}
        placeCardsInNextEmptySlots={planner.placeCardsInNextEmptySlots}
        catalogMode={planner.catalogMode}
        singleSlotId={planner.singleSlotId}
        selectModalSet={planner.selectModalSet}
        submitModalSearch={planner.submitModalSearch}
        placeCardInSlot={planner.placeCardInSlot}
      />

      <ClearPageModal
        onCancel={() => setClearPageModalOpen(false)}
        onConfirm={() => {
          planner.clearActivePage();
          setClearPageModalOpen(false);
        }}
        open={clearPageModalOpen}
      />

      <DownloadModal
        downloading={downloading}
        onClose={() => {
          if (downloading) {
            return;
          }
          setDownloadModalOpen(false);
        }}
        onDownload={handleDownload}
        open={downloadModalOpen}
      />
      <ToastStack toasts={toasts} dismissToast={dismissToast} />
      <SmallScreenNotice />
      <input
        ref={planner.importInputRef}
        className="hidden"
        accept="application/json"
        onChange={planner.importLayouts}
        type="file"
      />
    </div>
  );
}
