import { afterEach, expect, it, vi } from "vitest";
import { fileToAsset } from "@/lib/planner";

afterEach(() => vi.unstubAllGlobals());

it("rejects oversized artwork before reading or decoding it", async () => {
  const file = new File([], "large.png", { type: "image/png" });
  Object.defineProperty(file, "size", { value: 20 * 1024 * 1024 + 1 });
  const read = vi.spyOn(FileReader.prototype, "readAsDataURL").mockImplementation(() => {
    throw new Error("The oversized file should never be read");
  });

  await expect(fileToAsset(file)).rejects.toThrow("20 MB");
  expect(read).not.toHaveBeenCalled();
});

it("resizes large artwork proportionally and keeps reducing it until the encoded image fits", async () => {
  const revokeObjectURL = vi.fn();
  vi.stubGlobal("URL", class extends URL {
    static createObjectURL = () => "blob:art";
    static revokeObjectURL = revokeObjectURL;
  });
  vi.stubGlobal("Image", class {
    naturalWidth = 4096;
    naturalHeight = 3072;
    async decode() {}
  });
  const drawImage = vi.fn();
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({ drawImage } as unknown as CanvasRenderingContext2D);
  const tooLarge = new Blob([new Uint8Array(512001)], { type: "image/webp" });
  const small = new Blob(["encoded art"], { type: "image/webp" });
  vi.spyOn(HTMLCanvasElement.prototype, "toBlob")
    .mockImplementationOnce((callback) => callback(tooLarge))
    .mockImplementationOnce((callback) => callback(tooLarge))
    .mockImplementationOnce((callback) => callback(small));

  const asset = await fileToAsset(new File(["original"], "Michi.png", { type: "image/png" }));

  expect(drawImage).toHaveBeenNthCalledWith(1, expect.anything(), 0, 0, 2048, 1536);
  expect(asset).toMatchObject({ name: "Michi.png", width: 1638, height: 1229 });
  expect(asset.src).toMatch(/^data:image\/webp;base64,/);
  expect(revokeObjectURL).toHaveBeenCalledWith("blob:art");
});
