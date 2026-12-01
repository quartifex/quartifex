"use client";

import { PieceShell } from "@/pieces/PieceShell";

export function JugnuPiece() {
  return (
    <PieceShell
      title="Noctiluca"
      premise="A small creature of glowing grains. Its eyes follow you. Stroke it gently and it purrs and blushes; tap it and it dents; drag it and it stretches like jelly; double-click and it hops. Poke it too often and it sulks; dash past and it startles; leave it alone and it falls asleep. Poof, and it bursts into dust and gathers itself again."
      canvasLabel="A small glowing creature made of particles, with a face that reacts to the pointer"
      unsupported="This piece runs on WebGPU, which this browser does not offer yet. It works in current Chrome, Edge and Safari."
      note="Illustrative. 140,000 grains, each sprung to its place in the body on the GPU; the face is drawn as distance fields over the glow."
      create={(canvas, options) =>
        import("@/pieces/jugnu/engine").then((engine) => engine.createJugnu(canvas, options))
      }
    />
  );
}
