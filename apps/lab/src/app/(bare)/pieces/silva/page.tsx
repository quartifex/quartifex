import type { Metadata, Viewport } from "next";
import { SilvaPiece } from "./SilvaPiece";

export const metadata: Metadata = {
  title: "Silva",
  description: "A forest that grows, burns and regrows from its own ash.",
};

export const viewport: Viewport = { themeColor: "#000000", colorScheme: "dark" };

export default function Page() {
  return <SilvaPiece />;
}
