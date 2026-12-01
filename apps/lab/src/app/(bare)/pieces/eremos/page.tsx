import type { Metadata, Viewport } from "next";
import { EremosPiece } from "./EremosPiece";

export const metadata: Metadata = {
  title: "Eremos",
  description: "A sea of dunes that marches with a wind you steer.",
};

export const viewport: Viewport = { themeColor: "#000000", colorScheme: "dark" };

export default function Page() {
  return <EremosPiece />;
}
