import type { PieceHandle, PieceOptions } from "../types";

/** Throws Error("unsupported") where WebGL 2 or float textures are missing. */
export function createEremos(canvas: HTMLCanvasElement, options: PieceOptions): PieceHandle;
