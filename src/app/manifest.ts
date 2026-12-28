import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "TafsirVocab",
    short_name: "TafsirVocab",
    description: "Learn the vocabulary of Juz 14 for English Tafsir.",
    lang: "en",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#f8f8f5",
    theme_color: "#ffffff",
    categories: ["education", "books"],
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" }
    ],
    shortcuts: [
      { name: "Review due words", short_name: "Review", url: "/review", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
      { name: "Sentence translation", short_name: "Sentences", url: "/sentences", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
      { name: "Tafsir practice", short_name: "Tafsir", url: "/tafsir-practice", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] }
    ]
  };
}
