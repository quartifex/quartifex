"use client";

import { PieceShell } from "@/pieces/PieceShell";

export function PrismaPiece() {
  return (
    <PieceShell
      title="Prisma"
      premise="A solid of clear glass in a white room. Red light bends a little on the way through and violet a little more, so every edge frays into a spectrum. Drag to turn it; raise the splitting and the colours pull apart."
      canvasLabel="A clear glass shape with rainbow colours along its edges, slowly turning"
      unsupported="This piece needs WebGL 2, which this browser has turned off."
      note="Illustrative. Three rays a pixel, one each for red, green and blue, each bent by its own amount through the glass."
      tone="light"
      create={(canvas, options) =>
        import("@/pieces/prisma/engine").then((engine) => engine.createPrisma(canvas, options))
      }
    />
  );
}
