// Physarum: slime mould. A quarter of a million particles each follow the scent the others leave,
// and between them they draw the shortest roads between crumbs of food. WebGL 2.
import { setup } from "../gl.js";

const AGENT_FS = `#version 300 es
precision highp float;
out vec4 o;
uniform sampler2D uA, uT;
uniform float uSA, uSD, uRA, uStep, uTime, uAspect, uInit;
float hash(vec2 p){ p = fract(p*vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x*p.y); }
void main(){
  vec2 id = gl_FragCoord.xy;
  if (uInit > 0.5){
    // a ring, facing inward: it blooms from the middle
    float a = hash(id + uInit)*6.2831853, r = sqrt(hash(id*1.7 + uInit))*0.22;
    o = vec4(0.5 + cos(a)*r/uAspect, 0.5 + sin(a)*r, a + 3.14159, hash(id*3.1));
    return;
  }
  vec4 a = texelFetch(uA, ivec2(id), 0);
  vec2 p = a.xy; float ang = a.z;
  vec2 asp = vec2(1.0/uAspect, 1.0);
  float f = texture(uT, p + vec2(cos(ang), sin(ang))*asp*uSD).r;
  float l = texture(uT, p + vec2(cos(ang + uSA), sin(ang + uSA))*asp*uSD).r;
  float r = texture(uT, p + vec2(cos(ang - uSA), sin(ang - uSA))*asp*uSD).r;
  float rnd = hash(p*913.0 + uTime + a.w);
  // now and then one lets go and lands somewhere new, so the network keeps exploring
  if (hash(p*517.0 - uTime*1.3 + a.w) < 0.0008){
    o = vec4(hash(id + uTime), hash(id*1.3 - uTime), rnd*6.2831853, a.w);
    return;
  }
  if (f > l && f > r) {}
  else if (f < l && f < r) ang += (rnd - 0.5)*2.0*uRA;
  else if (l > r) ang += uRA;
  else if (r > l) ang -= uRA;
  ang += (rnd - 0.5)*0.3;
  p = fract(p + vec2(cos(ang), sin(ang))*asp*uStep);
  o = vec4(p, ang, a.w);
}`;
const TRAIL_FS = `#version 300 es
precision highp float;
in vec2 vUv; out vec4 o;
uniform sampler2D uT;
uniform vec2 uPx;
uniform float uDecay, uAspect, uClear;
uniform float uFood[24];
uniform vec3 uBrush;
void main(){
  float s = 0.0;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) s += texture(uT, vUv + vec2(x, y)*uPx).r;
  float v = s/9.0*uDecay;
  vec2 asp = vec2(uAspect, 1.0);
  for (int i = 0; i < 12; i++){
    vec2 fp = vec2(uFood[i*2], uFood[i*2 + 1]);
    if (fp.x >= 0.0){ float d = length((vUv - fp)*asp); v += 0.07*exp(-d*d*2500.0); }
  }
  float bd = length((vUv - uBrush.xy)*asp);
  v += uBrush.z*exp(-bd*bd*1500.0);
  o = vec4(uClear > 0.5 ? 0.0 : min(v, 1.6), 0.0, 0.0, 1.0);
}`;
const DOT_VS = `#version 300 es
precision highp float;
uniform sampler2D uA;
uniform float uN;
void main(){
  ivec2 id = ivec2(gl_VertexID % int(uN), gl_VertexID / int(uN));
  vec2 p = texelFetch(uA, id, 0).xy;
  gl_Position = vec4(p*2.0 - 1.0, 0.0, 1.0);
  gl_PointSize = 1.0;
}`;
const DOT_FS = `#version 300 es
precision highp float;
uniform float uDep;
out vec4 o;
void main(){ o = vec4(uDep, 0.0, 0.0, 0.0); }`;
const SHOW_FS = `#version 300 es
precision highp float;
in vec2 vUv; out vec4 o;
uniform sampler2D uT;
uniform float uPalette, uAspect;
uniform float uFood[24];
void main(){
  float v = texture(uT, vUv).r;
  float t = 1.0 - exp(-v*2.4);
  vec3 lo = uPalette < 0.5 ? vec3(0.45, 0.2, 0.0) : uPalette < 1.5 ? vec3(0.1, 0.1, 0.5) : vec3(0.25, 0.22, 0.2);
  vec3 hi = uPalette < 0.5 ? vec3(1.0, 0.9, 0.25) : uPalette < 1.5 ? vec3(0.3, 1.0, 0.9) : vec3(1.0, 0.97, 0.9);
  vec3 col = mix(lo*t*1.4, hi, t*t) * smoothstep(0.0, 0.25, t);
  col += vec3(0.012, 0.012, 0.016);
  vec2 asp = vec2(uAspect, 1.0);
  for (int i = 0; i < 12; i++){
    vec2 fp = vec2(uFood[i*2], uFood[i*2 + 1]);
    if (fp.x >= 0.0){ float d = length((vUv - fp)*asp); col += vec3(1.0)*smoothstep(0.008, 0.004, d) + hi*0.25*exp(-d*d*900.0); }
  }
  vec2 c = vUv - 0.5;
  col *= 1.0 - 0.6*dot(c, c);
  o = vec4(col, 1.0);
}`;

