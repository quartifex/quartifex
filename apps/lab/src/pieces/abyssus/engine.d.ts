import type { PieceHandle, PieceOptions } from "../types";

/** Throws Error("unsupported") where WebGL 2 or float textures are missing. */
export function createAbyssus(canvas: HTMLCanvasElement, options: PieceOptions): PieceHandle;
