import type { MetadataRoute } from "next";

const SITE = "https://lab.quartifex.com";

/** Crawlers may read everything public; accounts, sign-in and test scenes stay out. */
export default function robots(): MetadataRoute.Robots {
  if (process.env.VERCEL_ENV !== "production") return { rules: { userAgent: "*", disallow: "/" } };
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: ["/account", "/auth/", "/login", "/sample", "/scene"],
    },
    sitemap: `${SITE}/sitemap.xml`,
    host: SITE,
  };
}
