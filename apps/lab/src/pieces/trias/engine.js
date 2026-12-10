// Trias: three suns bound by gravity. Two bodies trace an ellipse for ever; add a third and the
// dance never repeats. WebGL 2 for the light; the orbits are integrated on the CPU. Under them
// lies a grid, pulled in towards each sun the way mass is said to bend space.
import { QUAD_VS, setup } from "../gl.js";

const FADE_FS = `#version 300 es
precision highp float;
in vec2 vUv; out vec4 o;
uniform sampler2D uT; uniform float uKeep;
void main(){ o = texture(uT, vUv)*uKeep; }`;
const DOT_VS = `#version 300 es
uniform vec2 uP; uniform float uSize;
void main(){ gl_Position = vec4(uP, 0.0, 1.0); gl_PointSize = uSize; }`;
const DOT_FS = `#version 300 es
precision highp float;
uniform vec3 uCol; uniform float uSoft;
out vec4 o;
void main(){
  float d = length(gl_PointCoord - 0.5)*2.0;
  float a = mix(smoothstep(1.0, 0.2, d), exp(-d*d*7.0), uSoft);
  o = vec4(uCol*a, 1.0);
}`;
const SHOW_FS = `#version 300 es
precision highp float;
in vec2 vUv; out vec4 o;
uniform sampler2D uT; uniform vec2 uRes, uSpan;
uniform float uB[6];
uniform float uGrid;
float hash(vec2 p){ p = fract(p*vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x*p.y); }
void main(){
  vec3 c = texture(uT, vUv).rgb;
  vec2 g = floor(vUv*uRes/3.0);
  float star = step(0.9975, hash(g)) * (0.25 + 0.75*hash(g + 7.0));
  // the fabric the suns lie in: a grid drawn where space would be, pulled in towards each mass
  vec2 w = (vUv*2.0 - 1.0)*uSpan;
  vec2 u = w;
  float depth = 0.0;
  for (int i = 0; i < 3; i++){
    vec2 d = w - vec2(uB[i*2], uB[i*2 + 1]);
    float r2 = dot(d, d) + 0.09;
    u -= d*0.075/r2;
    depth += 0.09/r2;
  }
  vec2 cell = abs(fract(u*3.0) - 0.5);
  float fine = max(fwidth(u.x), fwidth(u.y))*3.0;
  float line = 1.0 - smoothstep(0.0, fine*1.6 + 0.004, 0.5 - max(cell.x, cell.y));
  float well = min(depth, 3.0);
  vec3 grid = mix(vec3(0.09, 0.13, 0.26), vec3(0.3, 0.48, 1.0), min(well*0.6, 1.0))*line*(0.55 + well*0.7)*uGrid;
  grid *= smoothstep(1.25, 0.55, length(w/uSpan));
  vec3 col = vec3(0.006, 0.008, 0.018) + vec3(0.01, 0.014, 0.035)*well*uGrid + grid + star*vec3(0.7, 0.8, 1.0)*0.5 + (1.0 - exp(-c*1.4));
  vec2 q = vUv - 0.5;
  col *= 1.0 - 0.6*dot(q, q);
  o = vec4(col, 1.0);
}`;

const COLOURS = [
  [1.0, 0.7, 0.28],
  [0.32, 0.6, 1.0],
  [1.0, 0.38, 0.6],
];
const DANCES = ["Figure of eight", "Lagrange triangle", "Chaos"];

