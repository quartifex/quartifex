"use client";

import { PieceShell } from "@/pieces/PieceShell";

export function LatrunculiPiece() {
  return (
    <PieceShell
      title="Latrunculi"
      premise="Chessmen in liquid metal on black glass. The Romans called their board game latrunculi, the little soldiers. Choose the piece and the metal; the key light follows your pointer, and you can drag to walk round it."
      canvasLabel="A polished metal chess piece standing on a reflective black floor under studio lights"
      unsupported="This piece needs WebGL 2, which this browser has turned off."
      note="Illustrative. Each piece is a profile spun round its axis, ray-marched, with one mirror bounce in the floor. No knight yet: it cannot be turned on a lathe."
      tone="dark"
      create={(canvas, options) =>
        import("@/pieces/latrunculi/engine").then((engine) =>
          engine.createLatrunculi(canvas, options),
        )
      }
    />
  );
}
