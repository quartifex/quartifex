import type { Metadata, Viewport } from "next";
import { MorphePiece } from "./MorphePiece";

export const metadata: Metadata = {
  title: "Morphe",
  description: "Spots and stripes growing on skin, from leopard to zebra, by Turing's rule.",
};

export const viewport: Viewport = { themeColor: "#000000", colorScheme: "dark" };

export default function Page() {
  return <MorphePiece />;
}
