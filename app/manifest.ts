import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Sky Library",
    short_name: "Sky Library",
    description: "표지를 찍으면 기록 끝! 아이의 독서 책장",
    start_url: "/",
    display: "standalone",
    background_color: "#eaf5fd",
    theme_color: "#2f8fdc",
    lang: "ko",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
