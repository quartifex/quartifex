"use client";

import { PieceShell } from "@/pieces/PieceShell";

export function ReshamPiece() {
  return (
    <PieceShell
      title="Resham"
      premise="A length of silk, solved thread by thread. Wind presses on it through its own folds. Drag to pull it; choose Cut in the controls and drag to slit it; let it fall over a sphere or fly it as a flag. Shift-drag or right-drag to walk around it, scroll to come closer."
      canvasLabel="A length of patterned silk hanging and moving in the wind, simulated as cloth"
      unsupported="This piece runs on WebGPU, which this browser does not offer yet. It works in current Chrome, Edge and Safari."
      note="Illustrative. Position-based dynamics (Müller and others 2007) in Jacobi form (Macklin and others 2014) with long-range tethers (Kim, Chentanez and Müller 2012), on a 160 × 160 grid. The patterns are drawn in the shader, after bandhani, leheriya, ikat and Banarasi zari."
      create={(canvas, options) =>
        import("@/pieces/resham/engine").then((engine) => engine.createResham(canvas, options))
      }
    />
  );
}
