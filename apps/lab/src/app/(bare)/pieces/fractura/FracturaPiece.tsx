"use client";

import { PieceShell } from "@/pieces/PieceShell";

export function FracturaPiece() {
  return (
    <PieceShell
      title="Fractura"
      premise="A porcelain plate on a linen cloth. Click, and it breaks from where you struck it, slowly enough to watch. Click again and the pieces come home, joined with gold, as in the Japanese craft of kintsugi. It never breaks the same way twice."
      canvasLabel="A painted porcelain plate breaking into shards and being mended with gold seams"
      unsupported="This piece needs WebGL 2, which this browser has turned off."
      note="Illustrative. The shards are Voronoi cells, each thrown and turned as a rigid piece; one fragment shader draws them all."
      tone="dark"
      create={(canvas, options) =>
        import("@/pieces/fractura/engine").then((engine) => engine.createFractura(canvas, options))
      }
    />
  );
}
