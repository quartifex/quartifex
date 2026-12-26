import type { MetadataRoute } from "next";
import { PIECES } from "@/lib/pieces";

const SITE = "https://lab.quartifex.com";

/** The hub with its library, every piece it shows, the kits, the tools and the code. */
export default function sitemap(): MetadataRoute.Sitemap {
  return [
    { url: `${SITE}/`, changeFrequency: "weekly", priority: 1 },
    { url: `${SITE}/lumorphism/kit.html`, changeFrequency: "monthly", priority: 0.8 },
    ...["charta", "calx", "linea", "nox"].map((kit) => ({
      url: `${SITE}/kits/${kit}/index.html`,
      changeFrequency: "monthly" as const,
      priority: 0.8,
    })),
    ...["elater", "modulus", "iris", "pressa", "sigillum", "series", "lima"].map((tool) => ({
      url: `${SITE}/tools/${tool}/index.html`,
      changeFrequency: "monthly" as const,
      priority: 0.9,
    })),
    { url: `${SITE}/lib/index.html`, changeFrequency: "monthly", priority: 0.9 },
    ...PIECES.map((p) => ({
      url: `${SITE}/pieces/${p.slug}`,
      changeFrequency: "monthly" as const,
      priority: 0.8,
    })),
  ];
}
