import type { Metadata, Viewport } from "next";
import { LogusmaPiece } from "./LogusmaPiece";

export const metadata: Metadata = {
  title: "Logusma",
  description: "Words you type, gathered from grains, then let go as sand, smoke or water.",
};

export const viewport: Viewport = { themeColor: "#000000", colorScheme: "dark" };

export default function Page() {
  return <LogusmaPiece />;
}
