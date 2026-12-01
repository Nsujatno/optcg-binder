import { beforeEach, describe, expect, it, vi } from "vitest";
import { makeLayout, makePage } from "@/__tests__/fixtures";
import { setAnalyticsClient } from "@/lib/analytics";
import { downloadBinderImages } from "@/lib/binder-export";

const capture = vi.fn();
const first = makeLayout({ id: "first", name: "Private first binder", pages: [makePage()] });
const second = makeLayout({ id: "second", name: "Private second binder", pages: [makePage(), makePage("another")] });
const exportArgs = { layouts: [first, second], activeLayoutId: first.id, activePageIndex: 0, cards: [] };

beforeEach(() => {
  setAnalyticsClient({ capture });
  const context = {
    fillRect: vi.fn(), save: vi.fn(), restore: vi.fn(), clip: vi.fn(), stroke: vi.fn(),
    beginPath: vi.fn(), moveTo: vi.fn(), arcTo: vi.fn(), closePath: vi.fn(),
  };
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(context as unknown as CanvasRenderingContext2D);
  vi.spyOn(HTMLCanvasElement.prototype, "toBlob").mockImplementation((callback) => callback(new Blob(["png"])));
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
  vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:offline-export");
  vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});
});

describe("PNG export measurement", () => {
  it("records the current page only after a download is initiated", async () => {
    await expect(downloadBinderImages({ ...exportArgs, scope: "current-page" })).resolves.toEqual({ downloadCount: 1 });
    expect(capture.mock.calls).toEqual([["page_downloaded", {
      export_format: "png", export_scope: "current_page", export_status: "complete",
      page_layout: "3x3", quantity: 1, is_bulk: false,
    }]]);
  });

  it("records aggregate page and binder totals for all binders", async () => {
    await expect(downloadBinderImages({ ...exportArgs, scope: "all-binders" })).resolves.toEqual({ downloadCount: 3 });
    expect(capture.mock.calls).toEqual([
      ["page_downloaded", expect.objectContaining({ quantity: 3, export_scope: "all_binders", export_status: "complete", is_bulk: true })],
      ["binder_downloaded", expect.objectContaining({ quantity: 2, page_count: 3, export_scope: "all_binders", export_status: "complete", is_bulk: true })],
    ]);
    expect(JSON.stringify(capture.mock.calls)).not.toMatch(/Private|blob:/);
  });

  it("counts pages from a partial export and only fully initiated binders", async () => {
    vi.mocked(HTMLCanvasElement.prototype.toBlob)
      .mockImplementationOnce((callback) => callback(new Blob(["first"])))
      .mockImplementationOnce((callback) => callback(new Blob(["second"])))
      .mockImplementationOnce((callback) => callback(null));

    await expect(downloadBinderImages({ ...exportArgs, scope: "all-binders" })).rejects.toThrow("could not be generated");
    expect(capture.mock.calls).toEqual([
      ["page_downloaded", expect.objectContaining({ quantity: 2, export_status: "partial" })],
      ["binder_downloaded", expect.objectContaining({ quantity: 1, page_count: 1, export_status: "partial" })],
    ]);
  });

  it("records nothing when the first image fails to generate", async () => {
    vi.mocked(HTMLCanvasElement.prototype.toBlob).mockImplementationOnce((callback) => callback(null));

    await expect(downloadBinderImages({ ...exportArgs, scope: "current-binder" })).rejects.toThrow("could not be generated");
    expect(capture).not.toHaveBeenCalled();
  });
});
