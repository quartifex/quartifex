// Unda: a ripple tank. Waves spread from points, pass through slits and round stones, and where
// two meet they add or cancel. WebGL 2; the wave equation is stepped on a grid on the GPU.
import { setup } from "../gl.js";

const COMMON = `
uniform float uScene, uAspect;
float wall(vec2 uv){
  if (uScene < 0.5) return 0.0;
  float bar = step(abs(uv.x - 0.36), 0.007);
  if (uScene < 1.5) return bar * (1.0 - step(abs(abs(uv.y - 0.5) - 0.075), 0.02));
  if (uScene < 2.5) return bar * (1.0 - step(abs(uv.y - 0.5), 0.028));
  vec2 q = vec2(uv.x*uAspect, uv.y);
  float d = min(min(length(q - vec2(0.56*uAspect, 0.36)) - 0.07, length(q - vec2(0.42*uAspect, 0.7)) - 0.05),
                length(q - vec2(0.74*uAspect, 0.66)) - 0.035);
  return step(d, 0.0);
}`;
const STEP_FS = `#version 300 es
precision highp float;
in vec2 vUv; out vec4 o;
uniform sampler2D uS;
uniform vec2 uPx;
uniform float uDamp, uTime, uFreq, uClear;
uniform float uSrc[24];
uniform vec3 uDrop;
${COMMON}
float H(vec2 uv){ return wall(uv) > 0.5 ? 0.0 : texture(uS, uv).r; }
void main(){
  vec4 s = texture(uS, vUv);
  float h = s.r, v = s.g;
  float lap = H(vUv + vec2(uPx.x, 0.0)) + H(vUv - vec2(uPx.x, 0.0)) + H(vUv + vec2(0.0, uPx.y)) + H(vUv - vec2(0.0, uPx.y)) - 4.0*h;
  v = (v + 0.28*lap) * uDamp;
  h += v;
  vec2 asp = vec2(uAspect, 1.0);
  for (int i = 0; i < 6; i++){
    if (uSrc[i*4 + 2] > 0.5){
      float d = length((vUv - vec2(uSrc[i*4], uSrc[i*4 + 1])) * asp);
      h = mix(h, 0.55*sin(uTime*uFreq + uSrc[i*4 + 3]), smoothstep(0.012, 0.004, d));
    }
  }
  float dd = length((vUv - uDrop.xy) * asp);
  h += uDrop.z * exp(-dd*dd*5000.0);
  // the edges of the tank soak the waves up
  vec2 e = min(vUv, 1.0 - vUv);
  float soak = smoothstep(0.0, 0.05, min(e.x, e.y));
  h *= mix(0.9, 1.0, soak); v *= mix(0.9, 1.0, soak);
  if (wall(vUv) > 0.5 || uClear > 0.5) { h = 0.0; v = 0.0; }
  o = vec4(h, v, 0.0, 1.0);
}`;
const SHOW_FS = `#version 300 es
precision highp float;
in vec2 vUv; out vec4 o;
uniform sampler2D uS;
uniform vec2 uPx;
uniform float uPalette, uTime, uFreq;
uniform float uSrc[24];
${COMMON}
void main(){
  float h = texture(uS, vUv).r;
  float hx = texture(uS, vUv + vec2(uPx.x, 0.0)).r - texture(uS, vUv - vec2(uPx.x, 0.0)).r;
  float hy = texture(uS, vUv + vec2(0.0, uPx.y)).r - texture(uS, vUv - vec2(0.0, uPx.y)).r;
  vec3 n = normalize(vec3(-hx*5.0, -hy*5.0, 1.0));
  vec3 l = normalize(vec3(-0.4, 0.5, 0.75));
  float spec = pow(max(dot(n, normalize(l + vec3(0.0, 0.0, 1.0))), 0.0), 60.0);
  float diff = dot(n, l);
  vec3 deep = uPalette < 0.5 ? vec3(0.008, 0.045, 0.085) : uPalette < 1.5 ? vec3(0.03, 0.03, 0.035) : vec3(0.06, 0.02, 0.07);
  vec3 crest = uPalette < 0.5 ? vec3(0.2, 0.75, 0.95) : uPalette < 1.5 ? vec3(0.95, 0.95, 0.92) : vec3(1.0, 0.55, 0.3);
  vec3 col = deep + crest*(clamp(h*3.2, 0.0, 1.0)*0.85 + max(diff - 0.75, 0.0)*1.2);
  col *= 1.0 - clamp(-h*2.4, 0.0, 0.75);
  col += spec*vec3(1.0);
  if (wall(vUv) > 0.5) col = vec3(0.62, 0.64, 0.66) * (0.8 + 0.2*vUv.y);
  vec2 asp = vec2(uAspect, 1.0);
  for (int i = 0; i < 6; i++){
    if (uSrc[i*4 + 2] > 0.5){
      float d = length((vUv - vec2(uSrc[i*4], uSrc[i*4 + 1])) * asp);
      col += crest * smoothstep(0.012, 0.0, d) * (1.2 + 0.5*sin(uTime*uFreq + uSrc[i*4 + 3]));
    }
  }
  o = vec4(pow(col, vec3(0.9)), 1.0);
}`;

