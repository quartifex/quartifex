import path from "node:path";
import type { NextConfig } from "next";

// The hub reads catalog/ and assets/icons/ from the repo root at build time, so
// tracing and Turbopack both need the monorepo root, not just this app.
const repoRoot = path.join(import.meta.dirname, "..", "..");

// Brand font files are never committed. Locally they sit in public/fonts (filled by
// `pnpm fonts`); on a deploy without them, QX_FONT_ORIGIN points at the private CDN
// path and /fonts/* is proxied there. Public files win over this fallback rewrite.
const fontOrigin = process.env.QX_FONT_ORIGIN;

const SITE = "https://lab.quartifex.com";
/** Vercel addresses that serve the production build; search should only ever see SITE. */
const DUPLICATE_HOSTS = [
  "quartifex.vercel.app",
  "lab-quartifex.vercel.app",
  "lab-git-main-quartifex.vercel.app",
];

// The pieces were renamed on 30 Nov 2026; their old addresses keep working.
const renamedPieces: [string, string][] = [
  ["jugnu", "noctiluca"],
  ["resham", "textus"],
  ["dhuan", "fumarium"],
  ["nadi", "alveus"],
  ["shahar", "heliopolis"],
  ["varsha", "pluviale"],
  ["udaan", "vector"],
  ["sangam", "antennae"],
  ["krishnavivar", "horizon"],
  ["sandhya", "vesper"],
  ["prithvi", "terra-infirma"],
  ["brahmand", "photokosmos"],
  ["parvat", "montage"],
  ["niyam", "lex-chaotica"],
  ["nada", "nodus"],
  ["syahi", "atramentum"],
  ["lumorphism", "matterism"],
];

const config: NextConfig = {
  outputFileTracingRoot: repoRoot,
  turbopack: { root: repoRoot },
  reactStrictMode: true,
  async redirects() {
    return [
      ...DUPLICATE_HOSTS.map((host) => ({
        source: "/:path*",
        has: [{ type: "host" as const, value: host }],
        destination: `${SITE}/:path*`,
        permanent: true,
      })),
      ...renamedPieces.map(([from, to]) => ({
        source: `/pieces/${from}`,
        destination: `/pieces/${to}`,
        permanent: true,
      })),
    ];
  },
  async rewrites() {
    if (!fontOrigin) return [];
    return {
      beforeFiles: [],
      afterFiles: [],
      fallback: [{ source: "/fonts/:file", destination: `${fontOrigin.replace(/\/$/, "")}/:file` }],
    };
  },
};

export default config;
