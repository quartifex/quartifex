"use client";

import { PieceShell } from "@/pieces/PieceShell";

export function EremosPiece() {
  return (
    <PieceShell
      title="Eremos"
      premise="A sea of sand. Every dune has a long slope up the wind and a short steep fall on the lee, and the whole field marches the way the wind blows. Move the pointer to turn the wind; lower the sun and the shadows reach across the valleys."
      canvasLabel="Sand dunes under a low sun, slowly moving with the wind"
      unsupported="This piece needs WebGL 2, which this browser has turned off."
      note="Illustrative. A height field shaped like barchan dunes, ray-marched with soft shadows; nothing is stored."
      tone="dark"
      create={(canvas, options) =>
        import("@/pieces/eremos/engine").then((engine) => engine.createEremos(canvas, options))
      }
    />
  );
}
