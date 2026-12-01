import type { Metadata, Viewport } from "next";
import { TriasPiece } from "./TriasPiece";

export const metadata: Metadata = {
  title: "Trias",
  description: "Three suns bound by gravity, in a dance that never repeats.",
};

export const viewport: Viewport = { themeColor: "#000000", colorScheme: "dark" };

export default function Page() {
  return <TriasPiece />;
}
