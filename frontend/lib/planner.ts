import type {
    ArtRegion,
    ArtTransform,
    BinderLayout,
    BinderPage,
    BinderTemplate,
    BinderTemplateId,
    CardRecord,
    FitMode,
    SetRecord,
    UploadedAsset,
} from "@/lib/types";
import { BINDER_TEMPLATES, DEFAULT_THEME } from "@/lib/types";
import { migrateArtTransform } from "@/lib/art-transform";
import { countOccupiedSlots, resizePageForTemplate } from "@/lib/template-resize";

export const STORAGE_KEY = "one-piece-binder.layouts.v1";
export const CARD_SLOT_WIDTH = 206;
export const CARD_SLOT_HEIGHT = 288;
export const PAGE_GRID_GAP = 12;
export const PAGE_PADDING = 16;

/** Pixel size of an art region spanning rowSpan x colSpan slots, gutters included. */
export function getRegionBoxSize(rowSpan: number, colSpan: number) {
    return {
        width: colSpan * CARD_SLOT_WIDTH + (colSpan - 1) * PAGE_GRID_GAP,
        height: rowSpan * CARD_SLOT_HEIGHT + (rowSpan - 1) * PAGE_GRID_GAP,
    };
}

export const BINDER_BACKGROUNDS = [
    "#111111",
    "#2f2f2f",
    "#d1d5db",
    "#ffffff",
    "#f5efe2",
];
export const PAGE_BACKGROUNDS = [
    "#111111",
    "#2f2f2f",
    "#d1d5db",
    "#ffffff",
    "#f5efe2",
];
export const SLOT_ACCENTS = ["#1f2937", "#7c3aed", "#2563eb", "#b45309", "#dc2626"];

export type PersistedState = {
    layouts: BinderLayout[];
    activeLayoutId: string;
    cardSnapshots?: CardRecord[];
};

export type CropDraft = ArtTransform & {
    asset: UploadedAsset;
    rowSpan: number;
    colSpan: number;
    fitMode: FitMode;
    editingRegionId?: string;
};

export type TemplateResizeValidation = {
    canApply: boolean;
    cardCount: number;
    templateCapacity: number;
    hasTooManyCards: boolean;
    hasOutOfBoundsArt: boolean;
    reason: string | null;
};

export function createId(prefix: string) {
    return `${prefix}-${crypto.randomUUID()}`;
}

export type SetGroup = {
    category: string;
    label: string;
    sets: SetRecord[];
};

const SET_CATEGORY_ORDER: { category: string; label: string }[] = [
    { category: "booster", label: "Booster sets" },
    { category: "starter", label: "Starter decks" },
    { category: "don", label: "DON!!" },
];

export function groupSetsByCategory(sets: SetRecord[]): SetGroup[] {
    const groups = SET_CATEGORY_ORDER.map(({ category, label }) => ({
        category,
        label,
        sets: sets.filter((set) => set.category === category),
    }));

    // Surface any unexpected categories so nothing silently disappears.
    const known = new Set(SET_CATEGORY_ORDER.map((entry) => entry.category));
    const other = sets.filter((set) => !known.has(set.category));
    if (other.length) {
        groups.push({ category: "other", label: "Other", sets: other });
    }

    return groups.filter((group) => group.sets.length > 0);
}

export function getTemplate(templateId: BinderTemplateId): BinderTemplate {
    return (
        BINDER_TEMPLATES.find((template) => template.id === templateId) ??
        BINDER_TEMPLATES[2]
    );
}

export function createPage(): BinderPage {
    return {
        id: createId("page"),
        placements: {},
        artRegions: [],
    };
}

export function createLayout(
    name = "Starter Binder",
    templateId: BinderTemplateId = "3x3",
): BinderLayout {
    const timestamp = new Date().toISOString();
    return {
        id: createId("layout"),
        name,
        templateId,
        theme: DEFAULT_THEME,
        assets: [],
        pages: [createPage()],
        createdAt: timestamp,
        updatedAt: timestamp,
        schemaVersion: 1,
    };
}

export function sanitizePageForTemplate(
    page: BinderPage,
    sourceTemplate: BinderTemplate,
    targetTemplate: BinderTemplate = sourceTemplate,
): BinderPage {
    const resizeResult = resizePageForTemplate(page, sourceTemplate, targetTemplate);
    return resizeResult.canApply ? resizeResult.page : page;
}

