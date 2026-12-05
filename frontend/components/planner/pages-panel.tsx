"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  BookOpen,
  CaretUpDown,
  Check,
  Copy,
  DotsThree,
  PencilSimple,
  Plus,
  Trash,
  X,
} from "@phosphor-icons/react";
import { AccountControl } from "@/components/auth/account-control";
import { ArtImage } from "@/components/planner/art-image";
import { AboutModal } from "@/components/planner/about-modal";
import { DeletePageModal } from "@/components/planner/delete-page-modal";
import type { PlannerState } from "@/hooks/use-planner-state";
import { analyticsAttributes } from "@/lib/analytics";
import {
  CARD_SLOT_HEIGHT,
  CARD_SLOT_WIDTH,
  getRegionBoxSize,
  getSlotsCovered,
  PAGE_GRID_GAP,
  PAGE_PADDING,
  slotKey,
} from "@/lib/planner";
import {
  DEFAULT_THEME,
  type BinderPage,
  type BinderTemplate,
  type CardRecord,
  type UploadedAsset,
} from "@/lib/types";

type PagesPanelProps = Pick<
  PlannerState,
  | "layouts"
  | "activeLayoutId"
  | "setActiveLayoutId"
  | "activeLayout"
  | "activeTemplate"
  | "activePageIndex"
  | "setActivePageIndex"
  | "activeLayoutAssets"
  | "resolvedCardPool"
  | "renameDraft"
  | "setRenameDraft"
  | "renameLayout"
  | "deleteLayout"
  | "createNewLayout"
  | "duplicateLayout"
  | "addPage"
  | "duplicatePage"
  | "deletePage"
  | "setSelectedRegionId"
  | "setSelectedSlotId"
> & { canSignOut?: () => boolean; signInInNewTab?: boolean };

type PageMenuAnchor = {
  index: number;
  top: number;
  left: number;
};

type PageThumbnailProps = {
  page: BinderPage;
  template: BinderTemplate;
  pageBackground: string;
  assets: UploadedAsset[];
  cardLookup: Map<string, CardRecord>;
};

function PageThumbnail({
  page,
  template,
  pageBackground,
  assets,
  cardLookup,
}: PageThumbnailProps) {
  const pageWidth =
    template.cols * CARD_SLOT_WIDTH +
    (template.cols - 1) * PAGE_GRID_GAP +
    PAGE_PADDING * 2;
  const pageHeight =
    template.rows * CARD_SLOT_HEIGHT +
    (template.rows - 1) * PAGE_GRID_GAP +
    PAGE_PADDING * 2;

  const coveredSlots = useMemo(() => {
    const covered = new Set<string>();
    for (const region of page.artRegions) {
      for (const slot of getSlotsCovered(region)) {
        covered.add(slot);
      }
    }
    return covered;
  }, [page.artRegions]);

  const assetById = useMemo(
    () => new Map(assets.map((asset) => [asset.id, asset])),
    [assets],
  );

  return (
    <div
      className="relative mx-auto grid w-[144px] overflow-hidden rounded border border-black/30 p-1"
      style={{
        aspectRatio: `${pageWidth} / ${pageHeight}`,
        backgroundColor: pageBackground,
        gridTemplateColumns: `repeat(${template.cols}, minmax(0, 1fr))`,
        gridTemplateRows: `repeat(${template.rows}, minmax(0, 1fr))`,
        gap: "2px",
      }}
    >
      {page.artRegions.map((region) => {
        const asset = assetById.get(region.assetId);
        if (!asset) {
          return null;
        }
        const box = getRegionBoxSize(region.rowSpan, region.colSpan);

        return (
          <div
            key={region.id}
            className="relative overflow-hidden rounded-[2px]"
            style={{
              gridColumn: `${region.originCol + 1} / span ${region.colSpan}`,
              gridRow: `${region.originRow + 1} / span ${region.rowSpan}`,
              zIndex: 10,
            }}
          >
            <ArtImage asset={asset} boxH={box.height} boxW={box.width} transform={region} />
          </div>
        );
      })}

      {Array.from({ length: template.rows }).map((_, row) =>
        Array.from({ length: template.cols }).map((__, col) => {
          const key = slotKey(row, col);
          const placedCardId = page.placements[key];
          const placedCard = placedCardId ? cardLookup.get(placedCardId) : undefined;
          const isCoveredByArt = coveredSlots.has(key);

          return (
            <div
              key={key}
              className="relative overflow-hidden rounded-[2px]"
              style={{
                gridColumn: `${col + 1}`,
                gridRow: `${row + 1}`,
                zIndex: placedCard ? 20 : 1,
                backgroundColor: placedCard || isCoveredByArt ? "transparent" : "rgba(255,255,255,0.08)",
                border: placedCard || isCoveredByArt ? "none" : "1px solid rgba(255,255,255,0.1)",
              }}
            >
              {placedCard ? (
                <img
                  alt=""
                  className="h-full w-full object-cover"
                  loading="lazy"
                  src={placedCard.imageUrl}
                />
              ) : null}
            </div>
          );
        }),
      )}
    </div>
  );
}

