import { ImageResponse } from "next/og";
import { AppIconMark } from "@/lib/brand/app-icon-mark";

export const runtime = "edge";

const SIZES = new Set([192, 512]);

const PLAYFAIR = "https://cdn.jsdelivr.net/fontsource/fonts/playfair-display@5.2.6/latin-400-normal.ttf";
const PLAYFAIR_ITALIC = "https://cdn.jsdelivr.net/fontsource/fonts/playfair-display@5.2.6/latin-400-italic.ttf";

async function loadFont(url: string) {
  const res = await fetch(url);
  if (!res.ok) throw new Error("font");
  return res.arrayBuffer();
}

export async function GET(_request: Request, { params }: { params: Promise<{ size: string }> }) {
  const size = Number((await params).size);
  const px = SIZES.has(size) ? size : 192;
  try {
    const [regular, italic] = await Promise.all([loadFont(PLAYFAIR), loadFont(PLAYFAIR_ITALIC)]);
    return new ImageResponse(<AppIconMark size={px} />, {
      width: px,
      height: px,
      fonts: [
        { name: "Playfair", data: regular, weight: 400, style: "normal" },
        { name: "Playfair", data: italic, weight: 400, style: "italic" },
      ],
    });
  } catch {
    return new ImageResponse(<AppIconMark size={px} />, { width: px, height: px });
  }
}