export function getTemplateSlotIds(template: BinderTemplate) {
    const slotIds: string[] = [];
    for (let row = 0; row < template.rows; row += 1) {
        for (let col = 0; col < template.cols; col += 1) {
            slotIds.push(slotKey(row, col));
        }
    }
    return slotIds;
}

export function getOrderedPlacementIds(page: BinderPage) {
    return Object.entries(page.placements)
        .sort(([leftSlotId], [rightSlotId]) => compareSlotIds(leftSlotId, rightSlotId))
        .map(([, placementId]) => placementId);
}

export function doesArtRegionFitTemplate(region: ArtRegion, template: BinderTemplate) {
    return (
        region.originRow + region.rowSpan <= template.rows &&
        region.originCol + region.colSpan <= template.cols
    );
}

export function validatePageForTemplate(
    page: BinderPage,
    sourceTemplate: BinderTemplate,
    template: BinderTemplate,
): TemplateResizeValidation {
    const cardCount = countOccupiedSlots(page);
    const templateCapacity = template.rows * template.cols;
    const hasTooManyCards = cardCount > templateCapacity;
    const resizeResult = resizePageForTemplate(page, sourceTemplate, template);
    const hasOutOfBoundsArt = !resizeResult.canApply;

    if (hasTooManyCards) {
        return {
            canApply: false,
            cardCount,
            templateCapacity,
            hasTooManyCards,
            hasOutOfBoundsArt,
            reason: `${cardCount} cards exceed ${templateCapacity} slots.`,
        };
    }

    if (hasOutOfBoundsArt) {
        return {
            canApply: false,
            cardCount,
            templateCapacity,
            hasTooManyCards,
            hasOutOfBoundsArt,
            reason: resizeResult.reason ?? "Current cards and Michi art cannot fit this grid size.",
        };
    }

    return {
        canApply: true,
        cardCount,
        templateCapacity,
        hasTooManyCards,
        hasOutOfBoundsArt,
        reason: null,
    };
}

export function validateLayoutForTemplate(
    layout: BinderLayout,
    template: BinderTemplate,
): TemplateResizeValidation {
    const templateCapacity = template.rows * template.cols;
    if (layout.templateId === template.id) {
        const maxCardCount = layout.pages.reduce(
            (max, page) => Math.max(max, countOccupiedSlots(page)),
            0,
        );
        return {
            canApply: true,
            cardCount: maxCardCount,
            templateCapacity,
            hasTooManyCards: false,
            hasOutOfBoundsArt: false,
            reason: null,
        };
    }

    const sourceTemplate = getTemplate(layout.templateId);
    let maxCardCount = 0;

    for (let index = 0; index < layout.pages.length; index += 1) {
        const validation = validatePageForTemplate(
            layout.pages[index],
            sourceTemplate,
            template,
        );
        maxCardCount = Math.max(maxCardCount, validation.cardCount);

        if (!validation.canApply) {
            const pagePrefix = layout.pages.length > 1 ? `Page ${index + 1}: ` : "";
            return {
                ...validation,
                reason: validation.reason
                    ? `${pagePrefix}${validation.reason}`
                    : `${pagePrefix}Current cards and Michi art cannot fit this grid size.`,
            };
        }
    }

    return {
        canApply: true,
        cardCount: maxCardCount,
        templateCapacity,
        hasTooManyCards: false,
        hasOutOfBoundsArt: false,
        reason: null,
    };
}

function compareSlotIds(leftSlotId: string, rightSlotId: string) {
    const [leftRow = "0", leftCol = "0"] = leftSlotId.split("-");
    const [rightRow = "0", rightCol = "0"] = rightSlotId.split("-");
    const leftRowNumber = Number.parseInt(leftRow, 10);
    const rightRowNumber = Number.parseInt(rightRow, 10);

    if (leftRowNumber !== rightRowNumber) {
        return leftRowNumber - rightRowNumber;
    }

    return Number.parseInt(leftCol, 10) - Number.parseInt(rightCol, 10);
}

/** An art region as written by the pre-gesture editor. */
type LegacyArtRegion = ArtRegion & {
    cropX?: number;
    cropY?: number;
};

/**
 * Bring saved binders onto the current art transform model.
 *
 * Regions are detected by the presence of the old `cropX` field, so existing
 * work upgrades in place on load rather than being dropped. Applied to both
 * localStorage and imported JSON, since exported files carry the same shape.
 */
