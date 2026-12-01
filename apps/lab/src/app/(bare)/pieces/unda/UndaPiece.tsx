"use client";

import { PieceShell } from "@/pieces/PieceShell";

export function UndaPiece() {
  return (
    <PieceShell
      title="Unda"
      premise="A ripple tank. Waves spread from each source; where two crests meet they add, and where crest meets trough the water lies still. Click to add a source, drag to stir, and send the waves through one slit or two."
      canvasLabel="Water waves spreading from points, passing through slits and forming interference patterns"
      unsupported="This piece needs WebGL 2, which this browser has turned off."
      note="The wave equation, stepped on a grid on the graphics card. The double slit is Thomas Young's experiment of 1801."
      tone="dark"
      create={(canvas, options) =>
        import("@/pieces/unda/engine").then((engine) => engine.createUnda(canvas, options))
      }
    />
  );
}
