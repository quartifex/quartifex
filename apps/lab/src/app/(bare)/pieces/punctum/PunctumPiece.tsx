"use client";

import { PieceShell } from "@/pieces/PieceShell";

export function PunctumPiece() {
  return (
    <PieceShell
      title="Punctum"
      premise="A sphere made of nothing but points. Its surface folds and creases as if it were cloth in slow water. Drag to turn it; rest the pointer on it and the skin rises to meet you."
      canvasLabel="A sphere of glowing dots whose surface slowly folds and ripples"
      unsupported="This piece needs WebGL 2, which this browser has turned off."
      note="Illustrative. Every dot is placed on the graphics card from its number alone; nothing is stored."
      tone="dark"
      create={(canvas, options) =>
        import("@/pieces/punctum/engine").then((engine) => engine.createPunctum(canvas, options))
      }
    />
  );
}