const SCENES = ["Two sources", "Double slit", "Single slit", "Stones"];
const START = [
  [
    [0.38, 0.5, 0],
    [0.62, 0.5, 0],
  ],
  [[0.14, 0.5, 0]],
  [[0.14, 0.5, 0]],
  [[0.12, 0.5, 0]],
];
const PALETTES = ["Water", "Ink", "Dusk"];

export function createUnda(canvas, options) {
  const g = setup(canvas, { float: true });
  const { pointer } = g;
  const step = g.program(STEP_FS);
  const show = g.program(SHOW_FS);
  const P = { scene: 1, freq: 9, calm: 0.5, rain: false, palette: 0 };
  let state = null;
  let aspect = 1;
  let clear = 0;
  let sources = START[P.scene].map((s) => [...s]);
  const drop = [0, 0, 0];
  let t = 0;
  let rainAt = 0;
  const packed = new Float32Array(24);
  function pack() {
    packed.fill(0);
    sources.forEach((s, i) => {
      packed[i * 4] = s[0];
      packed[i * 4 + 1] = s[1];
      packed[i * 4 + 2] = 1;
      packed[i * 4 + 3] = s[2];
    });
    options.onReadout(
      `${sources.length} ${sources.length === 1 ? "source" : "sources"}\nclick to add one`,
    );
  }
  pack();
  pointer.onUp = () => {
    if (pointer.moved < 0.01) {
      sources.push([pointer.x, pointer.y, 0]);
      if (sources.length > 6) sources.shift();
      pack();
    }
  };
  canvas.style.cursor = "crosshair";
  g.loop(
    () => {
      const steps = options.reducedMotion ? 1 : 4;
      if (P.rain && t > rainAt) {
        rainAt = t + 0.15 + Math.random() * 0.5;
        drop[0] = Math.random();
        drop[1] = Math.random();
        drop[2] = 0.5;
      } else if (pointer.down && pointer.moved > 0.01) {
        drop[0] = pointer.x;
        drop[1] = pointer.y;
        drop[2] = 0.25;
      }
      const px = [1 / state.read.w, 1 / state.read.h];
      for (let i = 0; i < steps; i++) {
        t += 0.0148; // a fixed beat per step, so the wavelength does not depend on the frame rate
        g.into(state.write);
        step.use({
          uS: state.read.tex,
          uPx: px,
          uDamp: 1 - 0.0005 - P.calm * 0.004,
          uTime: t,
          uFreq: P.freq,
          uClear: clear,
          uSrc: packed,
          uDrop: drop,
          uScene: P.scene,
          uAspect: aspect,
        });
        g.quad();
        state.swap();
        drop[2] = 0;
        clear = 0;
      }
      g.into(null);
      show.use({
        uS: state.read.tex,
        uPx: px,
        uPalette: P.palette,
        uTime: t,
        uFreq: P.freq,
        uSrc: packed,
        uScene: P.scene,
        uAspect: aspect,
      });
      g.quad();
    },
    (w, h) => {
      aspect = w / h;
      const H = 400;
      state = g.pair(Math.min(1200, Math.round(H * aspect)), H, "32f", true);
    },
  );
  return {
    controls: [
      { type: "select", key: "scene", label: "Tank", options: SCENES, value: SCENES[P.scene] },
      { type: "select", key: "palette", label: "Colour", options: PALETTES, value: "Water" },
      { type: "range", key: "freq", label: "Pitch", min: 3, max: 20, step: 0.1, value: 9 },
      { type: "range", key: "calm", label: "Calm", min: 0, max: 1, step: 0.01, value: 0.5 },
      { type: "toggle", key: "rain", label: "Rain", value: false },
      { type: "action", key: "still", label: "Still the water" },
      { type: "action", key: "clear", label: "Remove sources" },
    ],
    set(key, value) {
      if (key === "scene") {
        P.scene = SCENES.indexOf(value);
        sources = START[P.scene].map((s) => [...s]);
        clear = 1;
        pack();
      } else if (key === "palette") P.palette = PALETTES.indexOf(value);
      else if (key === "still") clear = 1;
      else if (key === "clear") {
        sources = [];
        pack();
      } else if (key in P) P[key] = value;
    },
    setSound() {},
    dispose: g.dispose,
  };
}
