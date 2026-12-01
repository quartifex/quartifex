// Morphe: the markings of animals, grown. Two chemicals spread and react (Turing's idea, in the
// Gray-Scott form); a small change in two numbers turns spots into stripes. WebGL 2.
import { setup } from "../gl.js";

const STEP_FS = `#version 300 es
precision highp float;
in vec2 vUv; out vec4 o;
uniform sampler2D uS;
uniform vec2 uPx;
uniform float uF, uK, uSeed;
uniform vec3 uBrush;
uniform float uAspect;
float hash(vec2 p){ p = fract(p*vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x*p.y); }
void main(){
  if (uSeed > 0.5){
    vec2 cell = floor(vUv * vec2(uAspect, 1.0) * 26.0);
    float on = step(0.82, hash(cell + uSeed));
    vec2 f = fract(vUv * vec2(uAspect, 1.0) * 26.0) - 0.5;
    float v = on * step(length(f), 0.28);
    o = vec4(1.0 - v*0.5, v*0.5 + 0.02*hash(vUv*91.0 + uSeed), 0.0, 1.0);
    return;
  }
  vec2 s = texture(uS, vUv).rg;
  vec2 lap = -s;
  lap += 0.2*(texture(uS, vUv + vec2(uPx.x, 0.0)).rg + texture(uS, vUv - vec2(uPx.x, 0.0)).rg + texture(uS, vUv + vec2(0.0, uPx.y)).rg + texture(uS, vUv - vec2(0.0, uPx.y)).rg);
  lap += 0.05*(texture(uS, vUv + uPx).rg + texture(uS, vUv - uPx).rg + texture(uS, vUv + vec2(uPx.x, -uPx.y)).rg + texture(uS, vUv + vec2(-uPx.x, uPx.y)).rg);
  float u = s.r, v = s.g, r = u*v*v;
  u += 1.0*lap.r - r + uF*(1.0 - u);
  v += 0.5*lap.g + r - (uF + uK)*v;
  float d = length((vUv - uBrush.xy) * vec2(uAspect, 1.0));
  v += uBrush.z * smoothstep(0.03, 0.0, d);
  o = vec4(clamp(u, 0.0, 1.0), clamp(v, 0.0, 1.0), 0.0, 1.0);
}`;
const SHOW_FS = `#version 300 es
precision highp float;
in vec2 vUv; out vec4 o;
uniform sampler2D uS;
uniform vec2 uPx;
uniform vec3 uA, uB;
float hash(vec2 p){ p = fract(p*vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x*p.y); }
void main(){
  float v = texture(uS, vUv).g;
  float vx = texture(uS, vUv + vec2(uPx.x, 0.0)).g - texture(uS, vUv - vec2(uPx.x, 0.0)).g;
  float vy = texture(uS, vUv + vec2(0.0, uPx.y)).g - texture(uS, vUv - vec2(0.0, uPx.y)).g;
  float t = smoothstep(0.12, 0.3, v);
  vec3 n = normalize(vec3(-vx*3.0, -vy*3.0, 1.0));
  float light = 0.72 + 0.4*dot(n, normalize(vec3(-0.5, 0.6, 0.6)));
  // short hairs lying one way
  float fur = 0.94 + 0.12*hash(floor(gl_FragCoord.xy*vec2(0.35, 1.0)));
  vec3 col = mix(uA, uB, t) * light * fur;
  vec2 c = vUv - 0.5;
  col *= 1.0 - 0.5*dot(c, c);
  o = vec4(col, 1.0);
}`;

// feed, kill, ground colour, marking colour
const ANIMALS = {
  Leopard: [0.0367, 0.0649, [0.86, 0.62, 0.3], [0.09, 0.05, 0.03]],
  Zebra: [0.037, 0.06, [0.93, 0.91, 0.86], [0.05, 0.05, 0.06]],
  Giraffe: [0.029, 0.057, [0.5, 0.27, 0.11], [0.93, 0.83, 0.62]],
  "Brain coral": [0.0545, 0.062, [0.07, 0.25, 0.27], [0.95, 0.5, 0.42]],
  Pufferfish: [0.078, 0.061, [0.1, 0.13, 0.2], [0.9, 0.85, 0.55]],
};

export function createMorphe(canvas, options) {
  const g = setup(canvas, { float: true });
  const { pointer } = g;
  const step = g.program(STEP_FS);
  const show = g.program(SHOW_FS);
  const P = { animal: "Leopard", feed: 0.0367, kill: 0.0649, speed: 14 };
  let state = null;
  let aspect = 1;
  let seed = 1;
  let grown = 0;
  let shown = "";
  canvas.style.cursor = "crosshair";
  g.loop(
    () => {
      const px = [1 / state.read.w, 1 / state.read.h];
      const brush = [pointer.x, pointer.y, pointer.down ? 0.5 : 0];
      const steps = options.reducedMotion ? 2 : Math.round(P.speed);
      for (let i = 0; i < steps; i++) {
        g.into(state.write);
        step.use({
          uS: state.read.tex,
          uPx: px,
          uF: P.feed,
          uK: P.kill,
          uSeed: seed,
          uBrush: brush,
          uAspect: aspect,
        });
        g.quad();
        state.swap();
        if (seed) grown = 0;
        seed = 0;
        grown++;
      }
      const a = ANIMALS[P.animal];
      g.into(null);
      show.use({ uS: state.read.tex, uPx: px, uA: a[2], uB: a[3] });
      g.quad();
      const text = `${P.animal.toLowerCase()}\n${(Math.floor(grown / 100) * 100).toLocaleString("en-GB")} steps grown`;
      if (text !== shown) {
        shown = text;
        options.onReadout(text);
      }
    },
    (w, h) => {
      aspect = w / h;
      const H = 300;
      state = g.pair(Math.min(1000, Math.round(H * aspect)), H, "32f", true);
      seed = 1 + Math.random() * 50;
    },
  );
  return {
    controls: [
      {
        type: "select",
        key: "animal",
        label: "Animal",
        options: Object.keys(ANIMALS),
        value: P.animal,
      },
      {
        type: "range",
        key: "feed",
        label: "Feed",
        min: 0.01,
        max: 0.09,
        step: 0.0001,
        value: P.feed,
      },
      {
        type: "range",
        key: "kill",
        label: "Kill",
        min: 0.045,
        max: 0.07,
        step: 0.0001,
        value: P.kill,
      },
      { type: "range", key: "speed", label: "Growth speed", min: 1, max: 30, step: 1, value: 14 },
      { type: "action", key: "regrow", label: "Shave and regrow" },
    ],
    set(key, value) {
      if (key === "animal") {
        P.animal = value;
        P.feed = ANIMALS[value][0];
        P.kill = ANIMALS[value][1];
        options.onValues?.({ feed: P.feed, kill: P.kill });
        seed = 1 + Math.random() * 50;
      } else if (key === "regrow") seed = 1 + Math.random() * 50;
      else if (key in P) P[key] = value;
    },
    setSound() {},
    dispose: g.dispose,
  };
}
