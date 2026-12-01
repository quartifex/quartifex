import type { Metadata, Viewport } from "next";
import { PrismaPiece } from "./PrismaPiece";

export const metadata: Metadata = {
  title: "Prisma",
  description: "A solid of clear glass that splits white light into every colour.",
};

export const viewport: Viewport = { themeColor: "#000000", colorScheme: "dark" };

export default function Page() {
  return <PrismaPiece />;
}