export function PagesPanel({
  canSignOut,
  signInInNewTab,
  layouts,
  activeLayoutId,
  setActiveLayoutId,
  activeLayout,
  activeTemplate,
  activePageIndex,
  setActivePageIndex,
  activeLayoutAssets,
  resolvedCardPool,
  renameDraft,
  setRenameDraft,
  renameLayout,
  deleteLayout,
  createNewLayout,
  duplicateLayout,
  addPage,
  duplicatePage,
  deletePage,
  setSelectedRegionId,
  setSelectedSlotId,
}: PagesPanelProps) {
  const [binderMenuOpen, setBinderMenuOpen] = useState(false);
  const [pageMenuAnchor, setPageMenuAnchor] = useState<PageMenuAnchor | null>(null);
  const [renameModalOpen, setRenameModalOpen] = useState(false);
  const [deleteBinderModalOpen, setDeleteBinderModalOpen] = useState(false);
  const [deletePageTarget, setDeletePageTarget] = useState<{
    layoutId: string;
    pageId: string;
  } | null>(null);
  const [aboutModalOpen, setAboutModalOpen] = useState(false);

  const binderMenuRef = useRef<HTMLDivElement | null>(null);
  const pageMenuRef = useRef<HTMLDivElement | null>(null);

  const pages = activeLayout?.pages ?? [];
  const pageBackground = activeLayout?.theme.pageBackground ?? DEFAULT_THEME.pageBackground;
  const canDeleteBinder = layouts.length > 1;
  const canDeletePage = pages.length > 1;
  const deletePageIndex =
    canDeletePage && deletePageTarget && activeLayout?.id === deletePageTarget.layoutId
      ? pages.findIndex((page) => page.id === deletePageTarget.pageId)
      : -1;
  if (deletePageTarget && deletePageIndex === -1) {
    setDeletePageTarget(null);
  }

  const cardLookup = useMemo(() => {
    const map = new Map<string, CardRecord>();
    for (const card of resolvedCardPool) {
      map.set(card.id, card);
      if (card.cardSetId && !map.has(card.cardSetId)) {
        map.set(card.cardSetId, card);
      }
    }
    return map;
  }, [resolvedCardPool]);

  useEffect(() => {
    function handleMouseDown(event: MouseEvent) {
      const target = event.target as Node;
      if (
        binderMenuOpen &&
        binderMenuRef.current &&
        !binderMenuRef.current.contains(target)
      ) {
        setBinderMenuOpen(false);
      }
      if (
        pageMenuAnchor &&
        pageMenuRef.current &&
        !pageMenuRef.current.contains(target)
      ) {
        setPageMenuAnchor(null);
      }
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setBinderMenuOpen(false);
        setPageMenuAnchor(null);
        setRenameModalOpen(false);
        setDeleteBinderModalOpen(false);
      }
    }

    document.addEventListener("mousedown", handleMouseDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleMouseDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [binderMenuOpen, pageMenuAnchor]);

  function openRenameModal() {
    setBinderMenuOpen(false);
    setRenameDraft(activeLayout?.name ?? "");
    setRenameModalOpen(true);
  }

  function confirmRename() {
    if (!renameDraft.trim()) {
      return;
    }

    renameLayout();
    setRenameModalOpen(false);
  }

  function confirmDeleteBinder() {
    deleteLayout();
    setDeleteBinderModalOpen(false);
  }

  function openPageMenu(event: React.MouseEvent<HTMLButtonElement>, index: number) {
    event.stopPropagation();
    if (pageMenuAnchor?.index === index) {
      setPageMenuAnchor(null);
      return;
    }

    const rect = event.currentTarget.getBoundingClientRect();
    const menuHeight = 84;
    const menuWidth = 160;
    const fitsBelow = rect.bottom + 4 + menuHeight <= window.innerHeight;
    const top = fitsBelow ? rect.bottom + 4 : Math.max(8, rect.top - menuHeight - 4);
    const left = Math.min(rect.left, window.innerWidth - menuWidth - 8);

    setBinderMenuOpen(false);
    setPageMenuAnchor({ index, top, left });
  }

  const pageMenuPortal =
    pageMenuAnchor !== null && typeof document !== "undefined"
      ? createPortal(
          <div
            ref={pageMenuRef}
            className="fixed z-[80] w-40 rounded-lg border border-[#313131] bg-[#1F1F1F] p-1 shadow-2xl"
            role="menu"
            style={{ top: `${pageMenuAnchor.top}px`, left: `${pageMenuAnchor.left}px` }}
          >
            <button
              {...analyticsAttributes("duplicate-page")}
              className="ui-focus-ring ui-transition flex w-full items-center gap-2 rounded px-2 py-2 text-left body-5 text-[#F5F5F5] hover:bg-[#272727]"
              onClick={() => {
                const targetIndex = pageMenuAnchor.index;
                setPageMenuAnchor(null);
                duplicatePage(targetIndex);
              }}
              role="menuitem"
              type="button"
            >
              <Copy size={15} />
              <span>Duplicate page</span>
            </button>

            <button
              className={`ui-focus-ring ui-transition flex w-full items-center gap-2 rounded px-2 py-2 text-left body-5 ${
                canDeletePage
                  ? "text-rose-400 hover:bg-rose-500/10"
                  : "cursor-not-allowed text-[#737373] opacity-50"
              }`}
              disabled={!canDeletePage}
              onClick={() => {
                const page = pages[pageMenuAnchor.index];
                setPageMenuAnchor(null);
                if (activeLayout && page) {
                  setDeletePageTarget({ layoutId: activeLayout.id, pageId: page.id });
                }
              }}
              role="menuitem"
              title={canDeletePage ? undefined : "A binder must keep at least one page."}
              type="button"
            >
              <Trash size={15} />
              <span>Delete page</span>
            </button>
          </div>,
          document.body,
        )
      : null;

  return (
    <>
      <aside className="relative z-30 flex w-[216px] shrink-0 flex-col border-r border-[#313131] bg-[#181818] xl:w-[240px]">
        <div className="flex h-12 shrink-0 items-center justify-between gap-2 border-b border-[#313131] px-4">
          <span className="body-4 text-[#F5F5F5]">OPTCG Binder</span>
          <AccountControl canSignOut={canSignOut} signInInNewTab={signInInNewTab} />
        </div>

        <div className="shrink-0 border-b border-[#313131] p-3">
          <div ref={binderMenuRef} className="relative">
            <button
              aria-expanded={binderMenuOpen}
              aria-haspopup="menu"
              aria-label="Switch binder"
              className="ui-focus-ring ui-transition flex h-8 w-full items-center justify-between gap-2 rounded-md border border-[#313131] bg-[#1F1F1F] px-3 text-left text-[#F5F5F5] hover:bg-[#272727] active:scale-[0.98]"
              onClick={() => {
                setPageMenuAnchor(null);
                setBinderMenuOpen((current) => !current);
              }}
              type="button"
            >
              <span className="flex min-w-0 items-center gap-2">
                <BookOpen className="shrink-0 text-[#A3A3A3]" size={15} />
                <span className="truncate title-4">{activeLayout?.name ?? "Select binder"}</span>
              </span>
              <CaretUpDown className="shrink-0 text-[#A3A3A3]" size={14} />
            </button>

            {binderMenuOpen ? (
              <div
                className="absolute left-0 right-0 top-[calc(100%+4px)] z-50 rounded-lg border border-[#313131] bg-[#1F1F1F] p-1 shadow-2xl"
                role="menu"
              >
                <div className="px-2 py-1 caption-4 text-[#A3A3A3]">Binders</div>
                <div className="planner-scrollbar max-h-48 overflow-y-auto">
                  {layouts.map((layout) => {
                    const isActive = layout.id === activeLayoutId;

                    return (
                      <button
                        key={layout.id}
                        className={`ui-focus-ring ui-transition flex w-full items-center justify-between gap-2 rounded px-2 py-2 text-left body-5 ${
                          isActive
                            ? "bg-[#272727] text-[#F5F5F5]"
                            : "text-[#F5F5F5] hover:bg-[#272727]"
                        }`}
                        onClick={() => {
                          setActiveLayoutId(layout.id);
                          setActivePageIndex(0);
                          setSelectedRegionId(null);
                          setSelectedSlotId(null);
                          setBinderMenuOpen(false);
                        }}
                        role="menuitem"
                        type="button"
                      >
                        <span className="truncate">{layout.name}</span>
                        {isActive ? <Check className="shrink-0" size={14} weight="bold" /> : null}
                      </button>
                    );
                  })}
                </div>

                <div aria-hidden="true" className="my-1 h-px bg-[#313131]" />

                <button
                  {...analyticsAttributes("create-binder")}
                  className="ui-focus-ring ui-transition flex w-full items-center gap-2 rounded px-2 py-2 text-left body-5 text-[#F5F5F5] hover:bg-[#272727]"
                  onClick={() => {
                    setBinderMenuOpen(false);
                    createNewLayout();
                  }}
                  role="menuitem"
                  type="button"
                >
                  <Plus size={15} weight="bold" />
                  <span>New binder</span>
                </button>

                <button
                  className="ui-focus-ring ui-transition flex w-full items-center gap-2 rounded px-2 py-2 text-left body-5 text-[#F5F5F5] hover:bg-[#272727]"
                  onClick={openRenameModal}
                  role="menuitem"
                  type="button"
                >
                  <PencilSimple size={15} />
                  <span>Rename binder</span>
                </button>

                <button
                  {...analyticsAttributes("duplicate-binder")}
                  className="ui-focus-ring ui-transition flex w-full items-center gap-2 rounded px-2 py-2 text-left body-5 text-[#F5F5F5] hover:bg-[#272727]"
                  onClick={() => {
                    setBinderMenuOpen(false);
                    duplicateLayout();
                  }}
                  role="menuitem"
                  type="button"
                >
                  <Copy size={15} />
                  <span>Duplicate binder</span>
                </button>

                <div aria-hidden="true" className="my-1 h-px bg-[#313131]" />

                <button
                  className={`ui-focus-ring ui-transition flex w-full items-center gap-2 rounded px-2 py-2 text-left body-5 ${
                    canDeleteBinder
                      ? "text-rose-400 hover:bg-rose-500/10"
                      : "cursor-not-allowed text-[#737373] opacity-50"
                  }`}
                  disabled={!canDeleteBinder}
                  onClick={() => {
                    setBinderMenuOpen(false);
                    setDeleteBinderModalOpen(true);
                  }}
                  role="menuitem"
                  title={canDeleteBinder ? undefined : "At least one binder must remain."}
                  type="button"
                >
                  <Trash size={15} />
                  <span>Delete binder</span>
                </button>
              </div>
            ) : null}
          </div>
        </div>

        <div
          className="planner-scrollbar flex-1 overflow-y-auto p-3"
          onScroll={() => {
            if (pageMenuAnchor) {
              setPageMenuAnchor(null);
            }
          }}
        >
          <div className="mb-2 flex items-center justify-between px-1">
            <span className="caption-4 text-[#A3A3A3]">Pages</span>
            <span className="caption-5 tabular-nums text-[#737373]">{pages.length}</span>
          </div>

          <div className="space-y-3">
            {pages.map((page, index) => {
              const isActive = index === activePageIndex;

              return (
                <div
                  key={page.id}
                  className={`ui-transition rounded-lg border p-1 ${
                    isActive
                      ? "border-[#F5F5F5] bg-[#272727]"
                      : "border-[#313131] bg-[#1F1F1F] hover:bg-[#272727]"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 px-1 pb-1">
                    <span
                      className={`caption-4 tabular-nums ${
                        isActive ? "text-[#F5F5F5]" : "text-[#A3A3A3]"
                      }`}
                    >
                      Page {index + 1}
                    </span>

                    <button
                      aria-expanded={pageMenuAnchor?.index === index}
                      aria-haspopup="menu"
                      aria-label={`Page ${index + 1} actions`}
                      className="ui-focus-ring ui-transition flex h-6 w-6 items-center justify-center rounded text-[#A3A3A3] hover:bg-[#313131] hover:text-[#F5F5F5]"
                      onClick={(event) => openPageMenu(event, index)}
                      type="button"
                    >
                      <DotsThree size={16} weight="bold" />
                    </button>
                  </div>

                  <button
                    aria-current={isActive ? "page" : undefined}
                    aria-label={`Go to Page ${index + 1}`}
                    className="ui-focus-ring block w-full rounded pb-1 text-left"
                    onClick={() => {
                      setActivePageIndex(index);
                      setSelectedRegionId(null);
                      setSelectedSlotId(null);
                    }}
                    type="button"
                  >
                    <PageThumbnail
                      assets={activeLayoutAssets}
                      cardLookup={cardLookup}
                      page={page}
                      pageBackground={pageBackground}
                      template={activeTemplate}
                    />
                  </button>
                </div>
              );
            })}
          </div>
        </div>

        <div className="shrink-0 border-t border-[#313131] p-3">
          <button
            {...analyticsAttributes("add-page")}
            className="ui-focus-ring ui-transition flex h-8 w-full items-center justify-center gap-2 rounded-md border border-[#313131] bg-[#1F1F1F] px-3 button-sm text-[#F5F5F5] hover:bg-[#272727] active:scale-[0.98]"
            onClick={addPage}
            type="button"
          >
            <Plus size={14} weight="bold" />
            <span>Add page</span>
          </button>
        </div>

        <footer className="flex shrink-0 items-center justify-between gap-2 border-t border-[#313131] px-4 py-3">
          <button
            className="ui-focus-ring ui-transition rounded caption-5 text-[#A3A3A3] hover:text-[#F5F5F5]"
            onClick={() => setAboutModalOpen(true)}
            type="button"
          >
            About / credits
          </button>
          <div className="flex items-center gap-3">
            <Link
              {...analyticsAttributes("open-privacy")}
              className="ui-focus-ring ui-transition rounded caption-5 text-[#A3A3A3] hover:text-[#F5F5F5]"
              href="/privacy"
            >
              Privacy
            </Link>
            <Link
              {...analyticsAttributes("open-terms")}
              className="ui-focus-ring ui-transition rounded caption-5 text-[#A3A3A3] hover:text-[#F5F5F5]"
              href="/terms"
            >
              Terms
            </Link>
          </div>
        </footer>
      </aside>

      {pageMenuPortal}

      {renameModalOpen ? (
        <div
          aria-modal="true"
          className="fixed inset-0 z-[100] flex items-center justify-center bg-black/75 p-4"
          onClick={() => setRenameModalOpen(false)}
          role="dialog"
        >
          <div
            className="w-full max-w-md rounded-xl border border-[#313131] bg-[#181818] p-6 shadow-2xl"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4">
              <h2 className="title-2 text-[#F5F5F5]">Rename binder</h2>
              <button
                aria-label="Close"
                className="ui-focus-ring ui-transition flex h-8 w-8 items-center justify-center rounded-md text-[#A3A3A3] hover:bg-[#272727] hover:text-[#F5F5F5]"
                onClick={() => setRenameModalOpen(false)}
                type="button"
              >
                <X size={16} weight="bold" />
              </button>
            </div>
            <p className="mt-2 body-6 text-[#A3A3A3]">
              Enter a new name for this binder.
            </p>
            <form
              className="mt-4"
              onSubmit={(event) => {
                event.preventDefault();
                confirmRename();
              }}
            >
              <input
                autoFocus
                className="ui-focus-ring h-9 w-full rounded-md border border-[#313131] bg-[#1F1F1F] px-3 body-6 text-[#F5F5F5] placeholder:text-[#737373]"
                data-ph-no-autocapture=""
                onChange={(event) => setRenameDraft(event.target.value)}
                placeholder={activeLayout?.name ?? "Binder name"}
                value={renameDraft}
              />
              <div className="mt-6 flex justify-end gap-2">
                <button
                  className="ui-focus-ring ui-transition flex h-8 items-center justify-center rounded-md border border-[#313131] bg-[#1F1F1F] px-3 button-sm text-[#F5F5F5] hover:bg-[#272727] active:scale-[0.98]"
                  onClick={() => setRenameModalOpen(false)}
                  type="button"
                >
                  Cancel
                </button>
                <button
                  {...analyticsAttributes("rename-binder")}
                  className="ui-focus-ring ui-transition flex h-8 items-center justify-center rounded-md bg-[#FFFFFF] px-3 button-sm text-[#000000] hover:bg-[#E5E5E5] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-45"
                  disabled={!renameDraft.trim()}
                  type="submit"
                >
                  Save name
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}

      {deleteBinderModalOpen ? (
        <div
          aria-modal="true"
          className="fixed inset-0 z-[100] flex items-center justify-center bg-black/75 p-4"
          onClick={() => setDeleteBinderModalOpen(false)}
          role="dialog"
        >
          <div
            className="w-full max-w-md rounded-xl border border-[#313131] bg-[#181818] p-6 shadow-2xl"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4">
              <h2 className="title-2 text-[#F5F5F5]">Delete binder?</h2>
              <button
                aria-label="Close"
                className="ui-focus-ring ui-transition flex h-8 w-8 items-center justify-center rounded-md text-[#A3A3A3] hover:bg-[#272727] hover:text-[#F5F5F5]"
                onClick={() => setDeleteBinderModalOpen(false)}
                type="button"
              >
                <X size={16} weight="bold" />
              </button>
            </div>
            <p className="mt-2 body-6 text-[#A3A3A3]">
              This removes{" "}
              <span className="body-4 text-[#F5F5F5]">
                {activeLayout?.name ?? "this binder"}
              </span>{" "}
              and all of its pages. This action cannot be undone.
            </p>
            <div className="mt-6 flex justify-end gap-2">
              <button
                className="ui-focus-ring ui-transition flex h-8 items-center justify-center rounded-md border border-[#313131] bg-[#1F1F1F] px-3 button-sm text-[#F5F5F5] hover:bg-[#272727] active:scale-[0.98]"
                onClick={() => setDeleteBinderModalOpen(false)}
                type="button"
              >
                Cancel
              </button>
              <button
                {...analyticsAttributes("delete-binder")}
                className="ui-focus-ring ui-transition flex h-8 items-center justify-center rounded-md bg-rose-600 px-3 button-sm text-white hover:bg-rose-500 active:scale-[0.98]"
                onClick={confirmDeleteBinder}
                type="button"
              >
                Delete binder
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {deletePageIndex !== -1 ? (
        <DeletePageModal
          onCancel={() => setDeletePageTarget(null)}
          onConfirm={() => {
            deletePage(deletePageIndex);
            setDeletePageTarget(null);
          }}
          pageNumber={deletePageIndex + 1}
        />
      ) : null}

      <AboutModal onClose={() => setAboutModalOpen(false)} open={aboutModalOpen} />
    </>
  );
}
