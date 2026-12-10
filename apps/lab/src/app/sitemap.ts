import type { MetadataRoute } from "next";
import { PIECES } from "@/lib/pieces";

const SITE = "https://lab.quartifex.com";

/** The hub, the Artifex gallery, every piece it shows, and the Matterism Kit. */
export default function sitemap(): MetadataRoute.Sitemap {
  return [
    { url: `${SITE}/`, changeFrequency: "weekly", priority: 1 },
    { url: `${SITE}/lab`, changeFrequency: "weekly", priority: 0.9 },
    { url: `${SITE}/lumorphism/kit.html`, changeFrequency: "monthly", priority: 0.8 },
    ...PIECES.map((p) => ({
      url: `${SITE}/pieces/${p.slug}`,
      changeFrequency: "monthly" as const,
      priority: 0.8,
    })),
  ];
}
