import type { Metadata, Viewport } from "next";
import { LatrunculiPiece } from "./LatrunculiPiece";

export const metadata: Metadata = {
  title: "Latrunculi",
  description: "Chessmen turned in liquid metal, alone under studio lights.",
};

export const viewport: Viewport = { themeColor: "#000000", colorScheme: "dark" };

export default function Page() {
  return <LatrunculiPiece />;
}
