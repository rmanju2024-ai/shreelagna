import { ImageResponse } from "next/og";
import { AppIconMark } from "@/lib/brand/app-icon-mark";

export const runtime = "edge";

const SIZES = new Set([192, 512]);

const PLAYFAIR = "https://cdn.jsdelivr.net/fontsource/fonts/playfair-display@5.2.6/latin-400-normal.ttf";
const PLAYFAIR_ITALIC = "https://cdn.jsdelivr.net/fontsource/fonts/playfair-display@5.2.6/latin-400-italic.ttf";

export async function GET(_request: Request, { params }: { params: Promise<{ size: string }> }) {
  const size = Number((await params).size);
  const px = SIZES.has(size) ? size : 192;
  const [regular, italic] = await Promise.all([
    fetch(PLAYFAIR).then((res) => res.arrayBuffer()),
    fetch(PLAYFAIR_ITALIC).then((res) => res.arrayBuffer()),
  ]);
  return new ImageResponse(<AppIconMark size={px} />, {
    width: px,
    height: px,
    fonts: [
      { name: "Playfair", data: regular, weight: 400, style: "normal" },
      { name: "Playfair", data: italic, weight: 400, style: "italic" },
    ],
  });
}
