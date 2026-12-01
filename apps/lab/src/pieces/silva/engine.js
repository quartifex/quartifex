// Silva: a forest seen from above. It seeds itself and thickens; lightning or a match sets it
// alight; the ash feeds what grows next. WebGL 2; every tree is a cell in a grid on the GPU.
import { setup } from "../gl.js";

const STEP_FS = `#version 300 es
precision highp float;
in vec2 vUv; out vec4 o;
uniform sampler2D uS;
uniform vec2 uPx;
uniform float uTime, uGrow, uDamp, uWind, uInit, uAspect;
uniform vec3 uMatch;
float hash(vec2 p){ p = fract(p*vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x*p.y); }
void main(){
  vec2 id = floor(gl_FragCoord.xy);
  if (uInit > 0.5){
    float r = hash(id + uInit);
    o = vec4(r < 0.5 ? hash(id*1.3 + uInit) : 0.0, 0.0, 0.0, 1.0);
    return;
  }
  vec4 s = texture(uS, vUv);
  float tree = s.r, fire = s.g, ash = s.b;
  float rnd = hash(id + uTime), rnd2 = hash(id*1.7 - uTime);
  vec2 w = vec2(cos(uWind), sin(uWind));
  float heat = 0.0, seed = 0.0;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++){
    if (x == 0 && y == 0) continue;
    vec4 n = texture(uS, vUv + vec2(x, y)*uPx);
    // fire leans downwind
    heat += n.g * (1.0 + 1.6*dot(normalize(vec2(x, y)), -w));
    seed += step(0.5, n.r);
  }
  if (fire > 0.0){
    fire -= 0.012 + 0.02*rnd;
    tree = max(tree - 0.03, 0.0);
    if (fire <= 0.0){ fire = 0.0; tree = 0.0; ash = 1.0; }
  } else if (tree > 0.12){
    float p = max(heat, 0.0)*0.05*tree*(1.0 - uDamp*0.85);
    if (rnd < p) fire = 1.0;
    tree = min(1.0, tree + uGrow*0.0006*(0.4 + rnd2));
  } else if (tree > 0.0){
    tree += uGrow*0.0006*(0.4 + rnd2);
  } else {
    float p = uGrow*(0.00003 + seed*0.0004 + ash*0.0008);
    if (rnd < p) tree = 0.02;
  }
  ash = max(ash - 0.0015*uGrow, 0.0);
  float d = length((vUv - uMatch.xy)*vec2(uAspect, 1.0));
  if (uMatch.z > 0.5 && d < 0.012 && tree > 0.05) fire = 1.0;
  o = vec4(tree, fire, ash, 1.0);
}`;
const SHOW_FS = `#version 300 es
precision highp float;
in vec2 vUv; out vec4 o;
uniform sampler2D uS;
uniform vec2 uGrid;
uniform float uTime, uSeason;
float hash(vec2 p){ p = fract(p*vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x*p.y); }
void main(){
  vec2 g = vUv*uGrid;
  vec3 soil = mix(vec3(0.16, 0.12, 0.08), vec3(0.22, 0.2, 0.1), hash(floor(g*0.5)));
  vec3 col = soil;
  float glow = 0.0;
  // each crown may overhang its neighbours, so look at the cells around
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++){
    vec2 c = floor(g) + vec2(x, y);
    vec4 s = texelFetch(uS, ivec2(c), 0);
    vec2 jit = vec2(hash(c), hash(c + 9.0)) - 0.5;
    vec2 q = g - (c + 0.5 + jit*0.5);
    float r = length(q);
    col = mix(col, vec3(0.3, 0.29, 0.28)*(0.4 + 0.6*hash(c + 3.0)), s.b*0.75*smoothstep(0.8, 0.2, r)*step(float(x*x + y*y), 0.5));
    float rad = 0.25 + s.r*0.62;
    if (s.r > 0.0 && r < rad){
      float k = r/rad;
      vec3 young = vec3(0.5, 0.72, 0.25), old = mix(vec3(0.07, 0.3, 0.12), vec3(0.16, 0.36, 0.1), hash(c + 5.0));
      vec3 autumn = mix(vec3(0.85, 0.45, 0.1), vec3(0.6, 0.15, 0.08), hash(c + 6.0));
      vec3 leaf = mix(young, mix(old, autumn, uSeason*step(0.3, hash(c + 7.0))), smoothstep(0.1, 0.7, s.r));
      float lit = 0.62 + 0.5*(1.0 - k)*(0.6 + 0.4*dot(normalize(q + 0.001), vec2(-0.7, 0.7)));
      vec3 crown = leaf*lit;
      if (s.g > 0.0){
        float fl = 0.6 + 0.4*sin(uTime*18.0 + hash(c)*40.0);
        crown = mix(vec3(1.0, 0.25, 0.02), vec3(1.0, 0.85, 0.3), (1.0 - k)*fl)*1.5;
      }
      col = crown;
    }
    glow += s.g*exp(-r*r*0.9);
  }
  col += vec3(1.0, 0.4, 0.08)*glow*0.35;
  vec2 v = vUv - 0.5;
  col *= 1.0 - 0.5*dot(v, v);
  o = vec4(col, 1.0);
}`;

