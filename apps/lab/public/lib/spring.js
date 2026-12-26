// spring.js: a damped spring as a function of time, and as a CSS linear() easing.
// No dependencies. MIT licence. From the Quartifex Lab, lab.quartifex.com/lib/

/**
 * Where a spring is at `t` seconds. It starts at 0 and settles at 1.
 * @param {number} t seconds
 * @param {{mass?: number, stiffness?: number, damping?: number, velocity?: number}} [spring]
 *   velocity is the starting speed, in distances-to-the-target a second
 */
export function springAt(t, { mass = 1, stiffness = 170, damping = 26, velocity = 0 } = {}) {
  const w0 = Math.sqrt(stiffness / mass);
  const zeta = damping / (2 * Math.sqrt(stiffness * mass));
  const v0 = -velocity; // of the distance still to go, which starts at 1
  let left;
  if (zeta < 0.9999) {
    const wd = w0 * Math.sqrt(1 - zeta * zeta);
    left = Math.exp(-zeta * w0 * t) * (Math.cos(wd * t) + ((v0 + zeta * w0) / wd) * Math.sin(wd * t));
  } else if (zeta < 1.0001) {
    left = (1 + (v0 + w0) * t) * Math.exp(-w0 * t);
  } else {
    const s = w0 * Math.sqrt(zeta * zeta - 1);
    const r1 = -zeta * w0 + s;
    const r2 = -zeta * w0 - s;
    const c2 = (v0 - r1) / (r2 - r1);
    left = (1 - c2) * Math.exp(r1 * t) + c2 * Math.exp(r2 * t);
  }
  return 1 - left;
}

/** Seconds until the spring stays within `rest` of its target. */
export function springDuration(spring = {}, rest = 0.001) {
  const step = 1 / 240;
  let last = 0;
  for (let t = 0; t <= 20; t += step) {
    if (Math.abs(1 - springAt(t, spring)) > rest) last = t;
  }
  return Math.min(20, last + step);
}

/**
 * The spring as a CSS easing: `{ easing: "linear(0, 0.2 4%, ...)", duration }` with the
 * duration in milliseconds. Use both together; the easing is only right for that duration.
 * `tolerance` is the largest error allowed, as a share of the distance.
 */
export function springEasing(spring = {}, { tolerance = 0.002 } = {}) {
  const seconds = springDuration(spring);
  const count = 400;
  const points = [];
  for (let i = 0; i <= count; i++) points.push([i / count, springAt((i / count) * seconds, spring)]);
  points[count][1] = 1;
  const keep = simplify(points, tolerance);
  const round = (n, places) => String(Number(n.toFixed(places)));
  const stops = keep.map(([x, y], i) =>
    i === 0 || i === keep.length - 1 ? round(y, 4) : `${round(y, 4)} ${round(x * 100, 2)}%`,
  );
  return { easing: `linear(${stops.join(", ")})`, duration: Math.round(seconds * 1000) };
}

// Ramer–Douglas–Peucker: drops the points a straight line already covers.
function simplify(points, tolerance) {
  const keep = new Uint8Array(points.length);
  keep[0] = keep[points.length - 1] = 1;
  const stack = [[0, points.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop();
    const [ax, ay] = points[a];
    const [bx, by] = points[b];
    let worst = 0;
    let at = -1;
    for (let i = a + 1; i < b; i++) {
      const [x, y] = points[i];
      const gap = Math.abs(ay + ((by - ay) * (x - ax)) / (bx - ax) - y);
      if (gap > worst) {
        worst = gap;
        at = i;
      }
    }
    if (worst > tolerance) {
      keep[at] = 1;
      stack.push([a, at], [at, b]);
    }
  }
  return points.filter((_, i) => keep[i]);
}
