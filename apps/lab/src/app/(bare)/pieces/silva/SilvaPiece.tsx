"use client";

import { PieceShell } from "@/pieces/PieceShell";

export function SilvaPiece() {
  return (
    <PieceShell
      title="Silva"
      premise="A forest from above. It seeds itself and thickens until something sets it alight; fire runs downwind through the old growth, and the ash feeds what comes next. Click to strike a match. Make it damp and the fires die young."
      canvasLabel="A forest seen from above, with fires spreading through it and new trees growing in the ash"
      unsupported="This piece needs WebGL 2, which this browser has turned off."
      note="Illustrative. A forest-fire cellular automaton in the spirit of Drossel and Schwabl (1992), run on the graphics card."
      tone="dark"
      create={(canvas, options) =>
        import("@/pieces/silva/engine").then((engine) => engine.createSilva(canvas, options))
      }
    />
  );
}
