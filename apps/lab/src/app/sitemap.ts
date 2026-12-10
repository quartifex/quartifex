import type { MetadataRoute } from "next";
import { getCatalog, hrefFor, isBuilt } from "@/lib/catalog";
import { PIECES } from "@/lib/pieces";

const SITE = "https://lab.quartifex.com";

/** The hub, the gallery of phenomena, every phenomenon, and every built library and Lab seed. */
export default function sitemap(): MetadataRoute.Sitemap {
  const items = getCatalog().filter((item) => item.kind === "lab" || isBuilt(item));
  return [
    { url: `${SITE}/`, changeFrequency: "weekly", priority: 1 },
    { url: `${SITE}/lab`, changeFrequency: "weekly", priority: 0.9 },
    { url: `${SITE}/pieces`, changeFrequency: "weekly", priority: 0.9 },
    ...PIECES.map((p) => ({
      url: `${SITE}/pieces/${p.slug}`,
      changeFrequency: "monthly" as const,
      priority: 0.8,
    })),
    ...items.map((item) => ({
      url: `${SITE}${hrefFor(item)}`,
      changeFrequency: "monthly" as const,
      priority: 0.6,
    })),
  ];
}