export function createTrias(canvas, options) {
  const g = setup(canvas, { float: true });
  const { gl, pointer } = g;
  const fade = g.program(FADE_FS, QUAD_VS);
  const dot = g.program(DOT_FS, DOT_VS);
  const show = g.program(SHOW_FS);
  const P = { dance: "Figure of eight", speed: 1, trail: 12, grid: true };
  let trail = null;
  let bodies = [];
  let age = 0;
  let count = 0;
  let shown = "";
  const VIEW = 1.75;

  function begin(kind) {
    count++;
    age = 0;
    if (kind === "Figure of eight") {
      const v = [-0.93240737, -0.86473146];
      bodies = [
        { x: 0.97000436, y: -0.24308753, vx: -v[0] / 2, vy: -v[1] / 2 },
        { x: -0.97000436, y: 0.24308753, vx: -v[0] / 2, vy: -v[1] / 2 },
        { x: 0, y: 0, vx: v[0], vy: v[1] },
      ];
    } else if (kind === "Lagrange triangle") {
      const s = Math.sqrt(1 / Math.sqrt(3));
      bodies = [0, 1, 2].map((i) => {
        const a = (i / 3) * Math.PI * 2 + 0.5;
        return { x: Math.cos(a), y: Math.sin(a), vx: -Math.sin(a) * s, vy: Math.cos(a) * s };
      });
      bodies[0].vx *= 1.002; // a breath of imbalance, and the triangle comes apart
    } else {
      bodies = [0, 1, 2].map((i) => {
        const a = (i / 3) * Math.PI * 2 + Math.random() * 1.2;
        const r = 0.55 + Math.random() * 0.6;
        const w = 0.25 + Math.random() * 0.35;
        return {
          x: Math.cos(a) * r,
          y: Math.sin(a) * r,
          vx: -Math.sin(a) * w + (Math.random() - 0.5) * 0.3,
          vy: Math.cos(a) * w + (Math.random() - 0.5) * 0.3,
        };
      });
    }
    // no drift: the centre of mass stays in the middle
    const m = bodies.reduce(
      (s, b) => ({ x: s.x + b.x / 3, y: s.y + b.y / 3, vx: s.vx + b.vx / 3, vy: s.vy + b.vy / 3 }),
      { x: 0, y: 0, vx: 0, vy: 0 },
    );
    for (const b of bodies) {
      b.x -= m.x;
      b.y -= m.y;
      b.vx -= m.vx;
      b.vy -= m.vy;
    }
  }
  function accel() {
    let near = 10;
    for (const b of bodies) {
      b.ax = 0;
      b.ay = 0;
    }
    for (let i = 0; i < 3; i++)
      for (let j = i + 1; j < 3; j++) {
        const a = bodies[i];
        const b = bodies[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const r2 = dx * dx + dy * dy + 0.0004;
        const r = Math.sqrt(r2);
        near = Math.min(near, r);
        const f = 1 / (r2 * r);
        a.ax += dx * f;
        a.ay += dy * f;
        b.ax -= dx * f;
        b.ay -= dy * f;
      }
    return near;
  }
  const clip = (b) => {
    const aspect = canvas.width / canvas.height;
    const k = 1 / VIEW;
    return aspect >= 1 ? [(b.x * k) / aspect, b.y * k] : [b.x * k, b.y * k * aspect];
  };
  function plot(size, soft, gain) {
    bodies.forEach((b, i) => {
      dot.use({ uP: clip(b), uSize: size, uCol: COLOURS[i].map((c) => c * gain), uSoft: soft });
      gl.drawArrays(gl.POINTS, 0, 1);
    });
  }
  pointer.onDown = () => {
    // a nudge to the nearest sun
    const aspect = canvas.width / canvas.height;
    const wx = (pointer.x * 2 - 1) * VIEW * Math.max(aspect, 1);
    const wy = ((pointer.y * 2 - 1) * VIEW) / Math.min(aspect, 1);
    let best = bodies[0];
    for (const b of bodies)
      if (Math.hypot(b.x - wx, b.y - wy) < Math.hypot(best.x - wx, best.y - wy)) best = b;
    const d = Math.hypot(best.x - wx, best.y - wy) || 1;
    best.vx += ((best.x - wx) / d) * 0.12;
    best.vy += ((best.y - wy) / d) * 0.12;
  };
  canvas.style.cursor = "pointer";
  begin(P.dance);
  let nearest = 1;
  g.loop(
    (dt) => {
      const px = canvas.height / 900;
      gl.disable(gl.BLEND);
      g.into(trail.write);
      fade.use({ uT: trail.read.tex, uKeep: Math.exp(-dt / P.trail) });
      g.quad();
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE);
      // leapfrog, with shorter steps when two suns pass close
      let left = dt * 0.7 * P.speed * (options.reducedMotion ? 0.2 : 1);
      let guard = 0;
      nearest = accel();
      while (left > 0 && guard++ < 600) {
        const h = Math.min(left, 0.004, 0.02 * nearest ** 1.5);
        for (const b of bodies) {
          b.vx += b.ax * h * 0.5;
          b.vy += b.ay * h * 0.5;
          b.x += b.vx * h;
          b.y += b.vy * h;
        }
        nearest = accel();
        for (const b of bodies) {
          b.vx += b.ax * h * 0.5;
          b.vy += b.ay * h * 0.5;
        }
        left -= h;
        age += h;
        plot(3.5 * px, 0, 0.45);
      }
      trail.swap();
      g.into(null);
      gl.disable(gl.BLEND);
      const aspect = canvas.width / canvas.height;
      show.use({
        uT: trail.read.tex,
        uRes: [canvas.width, canvas.height],
        uSpan: [VIEW * Math.max(aspect, 1), VIEW / Math.min(aspect, 1)],
        uB: bodies.flatMap((b) => [b.x, b.y]),
        uGrid: P.grid ? 1 : 0,
      });
      g.quad();
      gl.enable(gl.BLEND);
      plot(300 * px, 1, 0.5);
      plot(110 * px, 1, 1.6);
      plot(15 * px, 0, 1.8);
      // one flung out for good: begin a new dance
      if (bodies.some((b) => Math.hypot(b.x, b.y) > 4.2))
        begin(P.dance === "Figure of eight" ? "Chaos" : P.dance);
      const text = `dance ${count}\n${age.toFixed(0)} years, no repeat`;
      if (text !== shown) {
        shown = text;
        options.onReadout(text);
      }
    },
    (w, h) => {
      trail = g.pair(w, h, "16f", true);
    },
  );
  return {
    controls: [
      { type: "select", key: "dance", label: "Opening", options: DANCES, value: P.dance },
      { type: "range", key: "speed", label: "Speed", min: 0.1, max: 4, step: 0.01, value: 1 },
      { type: "range", key: "trail", label: "Trail", min: 0.5, max: 30, step: 0.1, value: 12 },
      { type: "toggle", key: "grid", label: "Show the fabric of space", value: true },
      { type: "action", key: "again", label: "A new dance" },
    ],
    set(key, value) {
      if (key === "dance") {
        P.dance = value;
        begin(value);
      } else if (key === "again") begin(P.dance);
      else if (key in P) P[key] = value;
    },
    setSound() {},
    dispose: g.dispose,
  };
}
