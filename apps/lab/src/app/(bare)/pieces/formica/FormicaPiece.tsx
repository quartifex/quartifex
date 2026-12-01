"use client";

import { PieceShell } from "@/pieces/PieceShell";

export function FormicaPiece() {
  return (
    <PieceShell
      title="Formica"
      premise="No ant knows the way. Each lays a scent as it walks and follows the scent of the others, and out of that come roads between the nest and the leaves. Click to put down a leaf; drag to lay a line of stones across their road and watch them find a way round."
      canvasLabel="Thousands of ants forming trails between a nest and pieces of food"
      unsupported="This piece needs WebGL 2, which this browser has turned off."
      note="Illustrative. Two pheromones, one leading home and one to food, each fading as the ant that laid it gets further from where it started."
      tone="light"
      create={(canvas, options) =>
        import("@/pieces/formica/engine").then((engine) => engine.createFormica(canvas, options))
      }
    />
  );
}
