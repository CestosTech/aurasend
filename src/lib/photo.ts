import { command } from "./api";

/** Shrinks a camera photo on the phone, so it uploads quickly on mobile data. */
async function shrink(file: File, max = 900): Promise<Blob> {
  const image = await createImageBitmap(file, { imageOrientation: "from-image" }).catch(() => {
    throw new Error("This photo can't be read. Choose a JPEG or PNG photo.");
  });
  const scale = Math.min(1, max / Math.max(image.width, image.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(image.width * scale);
  canvas.height = Math.round(image.height * scale);
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
  image.close();
  const out = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/jpeg", 0.85));
  if (!out) throw new Error("This photo can't be read. Choose another one.");
  return out;
}

/** Uploads a rider's photo. The id goes with their details when they save. */
export const uploadRiderPhoto = (original: File) => uploadPhoto("/v1/delivery-courier/photo/uploads", original);

export async function uploadPhoto(base: string, original: File, max?: number) {
  const file = await shrink(original, max);
  const start = await command<{ id: string; uploadUrl: string; type: string }>(base, { type: file.type, size: file.size }, crypto.randomUUID());
  const sent = await fetch(start.uploadUrl, { method: "PUT", headers: { "Content-Type": start.type }, body: file, signal: AbortSignal.timeout(120000) }).catch(() => null);
  if (!sent?.ok) throw new Error("The photo could not be uploaded. Check your connection and try again.");
  return command<{ id: string; url: string }>(`${base}/${encodeURIComponent(start.id)}/complete`, {});
}
