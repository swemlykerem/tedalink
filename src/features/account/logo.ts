export function logoSize(width: number, height: number) {
  const factor = Math.min(1, 256 / Math.max(width, height));
  return {
    width: Math.max(1, Math.round(width * factor)),
    height: Math.max(1, Math.round(height * factor)),
  };
}

// Base64 and its prefix are ASCII, so the length is the transmitted byte count.
export const fitsLogo = (url: string) => url.startsWith("data:image/") && url.length <= 200 * 1024;

export async function resizeLogo(file: File) {
  if (!file.type.startsWith("image/")) throw new Error("Invalid image");
  const source = await createImageBitmap(file);
  try {
    const canvas = document.createElement("canvas");
    const size = logoSize(source.width, source.height);
    canvas.width = size.width;
    canvas.height = size.height;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Missing canvas");
    context.drawImage(source, 0, 0, size.width, size.height);
    const png = canvas.toDataURL("image/png");
    if (fitsLogo(png)) return png;
    const webp = canvas.toDataURL("image/webp", 0.86);
    if (fitsLogo(webp)) return webp;
    context.globalCompositeOperation = "destination-over";
    context.fillStyle = "white";
    context.fillRect(0, 0, size.width, size.height);
    const jpeg = canvas.toDataURL("image/jpeg", 0.85);
    if (fitsLogo(jpeg)) return jpeg;
    throw new Error("Image too large");
  } finally {
    source.close();
  }
}
