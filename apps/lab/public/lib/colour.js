// colour.js: OKLCH colour scales that stay inside sRGB, and WCAG contrast.
// No dependencies. MIT licence. From the Quartifex Lab, lab.quartifex.com/lib/

const toLinear = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const toGamma = (c) => (c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055);

/** "#1a2b3c" or "#abc" to [r, g, b], each 0 to 1. Null if it is not a hex colour. */
export function parseHex(hex) {
  const m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(String(hex).trim());
  if (!m) return null;
  const h = m[1].length === 3 ? m[1].replace(/./g, "$&$&") : m[1];
  return [0, 2, 4].map((i) => Number.parseInt(h.slice(i, i + 2), 16) / 255);
}

export function toHex([r, g, b]) {
  const part = (c) =>
    Math.round(Math.min(1, Math.max(0, c)) * 255)
      .toString(16)
      .padStart(2, "0");
  return `#${part(r)}${part(g)}${part(b)}`;
}

/** sRGB [r, g, b] to OKLCH [lightness 0-1, chroma, hue in degrees]. */
export function toOklch(rgb) {
  const [r, g, b] = rgb.map(toLinear);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s;
  const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  return [L, Math.hypot(A, B), ((Math.atan2(B, A) * 180) / Math.PI + 360) % 360];
}

function oklchToLinear([L, C, H]) {
  const A = C * Math.cos((H * Math.PI) / 180);
  const B = C * Math.sin((H * Math.PI) / 180);
  const l = (L + 0.3963377774 * A + 0.2158037573 * B) ** 3;
  const m = (L - 0.1055613458 * A - 0.0638541728 * B) ** 3;
  const s = (L - 0.0894841775 * A - 1.291485548 * B) ** 3;
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ];
}

const inGamut = (rgb) => rgb.every((c) => c >= -0.0001 && c <= 1.0001);

/** OKLCH to sRGB [r, g, b]. A colour too vivid for sRGB keeps its lightness and hue and loses chroma. */
export function fromOklch([L, C, H]) {
  let linear = oklchToLinear([L, C, H]);
  if (!inGamut(linear)) {
    let low = 0;
    let high = C;
    for (let i = 0; i < 24; i++) {
      const mid = (low + high) / 2;
      if (inGamut(oklchToLinear([L, mid, H]))) low = mid;
      else high = mid;
    }
    linear = oklchToLinear([L, low, H]);
  }
  return linear.map((c) => toGamma(Math.min(1, Math.max(0, c))));
}

/** WCAG 2 contrast ratio between two hex colours, from 1 to 21. */
export function contrast(hexA, hexB) {
  const lum = (hex) => {
    const [r, g, b] = parseHex(hex).map(toLinear);
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const a = lum(hexA);
  const b = lum(hexB);
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

export const STEPS = [50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950];
const LIGHTNESS = [0.977, 0.945, 0.892, 0.825, 0.74, 0.655, 0.565, 0.475, 0.39, 0.31, 0.235];

/**
 * An eleven-step scale, 50 to 950, built around one colour. The colour you give sits unchanged
 * at the step nearest its own lightness; the others share its hue.
 * Returns `[{ step, hex, oklch: [L, C, H], base }]`.
 */
export function scale(hex) {
  const rgb = parseHex(hex);
  if (!rgb) return [];
  const [L, C, H] = toOklch(rgb);
  let home = 0;
  for (let i = 1; i < LIGHTNESS.length; i++) {
    if (Math.abs(LIGHTNESS[i] - L) < Math.abs(LIGHTNESS[home] - L)) home = i;
  }
  // Colour is strongest in the middle of the scale and falls away towards white and black.
  const vivid = (l) => Math.sin(Math.PI * Math.min(1, Math.max(0, l))) ** 0.7;
  return STEPS.map((step, i) => {
    if (i === home) return { step, hex: toHex(rgb), oklch: [L, C, H], base: true };
    const l = LIGHTNESS[i];
    const lch = [l, (C * vivid(l)) / vivid(L), H];
    const out = fromOklch(lch);
    return { step, hex: toHex(out), oklch: toOklch(out), base: false };
  });
}
