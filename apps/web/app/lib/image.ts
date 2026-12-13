"use client";

/**
 * TOURNAMENT-012: client-side compress — canvas redraw shrinks whatever
 * the phone camera produces to a webp under the byte cap, then base64
 * for the JSON upload. Reduces quality before shrinking dimensions.
 */
export async function toWebpBase64(
  file: File,
  maxSide: number,
  maxBytes: number,
): Promise<{ data: string; mime: string }> {
  const bitmap = await createImageBitmap(file);
  let scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
  for (let attempt = 0; attempt < 4; attempt++) {
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("no canvas");
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const base64 = canvas.toDataURL("image/webp", 0.82 - attempt * 0.15).split(",")[1] ?? "";
    if ((base64.length * 3) / 4 <= maxBytes) return { data: base64, mime: "image/webp" };
    scale *= 0.75;
  }
  throw new Error("too large");
}
