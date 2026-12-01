import type { Metadata, Viewport } from "next";
import { PhysarumPiece } from "./PhysarumPiece";

export const metadata: Metadata = {
  title: "Physarum",
  description:
    "Slime mould: a quarter of a million particles finding the shortest roads between crumbs.",
};

export const viewport: Viewport = { themeColor: "#000000", colorScheme: "dark" };

export default function Page() {
  return <PhysarumPiece />;
}
