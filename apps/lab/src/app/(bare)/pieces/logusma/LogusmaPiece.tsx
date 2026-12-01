"use client";

import { PieceShell } from "@/pieces/PieceShell";

export function LogusmaPiece() {
  return (
    <PieceShell
      title="Logusma"
      premise="Type a word. A hundred thousand grains gather to spell it; then they let go, and fall as sand, rise as smoke or run as water. Click to let go or gather, and push the grains about with the pointer."
      canvasLabel="A word formed from thousands of particles that falls apart as sand, smoke or water"
      unsupported="This piece needs WebGL 2, which this browser has turned off."
      note="Illustrative. The grains are moved on the graphics card; your word is never sent anywhere."
      tone="dark"
      create={(canvas, options) =>
        import("@/pieces/logusma/engine").then((engine) => engine.createLogusma(canvas, options))
      }
    />
  );
}
