import type { Metadata } from "next";
import { LabGallery } from "@/components/LabGallery";
import { PiecesGallery } from "@/components/PiecesGallery";
import { getIconSvg } from "@/lib/catalog";
import { seedEntries } from "@/lib/seeds";

export const metadata: Metadata = {
  title: "Lab",
  description:
    "Full-screen pieces from the Quartifex Lab, one idea each, made to be played with; and the smaller experiments before them.",
};

// The pieces first, then the earlier seeds as Experiments. "New" is read from git at build.
export default function LabPage() {
  return (
    <>
      <PiecesGallery />
      <LabGallery entries={seedEntries(getIconSvg)} />
    </>
  );
}
