import type { Metadata, Viewport } from "next";
import { ReshamPiece } from "./ReshamPiece";

export const metadata: Metadata = {
  title: "Resham",
  description: "A length of silk, solved thread by thread: pull it, cut it, fly it in the wind.",
};

export const viewport: Viewport = { themeColor: "#000000", colorScheme: "dark" };

export default function Page() {
  return <ReshamPiece />;
}
