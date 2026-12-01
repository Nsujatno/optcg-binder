import type { PostHog } from "posthog-js";
import type { BinderTemplateId, CardRecord, FitMode } from "@/lib/types";

type Amount = { quantity: number; is_bulk: boolean };
type BinderStats = { binder_layout: BinderTemplateId; page_count: number; card_count: number };
type PageLayout = { page_layout: BinderTemplateId };
type CardProperties = { card_id?: string; card_set?: string; card_rarity?: string; card_type?: string };
type CardPlacement = CardProperties & PageLayout & Amount & {
  action_source: "slot_catalog" | "bulk_catalog" | "visual_match" | "card_drop";
};
type CatalogAction = { result_count: number; action_source: "slot_catalog" | "bulk_catalog" };
type Background = { color_source: "preset" | "custom"; preset_color?: string };
type ArtOptions = { row_span?: number; column_span?: number; fit_mode?: FitMode };
type PngExport = Amount & {
  export_format: "png";
  export_scope: "current_page" | "current_binder" | "all_binders";
  export_status: "complete" | "partial";
};

type AnalyticsEvents = {
  binder_created: BinderStats & Amount;
  binder_deleted: BinderStats & Amount;
  binder_duplicated: BinderStats & Amount;
  binder_renamed: BinderStats & Amount;
  page_created: PageLayout & Amount & { page_count: number; action_source: "add_page" | "new_binder" };
  page_deleted: PageLayout & Amount & { page_count: number; card_count: number; art_count: number };
  page_duplicated: PageLayout & Amount & { page_count: number; card_count: number; art_count: number };
  page_layout_changed: PageLayout & Amount & { previous_page_layout: BinderTemplateId; page_count: number };
  page_cleared: PageLayout & { card_count: number; art_count: number };
  card_added: CardPlacement & { card_ids: string[] };
  card_removed: CardProperties & PageLayout & Amount & { action_source: "canvas" | "inspector" };
  card_replaced: CardPlacement;
  card_viewed: CardProperties & PageLayout & { action_source: "canvas" };
  card_moved: CardProperties & PageLayout & Amount & { move_type: "move" | "swap" };
  card_searched: CatalogAction;
  filter_applied: CatalogAction & { filter_type: "set"; filter_value?: string };
  visual_matches_loaded: PageLayout & { result_count: number };
  binder_customized: BinderStats & Background & { customization_type: "binder_background" };
  page_customized: PageLayout & (
    | (Background & { customization_type: "page_background"; page_count: number })
    | (ArtOptions & { customization_type: "michi_art_edited" | "michi_art_moved" | "michi_art_removed" })
  );
  michi_art_added: PageLayout & ArtOptions & Amount;
  page_downloaded: PngExport & { page_layout?: BinderTemplateId };
  binder_downloaded: PngExport & { page_count: number; binder_layout?: BinderTemplateId };
  binders_imported: Amount & { page_count: number; card_count: number; import_format: "json" };
  binder_backup_downloaded: Amount & { page_count: number; export_format: "json" };
};

let client: Pick<PostHog, "capture"> | undefined;

export function setAnalyticsClient(analyticsClient: Pick<PostHog, "capture">) {
  client = analyticsClient;
}

export function captureAnalytics<Event extends keyof AnalyticsEvents>(
  event: Event,
  properties: AnalyticsEvents[Event],
) {
  try {
    client?.capture(event, properties);
  } catch {
    // Analytics is best effort. The planner action has already succeeded.
  }
}

export function analyticsAttributes(action: string) {
  return { "data-attr": action, "data-ph-capture-attribute-ui_action": action };
}

export type AnalyticsCard = Pick<CardRecord, "cardSetId" | "setId" | "rarity" | "type">;

export function catalogSetCode(value: unknown) {
  return typeof value === "string" && /^(?:[a-z]{1,6}\d{1,3}|(?:op|eb|prb|st)-\d{2}|op\d{2}-eb\d{2}|don|promo|p)$/i.test(value)
    ? value.toUpperCase()
    : undefined;
}

export function catalogCardProperties(card?: AnalyticsCard): CardProperties {
  // The app's internal card ID is an image URL. Only send public catalog codes.
  const code = card?.cardSetId;
  const rarity = card?.rarity;
  const type = card?.type;
  return {
    card_id: typeof code === "string" && /^(?:[a-z]{1,6}\d{0,3}-\d{1,4}|don)$/i.test(code)
      ? code.toUpperCase() : undefined,
    card_set: catalogSetCode(card?.setId),
    card_rarity: typeof rarity === "string" && /^(?:C|UC|R|SR|SEC|L|P|SP|TR|PR|DON|AR|MR)$/i.test(rarity)
      ? rarity.toUpperCase() : undefined,
    card_type: typeof type === "string" && /^(?:character|leader|event|stage|don!*)$/i.test(type)
      ? type.toLowerCase().replace(/!+$/, "") : undefined,
  };
}
