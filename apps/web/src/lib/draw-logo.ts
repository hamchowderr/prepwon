import type { PageLogo } from "@prepwon/domain";
import { lightLogo } from "@/lib/page-look";

const WIDTH = 480;
const HEIGHT = 160;
const MAX_CHARS = 300_000;

/** Redraws a picture small enough to keep with the page, and notes what sits well behind it. Browser only. */
export async function drawLogo(src: string): Promise<PageLogo> {
  const img = new Image();
  img.src = src;
  await img.decode();
  // An SVG may give no size of its own.
  const w = img.naturalWidth || 300;
  const h = img.naturalHeight || 150;
  const fit = Math.min(WIDTH / w, HEIGHT / h);
  const scale = /^data:image\/svg/.test(src) ? fit : Math.min(1, fit);
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(w * scale));
  canvas.height = Math.max(1, Math.round(h * scale));
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("This browser cannot draw the logo");
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  const png = canvas.toDataURL("image/png");
  return {
    src: png.length <= MAX_CHARS ? png : canvas.toDataURL("image/webp", 0.85),
    onDark: lightLogo(ctx.getImageData(0, 0, canvas.width, canvas.height).data),
    wide: w / h >= 2,
  };
}

export const readFile = (file: File) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
