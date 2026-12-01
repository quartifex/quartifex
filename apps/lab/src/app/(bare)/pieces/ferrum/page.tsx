import type { Metadata, Viewport } from "next";
import { FerrumPiece } from "./FerrumPiece";

export const metadata: Metadata = {
  title: "Ferrum",
  description: "Ferrofluid rising into a crown of spikes under a magnet you move.",
};

export const viewport: Viewport = { themeColor: "#000000", colorScheme: "dark" };

export default function Page() {
  return <FerrumPiece />;
}
