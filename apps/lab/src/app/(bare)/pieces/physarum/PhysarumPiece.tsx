"use client";

import { PieceShell } from "@/pieces/PieceShell";

export function PhysarumPiece() {
  return (
    <PieceShell
      title="Physarum"
      premise="Slime mould has no brain, and still finds the shortest road between meals. Each particle follows the scent the others leave. Click to put down a crumb, drag to lay a trail, and watch the network redraw itself."
      canvasLabel="Glowing branching networks of slime mould growing between points of food"
      unsupported="This piece needs WebGL 2, which this browser has turned off."
      note="Illustrative. An agent model of Physarum polycephalum after Jeff Jones (2010), run on the graphics card."
      tone="dark"
      create={(canvas, options) =>
        import("@/pieces/physarum/engine").then((engine) => engine.createPhysarum(canvas, options))
      }
    />
  );
}
