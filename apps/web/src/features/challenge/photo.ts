import { maxFileBytes } from "../../../../../packages/contracts/src";
/** The longest side of a posted photo, in pixels: sharp on a phone, small to send. */
export const longestSide = 1280;
export class PhotoProblem extends Error {
  constructor(readonly kind: "not-photo" | "too-big") {
    super(kind);
  }
}
async function decode(
  file: File,
): Promise<CanvasImageSource & { width: number; height: number }> {
  try {
    return await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    const url = URL.createObjectURL(file);
    try {
      const image = new Image();
      image.src = url;
      await image.decode();
      return image;
    } catch {
      throw new PhotoProblem("not-photo");
    } finally {
      URL.revokeObjectURL(url);
    }
  }
}
/**
 * Makes a photo ready to post, on the member's own phone: never bigger than 1,280 pixels
 * on its longest side, saved as a JPG under the 2 MB limit. Drawing it afresh also drops
 * the hidden details a phone adds to a photo, such as where it was taken.
 */
export async function preparePhoto(file: File): Promise<Blob> {
  if (!file.type.startsWith("image/")) throw new PhotoProblem("not-photo");
  const image = await decode(file);
  const scale = Math.min(1, longestSide / Math.max(image.width, image.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(image.width * scale));
  canvas.height = Math.max(1, Math.round(image.height * scale));
  const context = canvas.getContext("2d");
  if (!context) throw new PhotoProblem("not-photo");
  context.fillStyle = "#ffffff";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  if ("close" in image && typeof image.close === "function") image.close();
  // Leave room for the post's words in the same request.
  const limit = maxFileBytes - 64 * 1024;
  for (const quality of [0.85, 0.72, 0.6]) {
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, "image/jpeg", quality),
    );
    if (blob && blob.size <= limit) return blob;
  }
  throw new PhotoProblem("too-big");
}
