"use client";

import { PieceShell } from "@/pieces/PieceShell";

export function TriasPiece() {
  return (
    <PieceShell
      title="Trias"
      premise="Two bodies circle each other for ever, and Newton solved them in an afternoon. Add a third and there is no formula at all. It opens on the one tidy answer, a figure of eight; click near a sun to nudge it and watch order come apart."
      canvasLabel="Three glowing bodies orbiting one another, leaving coloured trails"
      unsupported="This piece needs WebGL 2, which this browser has turned off."
      note="Newtonian gravity, integrated step by step. The figure of eight was found by Cris Moore in 1993."
      tone="dark"
      create={(canvas, options) =>
        import("@/pieces/trias/engine").then((engine) => engine.createTrias(canvas, options))
      }
    />
  );
}