export function migrateLayouts(layouts: BinderLayout[]): BinderLayout[] {
    return layouts.map((layout) => {
        const assets = new Map(layout.assets?.map((asset) => [asset.id, asset]) ?? []);

        return {
            ...layout,
            pages: layout.pages.map((page) => ({
                ...page,
                artRegions: (page.artRegions ?? []).map((region: LegacyArtRegion) => {
                    if (region.crop && typeof region.rotation === "number") {
                        return region;
                    }

                    const asset = assets.get(region.assetId);
                    const box = getRegionBoxSize(region.rowSpan, region.colSpan);
                    const { cropX, cropY, ...rest } = region;
                    const transform = migrateArtTransform(
                        { cropX: cropX ?? 0, cropY: cropY ?? 0, zoom: region.zoom ?? 1 },
                        asset ?? { width: 1, height: 1 },
                        box.width,
                        box.height,
                        region.fitMode ?? "fill",
                    );

                    return { ...rest, ...transform };
                }),
            })),
        };
    });
}

export function loadPersistedState(): PersistedState {
    if (typeof window === "undefined") {
        const layout = createLayout();
        return { layouts: [layout], activeLayoutId: layout.id, cardSnapshots: [] };
    }

    try {
        const raw = window.localStorage.getItem(STORAGE_KEY);
        if (!raw) {
            const layout = createLayout();
            return { layouts: [layout], activeLayoutId: layout.id, cardSnapshots: [] };
        }

        const parsed = JSON.parse(raw) as PersistedState;
        if (!parsed.layouts?.length || !parsed.activeLayoutId) {
            const layout = createLayout();
            return { layouts: [layout], activeLayoutId: layout.id, cardSnapshots: [] };
        }

        return {
            ...parsed,
            layouts: migrateLayouts(parsed.layouts).map((layout) => ({
                ...layout,
                theme: {
                    ...layout.theme,
                    emptySlotStyle: "glass",
                },
            })),
            cardSnapshots: parsed.cardSnapshots ?? [],
        };
    } catch {
        const layout = createLayout();
        return { layouts: [layout], activeLayoutId: layout.id, cardSnapshots: [] };
    }
}

export function getPlacementIdsForLayouts(layouts: BinderLayout[]) {
    return Array.from(
        new Set(
            layouts.flatMap((layout) =>
                layout.pages.flatMap((page) => Object.values(page.placements)),
            ),
        ),
    );
}

export function slotKey(row: number, col: number) {
    return `${row}-${col}`;
}

export function slotLabel(row: number, col: number) {
    return `Row ${row + 1}, Col ${col + 1}`;
}

export function getSlotsCovered(region: ArtRegion) {
    const slots: string[] = [];
    for (let row = region.originRow; row < region.originRow + region.rowSpan; row += 1) {
        for (let col = region.originCol; col < region.originCol + region.colSpan; col += 1) {
            slots.push(slotKey(row, col));
        }
    }
    return slots;
}

export function regionContainsSlot(region: ArtRegion, row: number, col: number) {
    return (
        row >= region.originRow &&
        row < region.originRow + region.rowSpan &&
        col >= region.originCol &&
        col < region.originCol + region.colSpan
    );
}

export function formatPrice(price: number | null) {
    if (price == null || Number.isNaN(price)) {
        return "N/A";
    }

    return new Intl.NumberFormat("en-US", {
        style: "currency",
        currency: "USD",
        maximumFractionDigits: 2,
    }).format(price);
}

export function matchesCardPlacementId(card: CardRecord, placementId: string | undefined) {
    if (!placementId) {
        return false;
    }

    return card.id === placementId || card.cardSetId === placementId;
}

export async function fileToAsset(file: File): Promise<UploadedAsset> {
    const src = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(reader.error);
        reader.readAsDataURL(file);
    });

    const dimensions = await new Promise<{ width: number; height: number }>(
        (resolve, reject) => {
            const image = new Image();
            image.onload = () =>
                resolve({
                    width: image.width,
                    height: image.height,
                });
            image.onerror = () => reject(new Error("Failed to read image dimensions"));
            image.src = src;
        },
    );

    return {
        id: createId("asset"),
        name: file.name,
        src,
        width: dimensions.width,
        height: dimensions.height,
    };
}
