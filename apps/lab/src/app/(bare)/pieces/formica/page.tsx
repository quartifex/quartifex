import type { Metadata, Viewport } from "next";
import { FormicaPiece } from "./FormicaPiece";

export const metadata: Metadata = {
  title: "Formica",
  description: "An ant colony laying scent trails from the nest to food.",
};

export const viewport: Viewport = { themeColor: "#000000", colorScheme: "dark" };

export default function Page() {
  return <FormicaPiece />;
}
