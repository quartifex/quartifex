"use client";

import { PieceShell } from "@/pieces/PieceShell";

export function MorphePiece() {
  return (
    <PieceShell
      title="Morphe"
      premise="How the leopard got its spots. Two chemicals spread through skin and react; that is all, and it is enough to grow spots, stripes and mazes. Choose an animal, nudge two numbers, or draw on the pelt and watch it take."
      canvasLabel="Animal skin markings such as spots and stripes growing and dividing"
      unsupported="This piece needs WebGL 2, which this browser has turned off."
      note="Illustrative. A Gray-Scott reaction-diffusion system, after Alan Turing's 1952 account of how markings form."
      tone="dark"
      create={(canvas, options) =>
        import("@/pieces/morphe/engine").then((engine) => engine.createMorphe(canvas, options))
      }
    />
  );
}
