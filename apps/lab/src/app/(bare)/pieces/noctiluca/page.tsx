import type { Metadata, Viewport } from "next";
import { JugnuPiece } from "./JugnuPiece";

export const metadata: Metadata = {
  title: "Noctiluca",
  description:
    "A small creature of glowing grains that watches you, purrs when petted and falls asleep when left alone.",
};

export const viewport: Viewport = { themeColor: "#000000", colorScheme: "dark" };

export default function Page() {
  return <JugnuPiece />;
}
