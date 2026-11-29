import type { Metadata, Viewport } from "next";

export const metadata: Metadata = {
  title: "Matterism",
  description:
    "A design language of poured matter: every control and headline made of glowing gel, water, glass, metal or smoke.",
};

export const viewport: Viewport = { themeColor: "#000000", colorScheme: "dark" };

// The piece is one self-contained page (its own WebGL surface and controls), shown full screen.
// Its files stay under /lumorphism/, the system's first name, so earlier links keep working.
export default function Page() {
  return (
    <iframe
      src="/lumorphism/index.html"
      title="Matterism, a design language of poured matter"
      style={{ position: "fixed", inset: 0, width: "100%", height: "100%", border: 0 }}
    />
  );
}