export function createSilva(canvas, options) {
  const g = setup(canvas, { float: true });
  const { pointer } = g;
  const step = g.program(STEP_FS);
  const show = g.program(SHOW_FS);
  const P = { grow: 1, damp: 0.3, wind: 0.4, lightning: true, season: 0 };
  let state = null;
  let aspect = 1;
  let init = 1;
  let t = 0;
  let nextStrike = 2;
  let fires = 0;
  let shown = "";
  canvas.style.cursor = "crosshair";
  g.loop(
    (dt) => {
      t += dt;
      const match = [pointer.x, pointer.y, pointer.down ? 1 : 0];
      if (P.lightning && t > nextStrike && !pointer.down) {
        nextStrike = t + 3 + Math.random() * 6;
        match[0] = Math.random();
        match[1] = Math.random();
        match[2] = 1;
        fires++;
      }
      if (pointer.down && pointer.moved === 0) fires++;
      const steps = 1;
      for (let i = 0; i < steps; i++) {
        g.into(state.write);
        step.use({
          uS: state.read.tex,
          uPx: [1 / state.read.w, 1 / state.read.h],
          uTime: t + i * 0.37,
          uGrow: P.grow,
          uDamp: P.damp,
          uWind: P.wind,
          uInit: init,
          uAspect: aspect,
          uMatch: match,
        });
        g.quad();
        state.swap();
        init = 0;
      }
      g.into(null);
      show.use({
        uS: state.read.tex,
        uGrid: [state.read.w, state.read.h],
        uTime: t,
        uSeason: P.season,
      });
      g.quad();
      const text = `${(state.read.w * state.read.h).toLocaleString("en-GB")} plots of ground\nclick to strike a match`;
      if (text !== shown) {
        shown = text;
        options.onReadout(text);
      }
    },
    (w, h) => {
      aspect = w / h;
      const H = 72;
      state = g.pair(Math.round(H * aspect), H, "32f", false);
      init = 1 + Math.random() * 30;
    },
  );
  return {
    controls: [
      { type: "range", key: "grow", label: "Growth", min: 0.2, max: 5, step: 0.01, value: 1 },
      { type: "range", key: "damp", label: "Damp", min: 0, max: 1, step: 0.01, value: 0.3 },
      {
        type: "range",
        key: "wind",
        label: "Wind direction",
        min: 0,
        max: 6.28,
        step: 0.01,
        value: 0.4,
      },
      { type: "range", key: "season", label: "Autumn", min: 0, max: 1, step: 0.01, value: 0 },
      { type: "toggle", key: "lightning", label: "Lightning", value: true },
      { type: "action", key: "clear", label: "Begin from bare ground" },
    ],
    set(key, value) {
      if (key === "clear") init = 1 + Math.random() * 30;
      else if (key in P) P[key] = value;
    },
    setSound() {},
    dispose: g.dispose,
  };
}
