"use client";

import { PieceShell } from "@/pieces/PieceShell";

export function AbyssusPiece() {
  return (
    <PieceShell
      title="Abyssus"
      premise="An endless flight through spheres folded into spheres folded into spheres. There is no floor. Move the pointer to look about; change the shape and the whole cathedral rebuilds itself."
      canvasLabel="A flight through an endless fractal structure of nested spheres and arches"
      unsupported="This piece needs WebGL 2, which this browser has turned off."
      note="Illustrative. An Apollonian fractal, ray-marched: every pixel walks a ray until it meets the surface."
      tone="dark"
      create={(canvas, options) =>
        import("@/pieces/abyssus/engine").then((engine) => engine.createAbyssus(canvas, options))
      }
    />
  );
}
