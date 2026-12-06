import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Marriage Connect.in",
    short_name: "MarriageConnect",
    description: "Love Begins Here",
    id: "/",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#fffaf2",
    theme_color: "#fffaf2",
    icons: [
      { src: "/pwa-icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/pwa-icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/pwa/192/maskable", sizes: "192x192", type: "image/png", purpose: "maskable" },
      { src: "/pwa/512/maskable", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
