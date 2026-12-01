"use client";

import { PieceShell } from "@/pieces/PieceShell";

export function FerrumPiece() {
  return (
    <PieceShell
      title="Ferrum"
      premise="A black liquid full of iron. Bring a magnet near and it gathers itself into a crown of spikes, each one a truce between magnetism, gravity and surface tension. The magnet is in your hand; press to pull harder."
      canvasLabel="A glossy black liquid forming spikes that follow the pointer"
      unsupported="This piece needs WebGL 2, which this browser has turned off."
      note="Illustrative. The spikes sit on the hexagonal lattice of the real Rosensweig instability; their height follows the field."
      tone="dark"
      create={(canvas, options) =>
        import("@/pieces/ferrum/engine").then((engine) => engine.createFerrum(canvas, options))
      }
    />
  );
}
