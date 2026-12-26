// fluid.js: CSS clamp() values that grow smoothly between two viewport widths.
// No dependencies. MIT licence. From the Quartifex Lab, lab.quartifex.com/lib/

const trim = (n) => String(Number(n.toFixed(4)));

/**
 * A clamp() that is `min` px at a `minViewport` px wide screen and `max` px at `maxViewport`.
 * Sizes come out in rem so the reader's own text-size setting still applies.
 */
export function fluid(min, max, minViewport = 360, maxViewport = 1440, rem = 16) {
  if (min === max || minViewport === maxViewport) return `${trim(min / rem)}rem`;
  const slope = (max - min) / (maxViewport - minViewport);
  const base = min - slope * minViewport;
  const low = Math.min(min, max);
  const high = Math.max(min, max);
  const grow = `${slope < 0 ? "-" : "+"} ${trim(Math.abs(slope) * 100)}vw`;
  return `clamp(${trim(low / rem)}rem, ${trim(base / rem)}rem ${grow}, ${trim(high / rem)}rem)`;
}

/** The size in px that `fluid()` gives at one viewport width. */
export function fluidAt(viewport, min, max, minViewport = 360, maxViewport = 1440) {
  const t = Math.min(1, Math.max(0, (viewport - minViewport) / (maxViewport - minViewport)));
  return min + (max - min) * t;
}

/**
 * A whole type scale. Each step is the base times the ratio to the power of the step,
 * with its own base and ratio at the small and the large screen.
 * Returns `[{ step, min, max, css }]`, largest first.
 */
export function fluidScale({
  minBase = 16,
  maxBase = 19,
  minRatio = 1.2,
  maxRatio = 1.333,
  down = 2,
  up = 6,
  minViewport = 360,
  maxViewport = 1440,
  rem = 16,
} = {}) {
  const steps = [];
  for (let step = up; step >= -down; step--) {
    const min = minBase * minRatio ** step;
    const max = maxBase * maxRatio ** step;
    steps.push({ step, min, max, css: fluid(min, max, minViewport, maxViewport, rem) });
  }
  return steps;
}