const PALETTES = ["Slime", "Vein", "Bone"];

export function createPhysarum(canvas, options) {
  const g = setup(canvas, { float: true });
  const { gl, pointer } = g;
  const small = Math.min(innerWidth, innerHeight) < 700;
  const N = small ? 256 : 512;
  const agentStep = g.program(AGENT_FS);
  const trailStep = g.program(TRAIL_FS);
  const dots = g.program(DOT_FS, DOT_VS);
  const show = g.program(SHOW_FS);
  const agents = g.pair(N, N, "32f", false);
  const P = { angle: 0.55, reach: 1, turn: 0.45, fade: 0.5, palette: 0, speed: 1 };
  let trail = null;
  let aspect = 1;
  let init = 1;
  let clear = 0;
  let t = 0;
  const food = new Float32Array(24).fill(-1);
  let crumbs = [];
  function pack() {
    food.fill(-1);
    crumbs.forEach((c, i) => {
      food[i * 2] = c[0];
      food[i * 2 + 1] = c[1];
    });
    options.onReadout(
      `${(N * N).toLocaleString("en-GB")} particles\n${crumbs.length} ${crumbs.length === 1 ? "crumb" : "crumbs"} of food`,
    );
  }
  function scatterCrumbs() {
    crumbs = [];
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2 + Math.random() * 0.5;
      const r = 0.2 + Math.random() * 0.2;
      crumbs.push([0.5 + (Math.cos(a) * r) / Math.max(aspect, 1), 0.5 + Math.sin(a) * r]);
    }
    pack();
  }
  pointer.onUp = () => {
    if (pointer.moved < 0.01) {
      crumbs.push([pointer.x, pointer.y]);
      if (crumbs.length > 12) crumbs.shift();
      pack();
    }
  };
  canvas.style.cursor = "crosshair";
  g.loop(
    (dt) => {
      const steps = options.reducedMotion ? 1 : Math.max(1, Math.round(P.speed * 2));
      for (let i = 0; i < steps; i++) {
        t += dt;
        gl.disable(gl.BLEND);
        g.into(agents.write);
        agentStep.use({
          uA: agents.read.tex,
          uT: trail.read.tex,
          uSA: P.angle,
          uSD: 0.012 * P.reach,
          uRA: P.turn,
          uStep: 0.0011,
          uTime: t,
          uAspect: aspect,
          uInit: init,
        });
        g.quad();
        agents.swap();
        init = 0;
        g.into(trail.write);
        trailStep.use({
          uT: trail.read.tex,
          uPx: [1 / trail.read.w, 1 / trail.read.h],
          uDecay: 0.99 - P.fade * 0.12,
          uAspect: aspect,
          uClear: clear,
          uFood: food,
          uBrush: [pointer.x, pointer.y, pointer.down && pointer.moved > 0.01 ? 0.6 : 0],
        });
        g.quad();
        clear = 0;
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.ONE, gl.ONE);
        dots.use({ uA: agents.read.tex, uN: N, uDep: small ? 0.16 : 0.05 });
        gl.drawArrays(gl.POINTS, 0, N * N);
        gl.disable(gl.BLEND);
        trail.swap();
      }
      g.into(null);
      show.use({ uT: trail.read.tex, uPalette: P.palette, uAspect: aspect, uFood: food });
      g.quad();
    },
    (w, h) => {
      aspect = w / h;
      const H = small ? 420 : 640;
      trail = g.pair(Math.min(1800, Math.round(H * aspect)), H, "16f", true);
      init = 1 + Math.random() * 20;
      if (crumbs.length === 0) scatterCrumbs();
    },
  );
  return {
    controls: [
      { type: "select", key: "palette", label: "Colour", options: PALETTES, value: "Slime" },
      {
        type: "range",
        key: "angle",
        label: "Feeler spread",
        min: 0.15,
        max: 1.4,
        step: 0.01,
        value: 0.55,
      },
      {
        type: "range",
        key: "reach",
        label: "Feeler reach",
        min: 0.3,
        max: 3,
        step: 0.01,
        value: 1,
      },
      {
        type: "range",
        key: "turn",
        label: "Turning",
        min: 0.05,
        max: 1.2,
        step: 0.01,
        value: 0.45,
      },
      { type: "range", key: "fade", label: "Scent fades", min: 0, max: 1, step: 0.01, value: 0.5 },
      { type: "range", key: "speed", label: "Speed", min: 0.5, max: 3, step: 0.5, value: 1 },
      { type: "action", key: "again", label: "Begin again" },
      { type: "action", key: "crumbs", label: "New crumbs" },
      { type: "action", key: "sweep", label: "Sweep the crumbs away" },
    ],
    set(key, value) {
      if (key === "palette") P.palette = PALETTES.indexOf(value);
      else if (key === "again") {
        init = 1 + Math.random() * 20;
        clear = 1;
      } else if (key === "crumbs") scatterCrumbs();
      else if (key === "sweep") {
        crumbs = [];
        pack();
      } else if (key in P) P[key] = value;
    },
    setSound() {},
    dispose: g.dispose,
  };
}
