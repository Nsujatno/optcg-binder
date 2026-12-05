import type { UploadedAsset } from "@/lib/types";

const MAX_SOURCE_BYTES = 20 * 1024 * 1024;
export const MAX_MICHI_STORED_BYTES = 500 * 1024;
const MAX_EDGE = 2048;

export class MichiArtError extends Error {}

export async function optimizeMichiArt(source: Blob) {
  if (source.size > MAX_SOURCE_BYTES) {
    throw new MichiArtError("Michi images must be 20 MB or smaller. Choose a smaller image.");
  }

  const url = URL.createObjectURL(source);
  const image = new Image();
  try {
    image.src = url;
    await image.decode();
    const { naturalWidth: sourceWidth, naturalHeight: sourceHeight } = image;
    const sourceEdge = Math.max(sourceWidth, sourceHeight);
    if (!sourceWidth || !sourceHeight) throw new MichiArtError("This Michi image could not be read.");

    if (["image/webp", "image/gif", "image/apng"].includes(source.type)
      && source.size <= MAX_MICHI_STORED_BYTES && sourceEdge <= MAX_EDGE) {
      return { blob: source, width: sourceWidth, height: sourceHeight };
    }

    const canvas = document.createElement("canvas");
    const context = canvas.getContext("2d");
    if (!context) throw new MichiArtError("This browser could not prepare the Michi image.");

    const resize = (edge: number) => {
      const scale = Math.min(1, edge / sourceEdge);
      canvas.width = Math.max(1, Math.round(sourceWidth * scale));
      canvas.height = Math.max(1, Math.round(sourceHeight * scale));
      context.imageSmoothingQuality = "high";
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
    };

    let edge = Math.min(MAX_EDGE, sourceEdge);
    resize(edge);
    for (const quality of [0.9, 0.8, 0.8, 0.8, 0.8, 0.8]) {
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/webp", quality));
      if (blob?.size && blob.size <= MAX_MICHI_STORED_BYTES) {
        return { blob, width: canvas.width, height: canvas.height };
      }
      if (quality === 0.9) continue;
      edge = Math.floor(edge * 0.8);
      if (edge < 1) break;
      resize(edge);
    }
    throw new MichiArtError("This Michi image could not fit within 500 KB. Try a smaller image.");
  } catch (error) {
    if (error instanceof MichiArtError) throw error;
    throw new MichiArtError("This Michi image could not be read. Try another image.");
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function michiArtDataUrl(blob: Blob) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new MichiArtError("This Michi image could not be saved."));
    reader.readAsDataURL(blob);
  });
}

export async function optimizeImportedMichiArt(asset: UploadedAsset) {
  try {
    if (!asset.src.startsWith("data:")) throw new MichiArtError("The backup must include the image data.");
    const source = await (await fetch(asset.src)).blob();
    const { blob, width, height } = await optimizeMichiArt(source);
    return { id: asset.id, name: asset.name, width, height, src: await michiArtDataUrl(blob) };
  } catch (error) {
    const detail = error instanceof MichiArtError ? error.message : "The image could not be read.";
    throw new MichiArtError(`Artwork “${asset.name}” could not be imported. ${detail}`);
  }
}
