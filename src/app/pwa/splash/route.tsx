import { ImageResponse } from "next/og";

export const runtime = "edge";

/** iOS launch image: cream field + brand heart (matches OpeningSplash). */
export async function GET() {
  const width = 1290;
  const height = 2796;
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: "#fffaf2",
        }}
      >
        <svg width="220" height="206" viewBox="0 0 72 68">
          <path d="M36 60 C22 52 6 40 4 24 3 13 11 5 20 5 26 5 31 9 36 16" fill="#a02030" />
          <path d="M36 60 C50 52 66 40 68 24 69 13 61 5 52 5 46 5 41 9 36 16" fill="#e8b23a" />
        </svg>
      </div>
    ),
    { width, height },
  );
}
