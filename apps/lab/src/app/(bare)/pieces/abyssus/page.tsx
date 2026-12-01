import type { Metadata, Viewport } from "next";
import { AbyssusPiece } from "./AbyssusPiece";

export const metadata: Metadata = {
  title: "Abyssus",
  description: "An endless fall through a fractal of spheres folded into spheres.",
};

export const viewport: Viewport = { themeColor: "#000000", colorScheme: "dark" };

export default function Page() {
  return <AbyssusPiece />;
}
