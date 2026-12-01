import type { Metadata, Viewport } from "next";
import { UndaPiece } from "./UndaPiece";

export const metadata: Metadata = {
  title: "Unda",
  description: "A ripple tank: waves from points, meeting, cancelling and bending through slits.",
};

export const viewport: Viewport = { themeColor: "#000000", colorScheme: "dark" };

export default function Page() {
  return <UndaPiece />;
}
