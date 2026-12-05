"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { AccountControl } from "@/components/auth/account-control";
import { OnboardingSurvey } from "@/components/auth/onboarding-survey";
import { BinderCloudStatus } from "@/components/planner/binder-cloud-status";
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
import { useBrowserBinderImport } from "@/hooks/use-browser-binder-import";
import { useToast } from "@/hooks/use-toast";
import { downloadBinderImages, type DownloadScope } from "@/lib/binder-export";
import { analyticsBrowserContext, captureAnalytics } from "@/lib/analytics";
import { matchesCardPlacementId } from "@/lib/planner";
import { createBinderCloud, getPendingBinderWorkspace, type BinderWorkspace } from "@/lib/binder-cloud";
import { getSupabaseBrowserClient } from "@/lib/supabase/browser";
import { supabasePublishableKey, supabaseUrl } from "@/lib/supabase/config";

const authConfigured = Boolean(supabaseUrl && supabasePublishableKey);

export function PlannerApp() {
  const [session, setSession] = useState<{ owner: string | null | undefined; previousOwner?: string }>({
    owner: authConfigured ? undefined : null,
  });
  useEffect(() => {
    const supabase = getSupabaseBrowserClient();
    if (!supabase) return;
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      const owner = session?.user.id ?? null;
      if (owner && (event === "SIGNED_IN" || event === "TOKEN_REFRESHED")) {
        const sync = getPendingBinderWorkspace(owner)?.draft?.sync;
        if (sync?.getSnapshot().needsSignIn) {
          sync.update({ error: undefined, needsSignIn: false });
        }
      }
      setSession((previous) => owner === previous.owner
        ? previous
        : { owner, previousOwner: previous.owner ?? previous.previousOwner });
    });
    return () => subscription.unsubscribe();
  }, []);

  if (session.owner === undefined) return <BinderWorkspaceMessage />;
  if (session.owner) return <AccountPlanner key={session.owner} owner={session.owner} />;

  const resumeDraft = Boolean(session.previousOwner && getPendingBinderWorkspace(session.previousOwner));
  return <><PlannerEditor resumeAccountDraft={resumeDraft} /><SmallScreenNotice /></>;
}

function BinderWorkspaceMessage({ error, retry }: { error?: string; retry?: () => void }) {
  return (
    <div className="flex min-h-dvh items-center justify-center bg-[#181818] text-[#F5F5F5]">
      <div className="flex flex-col items-center gap-3 p-4">
        <p className="body-6" role="status">{error ?? "Loading your binders…"}</p>
        {error && <>
          <button className="ui-focus-ring rounded-md bg-[#F5F5F5] px-3 py-2 button-sm text-[#181818]" onClick={retry} type="button">Try again</button>
          <AccountControl />
        </>}
      </div>
    </div>
  );
}

function AccountPlanner({ owner }: { owner: string }) {
  const [surveyPending, setSurveyPending] = useState<boolean>();
  const [workspace, setWorkspace] = useState<BinderWorkspace>();
  const [attempt, setAttempt] = useState(0);
  const [error, setError] = useState<string>();

  useEffect(() => {
    const supabase = getSupabaseBrowserClient();
    if (!supabase) return;
    let opened = getPendingBinderWorkspace(owner);
    const cloud = opened?.cloud ?? createBinderCloud(owner, supabase);
    let current = true;
    const loading = opened ? Promise.resolve(opened) : cloud.load().then((data) => ({ ...data, cloud }));
    void loading.then((data) => {
      if (!current) return;
      opened = data;
      setWorkspace(data);
    }).catch((failure) => {
      if (current) setError(failure instanceof Error ? failure.message : "Your binders could not be loaded.");
    });
    return () => {
      current = false;
      if (!opened?.draft) cloud.close();
    };
  }, [attempt, owner]);

  useEffect(() => {
    const supabase = getSupabaseBrowserClient();
    if (!supabase) return;
    let current = true;

    const checkSurvey = async () => {
      try {
        const { data, error } = await supabase.from("account_onboarding")
          .select("completed_at").eq("user_id", owner).maybeSingle();
        if (current) setSurveyPending(!error && data?.completed_at === null);
      } catch {
        if (current) setSurveyPending(false);
      }
    };

    void checkSurvey();
    if (analyticsBrowserContext()) {
      void Promise.resolve(supabase.rpc("claim_signup_analytics")).then(({ data, error }) => {
        if (!error && (data === "email" || data === "google" || data === "unknown")) {
          captureAnalytics("account_creation_completed", { auth_method: data });
        }
      }).catch(() => {});
    }
    return () => { current = false; };
  }, [owner]);

  if (surveyPending === undefined) return <BinderWorkspaceMessage />;
  if (surveyPending) return <OnboardingSurvey owner={owner} onDone={() => setSurveyPending(false)} />;
  if (workspace) return <><PlannerEditor owner={owner} workspace={workspace} /><SmallScreenNotice /></>;
  return <BinderWorkspaceMessage error={error} retry={() => { setError(undefined); setAttempt(attempt + 1); }} />;
}

function PlannerEditor({ owner, workspace, resumeAccountDraft }: {
  owner?: string;
  workspace?: BinderWorkspace;
  resumeAccountDraft?: boolean;
}) {
  const { toasts, showToast, dismissToast } = useToast();
  const planner = usePlannerState(showToast, workspace);
  const browserImport = useBrowserBinderImport(owner, workspace, planner.addImportedBinders);
  const guestOpened = useRef(false);
  useEffect(() => {
    if (workspace || guestOpened.current) return;
    guestOpened.current = true;
    captureAnalytics("guest_editor_opened", {});
  }, [workspace]);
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
    <div className="hidden h-screen w-full overflow-hidden bg-[#181818] text-[#F5F5F5] lg:flex">
      <PagesPanel
        signInInNewTab={resumeAccountDraft}
        canSignOut={() => !(planner.cloudSave.dirty || browserImport.pending) || window.confirm(
          "Some changes are still waiting to save. Sign out now?",
        )}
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

        {workspace ? <BinderCloudStatus sync={planner.cloudSave} browserImport={browserImport} /> : (
          <section aria-label="Guest mode" className="mx-4 my-2 flex shrink-0 flex-wrap items-center justify-between gap-3 rounded-lg border border-[#313131] bg-[#1F1F1F] px-4 py-2">
            <div>
              <p className="title-4">Guest mode</p>
              <p className="caption-5 text-[#A3A3A3]">
                {resumeAccountDraft ? "Guest changes stay on this browser. Keep this tab open to resume your pending account edits." : "Your binder is saved on this browser only."}
              </p>
            </div>
            {authConfigured && (
              <Link
                className="ui-focus-ring ui-transition rounded-md bg-[#F5F5F5] px-3 py-2 button-xsm text-[#181818] hover:bg-white active:scale-[0.98]"
                href={resumeAccountDraft ? "/login" : "/signup"}
                onClick={resumeAccountDraft ? undefined : () => captureAnalytics("signup_cta_clicked", { entry_point: "guest_banner" })}
                rel={resumeAccountDraft ? "noopener" : undefined}
                target={resumeAccountDraft ? "_blank" : undefined}
              >
                {resumeAccountDraft ? "Sign in again" : "Create an account to save across devices"}
              </Link>
            )}
          </section>
        )}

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
      <input
        ref={planner.importInputRef}
        className="hidden"
        accept="application/json"
        data-ph-no-autocapture=""
        onChange={planner.importLayouts}
        type="file"
      />
    </div>
  );
}
