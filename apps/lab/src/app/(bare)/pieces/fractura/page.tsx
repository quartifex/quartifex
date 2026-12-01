import type { Metadata, Viewport } from "next";
import { FracturaPiece } from "./FracturaPiece";

export const metadata: Metadata = {
  title: "Fractura",
  description: "A porcelain plate that shatters in slow motion and mends with seams of gold.",
};

export const viewport: Viewport = { themeColor: "#000000", colorScheme: "dark" };

export default function Page() {
  return <FracturaPiece />;
}
