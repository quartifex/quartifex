import type { Metadata, Viewport } from "next";
import { PunctumPiece } from "./PunctumPiece";

export const metadata: Metadata = {
  title: "Punctum",
  description: "A sphere drawn only in points, its skin folding like cloth in slow water.",
};

export const viewport: Viewport = { themeColor: "#000000", colorScheme: "dark" };

export default function Page() {
  return <PunctumPiece />;
}
