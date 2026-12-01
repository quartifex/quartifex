import type { Metadata } from "next";
import { PiecesGallery } from "@/components/PiecesGallery";

export const metadata: Metadata = {
  title: "Phenomena",
  description:
    "Phenomena from the Quartifex Lab: full-screen works, one idea each, running live on your graphics card.",
};

export default function LabPage() {
  return <PiecesGallery />;
}
