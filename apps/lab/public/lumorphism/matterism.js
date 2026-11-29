/*!
 * Matterism kit: one script turns marked elements into poured, glowing material.
 *
 *   <script src="matterism.js" data-material="glow" data-room="light" data-surface="table"></script>
 *   <button data-matter>Pour me</button>
 *   <h1 data-matter-text>Poured from light</h1>
 *
 * Self-hosted. No dependencies. WebGL2, with a plain CSS fallback.
 */
(() => {
"use strict";
if (window.Matterism || window.Lumorphism) return;
const MAXB = 48, MAXT = 6, MAXR = 24, PAD = 40;
const POUR = "[data-matter],[data-lum],.gel", TEXT = "[data-matter-text],[data-lum-text],.geltext";
const HUES = { clay: [0.96, 0.5, 0.34], ice: [0.42, 0.6, 1.0], neon: [0.1, 0.75, 1.0], acid: [0.5, 1.0, 0.25], rose: [1.0, 0.32, 0.62], amber: [1.0, 0.58, 0.14] };
const HUE_LIST = Object.values(HUES);
const PIGS = { black: [0.02, 0.02, 0.028], red: [0.78, 0.05, 0.16], violet: [0.34, 0.08, 0.78], clear: [0.97, 0.98, 0.99] };
const PIG_LIST = Object.values(PIGS);
const SURFACES = ["table", "gradient", "flow", "depth", "ripple"];
const sigOf = (c) => c.map((v) => -Math.log(Math.max(v, 0.004)) * 4.2);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;

// one model, many materials: each is a set of dials on the same substance.
// state runs from gas (0) through liquid (about .4) and gel (.65) to solid (1)
const M0 = { gain: 0, dens: 1, refr: 1.2, metal: 0, milk: 0, state: 0.4, rough: 0, spec: 1, tint: 0.2 };
const MATS = {
  smoke:   { ...M0, name: "Smoke",        group: "Gas",    dens: 0.35, refr: 0, milk: 0.5, state: 0.04, rough: 1, spec: 0, tint: 0.05 },
  plasma:  { ...M0, name: "Neon gas",     group: "Gas",    gain: 1.3, dens: 0.18, refr: 0, state: 0.08, rough: 1, spec: 0 },
  glow:    { ...M0, name: "Glow gel",     group: "Liquid", gain: 1, refr: 1.1, state: 0.5 },
  liquid:  { ...M0, name: "Liquid",       group: "Liquid", refr: 1.4 },
  clear:   { ...M0, name: "Clear water",  group: "Liquid", dens: 0.03, refr: 3.4, state: 0.35 },
  syrup:   { ...M0, name: "Tinted syrup", group: "Liquid", dens: 0.3, refr: 2.4, state: 0.55 },
  milk:    { ...M0, name: "Milk",         group: "Liquid", dens: 0.6, refr: 0.8, milk: 0.88, state: 0.38, spec: 0.8, tint: 0.12 },
  mercury: { ...M0, name: "Mercury",      group: "Liquid", refr: 0, metal: 1, state: 0.35 },
  jelly:   { ...M0, name: "Jelly",        group: "Gel",    dens: 0.35, refr: 1.7, milk: 0.12, state: 0.66, rough: 0.12 },
  glass:   { ...M0, name: "Glass",        group: "Solid",  dens: 0.02, refr: 3, state: 1, spec: 1.35 },
  plastic: { ...M0, name: "Plastic",      group: "Solid",  refr: 0, milk: 1, state: 1, rough: 0.22, spec: 0.9, tint: 0.88 },
  rubber:  { ...M0, name: "Rubber",       group: "Solid",  refr: 0, milk: 1, state: 0.95, rough: 0.85, spec: 0.25, tint: 0.75 },
  ceramic: { ...M0, name: "Ceramic",      group: "Solid",  refr: 0, milk: 1, state: 1, rough: 0.06, spec: 1.1, tint: 0.08 },
  chrome:  { ...M0, name: "Chrome",       group: "Solid",  refr: 0, metal: 1, state: 1, rough: 0, spec: 1, tint: 0 },
};
const DIALS = Object.keys(M0);

/* ---------- settings: from the script tag, then from set() ---------- */
const me = document.currentScript;
const opt = (k, d) => (me && me.dataset[k] !== undefined && me.dataset[k] !== "" ? me.dataset[k] : d);
const S = {
  acc: [0.96, 0.5, 0.34], amb: 1, ambTo: 1, bg: 0, visc: 0.7, pig: 0, glow: 1, mat: "glow", over: 7, bounce: 0.3, bounceAuto: true,
  haze: 0, hazeTo: 0, warm: 0, warmTo: 0, wet: 0, wetTo: 0, clicks: true,
};

function hueRGB(h) {
  const f = (n) => { const k = (n + h / 30) % 12; return 0.62 - 0.5 * Math.max(-1, Math.min(k - 3, 9 - k, 1)); };
  return [f(0), f(8), f(4)].map((v) => clamp((v - 0.12) / 0.88, 0, 1));
}
function parseColor(v) {
  if (v == null || v === "" || v === "accent") return null;
  if (Array.isArray(v)) return v;
  if (HUES[v]) return HUES[v];
  if (/^\d+$/.test(v) && +v < HUE_LIST.length) return HUE_LIST[+v];
  if (/^#?[0-9a-f]{6}$/i.test(v)) { const h = v.replace("#", ""); return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255); }
  if (!isNaN(+v)) return hueRGB(+v);
  return null;
}

/* ---------- canvas, styles ---------- */
const css = document.createElement("style");
css.textContent = `
canvas[data-matter-canvas]{position:fixed;inset:0;width:100vw;height:100vh;z-index:-1;pointer-events:none;display:block}
:where([data-matter],[data-lum],.gel){background:transparent!important;border-color:transparent!important;box-shadow:none!important;position:relative}
:where([data-matter],[data-lum],.gel).matter-ink-dark{color:#eef2f8}
:where([data-matter],[data-lum],.gel).matter-ink-glow,:where([data-matter],[data-lum],.gel).matter-ink-milk{color:#0c0f15}
:where([data-matter],[data-lum],.gel).matter-ink-page{color:var(--matter-ink)}
html{--matter-ink:#1f1e1d;background:#efece4}html.matter-dark{--matter-ink:#ecebe6;background:#1b1a19}
:where([data-matter-text],[data-lum-text],.geltext){color:transparent!important;caret-color:var(--matter-ink)}
:where([data-matter-text],[data-lum-text],.geltext)::selection{background:rgba(120,170,255,.35)}
html.matter-nogl :where([data-matter],[data-lum],.gel){background:linear-gradient(#26303f,#141a24)!important;color:#eef2f8;box-shadow:inset 0 1px 0 rgba(255,255,255,.22),0 8px 18px rgba(0,0,0,.25)!important}
html.matter-nogl :where([data-matter],[data-lum],.gel).matter-ink-glow{background:radial-gradient(circle at 40% 35%,#eaf6ff,#7cc8ff)!important;color:#0c0f15}
html.matter-nogl :where([data-matter-text],[data-lum-text],.geltext){color:var(--matter-ink)!important}
[data-matter-goo],[data-lum-goo]{touch-action:none;cursor:grab}[data-matter-goo]:active,[data-lum-goo]:active{cursor:grabbing}
`;
document.head.appendChild(css);

let cv = document.querySelector("canvas[data-matter-canvas]");
if (!cv) { cv = document.createElement("canvas"); cv.setAttribute("data-matter-canvas", ""); cv.setAttribute("aria-hidden", "true"); (document.body || document.documentElement).prepend(cv); }
const gl = cv.getContext("webgl2", { antialias: false });
if (!gl) document.documentElement.classList.add("matter-nogl");

const fs = `#version 300 es
precision highp float;
#define MAXB ${MAXB}
#define MAXT ${MAXT}
#define MAXR ${MAXR}
uniform vec2 uRes, uPtr; uniform float uDpr, uTime, uAmb, uVisc, uGlow; uniform int uCount, uTCount, uBg;
uniform vec3 uAcc;
uniform float uHaze, uWarm, uWet; // weather: air quality, low sun, rain
uniform sampler2D uDisp, uDrip; uniform int uDispOn; uniform float uDripN; // gel type: dents and smears, and drips per column
uniform vec4 uA[MAXB]; // centre x, y, half width, half height
uniform vec4 uB[MAXB]; // corner radius, ink share, wobble, layer
uniform vec4 uC[MAXB]; // glow colour, edge boost
uniform float uM[MAXB]; // meniscus width
uniform vec3 uP[MAXB]; // second pigment, as absorption
uniform vec2 uG[MAXB]; // glow strength, spill reach (per pour)
uniform vec4 uQ[MAXB]; // material: pigment density, refraction, metal, milk (per pour)
uniform vec4 uTQ[MAXT]; // the same, for headlines
uniform float uTS[MAXT]; // how far each headline has swelled
uniform vec4 uF[MAXB]; // state (0 gas, .4 liquid, 1 solid), roughness, specular, tint (per pour)
uniform vec4 uTF[MAXT]; // the same, for headlines
uniform sampler2D uAtlas;
uniform vec4 uTR[MAXT]; // text: screen rect (x, y from bottom, w, h)
uniform vec4 uTU[MAXT]; // text: atlas rect (u, v from top, w, h)
uniform vec4 uTB[MAXT]; // text: ink share, layer, edge boost, meniscus
uniform vec4 uTC[MAXT]; // text: glow colour
uniform vec4 uRip[MAXR]; // ripples: x, y, age, strength
out vec4 o;
const float K = 6.;
const vec3 SIGB = vec3(16.4); // jet black

float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
float fbm(vec2 p){ float s = 0., a = .5; for (int i = 0; i < 4; i++){ s += a * noise(p); p = p * 2.03 + 7.1; a *= .5; } return s; }

float sdGel(vec2 p, int i){
  vec4 a = uA[i], b = uB[i];
  vec2 q = p - a.xy;
  float r = min(b.x, min(a.z, a.w));
  vec2 k = abs(q) - a.zw + r;
  float d = length(max(k, 0.)) + min(max(k.x, k.y), 0.) - r;
  if (b.z > .001){ float ang = atan(q.y, q.x); d += b.z * min(a.z, a.w) * (.05 * sin(3. * ang + uTime * 7.) + .03 * sin(5. * ang - uTime * 9.)); }
  float gas = 1. - smoothstep(.05, .3, uF[i].x);
  if (gas > .01){ vec2 w = p / 46. + vec2(uTime * .35, -uTime * .22) + float(i) * 7.3; d += (noise(w) + .5 * noise(w * 2.1) - .75) * gas * min(a.z, a.w) * .55; }
  return d;
}
float sdText(vec2 p, int j){
  if (uDispOn == 1){
    p -= texture(uDisp, p / uRes).rg;
    // a drip: below its anchor the letter's lower part is stretched down to the tip, which ends round
    vec4 dr = texture(uDrip, vec2((p.x / 8. + .5) / uDripN, .5));
    if (dr.x > .3 && dr.y > 0.){
      float ys = uRes.y - p.y, L = dr.x, yA = dr.y, SP = dr.z;
      if (ys > yA - SP){
        float yy = min(ys, yA + L), past = max(0., ys - yA - L);
        float src = yA - SP + (yy - (yA - SP)) * SP / (SP + L);
        p.y += ((yy - src) + past) * (1. - smoothstep(0., 18., past));
      }
    }
  }
  vec4 r = uTR[j];
  vec2 l = (p - r.xy) / r.zw;
  if (l.x < 0. || l.y < 0. || l.x > 1. || l.y > 1.){ vec2 q = abs(p - r.xy - r.zw * .5) - r.zw * .5; return length(max(q, 0.)) + ${PAD}.; }
  vec4 u = uTU[j];
  return texture(uAtlas, vec2(u.x + l.x * u.z, u.y + (1. - l.y) * u.w)).r - uTS[j];
}
float smin(float a, float b, float k){ float h = clamp(.5 + .5 * (b - a) / k, 0., 1.); return mix(b, a, h) - k * h * (1. - h); }

struct Mat { float d; float t; vec3 glow; float rim; float e; vec3 pig; float gain; vec4 q; vec4 f; float z; float crown; vec2 cg; };
// how readily a pour flows into its neighbours: gases and liquids merge, solids stay apart
float mergeK(float st){ return mix(mix(18., 6., smoothstep(0., .35, st)), .35, smoothstep(.72, .92, st)); }
void add(inout Mat m, inout float ws, float di, float t, float z, vec3 g, float rim, float e, vec3 pg, float gn, vec4 q, vec4 f, bool first){
  m.d = first ? di : smin(m.d, di, mergeK(f.x));
  float w = exp(z * 4.) / (1. + exp(di / 2.5));
  ws += w; m.t += w * t; m.glow += w * g; m.rim += w * rim; m.e += w * e; m.pig += w * pg; m.gain += w * gn; m.q += w * q; m.f += w * f; m.z += w * min(z, 2.);
}
Mat field(vec2 p){
  Mat m; m.d = 1e5; m.t = 0.; m.glow = vec3(0.); m.rim = 0.; m.e = 0.; m.pig = vec3(0.); m.gain = 0.; m.q = vec4(0.); m.f = vec4(0.); m.z = 0.; m.crown = 0.; m.cg = vec2(0.);
  float ws = 0.;
  for (int i = 0; i < MAXB; i++){
    if (i >= uCount) break;
    float di = sdGel(p, i);
    float wPrev = ws;
    add(m, ws, di, uB[i].y, uB[i].w, uC[i].rgb, uC[i].a, uM[i], uP[i], uG[i].x, uQ[i], uF[i], i == 0);
    // a solid's face is gently domed, like a pillow, so a mirror or a glaze sweeps across it
    vec2 u = clamp((p - uA[i].xy) / uA[i].zw, -1., 1.);
    float w = ws - wPrev;
    m.crown += w * (1. - u.x * u.x) * (1. - u.y * u.y);
    m.cg += w * vec2(-2. * u.x / uA[i].z * (1. - u.y * u.y), -2. * u.y / uA[i].w * (1. - u.x * u.x));
  }
  for (int j = 0; j < MAXT; j++){ if (j >= uTCount) break; add(m, ws, sdText(p, j), uTB[j].x, uTB[j].y, uTC[j].rgb, uTB[j].z, uTB[j].w, SIGB, uTC[j].a, uTQ[j], uTF[j], uCount == 0 && j == 0); }
  float iw = 1. / max(ws, 1e-6);
  m.t *= iw; m.glow *= iw; m.rim *= iw; m.e *= iw; m.pig *= iw; m.gain *= iw; m.q *= iw; m.f *= iw; m.z *= iw; m.crown *= iw; m.cg *= iw;
  return m;
}
float fieldD(vec2 p){
  float d = 1e5;
  for (int i = 0; i < MAXB; i++){ if (i >= uCount) break; float di = sdGel(p, i); d = i == 0 ? di : smin(d, di, mergeK(uF[i].x)); }
  for (int j = 0; j < MAXT; j++){ if (j >= uTCount) break; float di = sdText(p, j); d = (uCount == 0 && j == 0) ? di : smin(d, di, mergeK(uTF[j].x)); }
  return d;
}
// ripples: rings that run out from a press, slower and shorter-lived in thicker gel
float ripple(vec2 p){
  float h = 0., speed = mix(300., 70., uVisc), damp = mix(.9, 3.2, uVisc), wl = mix(20., 34., uVisc);
  for (int i = 0; i < MAXR; i++){
    vec4 r = uRip[i];
    if (r.w <= 0.) continue;
    float d = length(p - r.xy), front = r.z * speed;
    float env = exp(-pow((d - front) / (wl * 1.2), 2.)) * exp(-r.z * damp) / (1. + front * .01);
    h += r.w * env * sin((d - front) / wl * 6.283);
  }
  return h;
}
float lift(float d, float E){ float s = clamp(-d / E, 0., 1.); return E * 1.15 * sqrt(max(0., 1. - (1. - s) * (1. - s))); }

vec3 sigA(vec3 g){ return -log(max(1. - (1. - g) * .5, .004)) * 1.1; }
vec3 emitOf(vec3 g, float t){ return (.04 + .96 * g * g) * 6.5 * uGlow * pow(1. - t, 1.4); }
vec3 glowOut(vec3 e, vec3 sg, float L){ vec3 x = sg * L; return e * L * mix(vec3(1.), (1. - exp(-x)) / max(x, 1e-4), step(1e-4, x)); }

vec3 envR(vec3 r, float rough);
vec3 env(vec3 r){ return envR(r, 0.); }
vec3 envR(vec3 r, float rough){
  vec3 l1 = normalize(vec3(-.55, .62, .56)), l2 = normalize(vec3(.82, -.1, .56));
  float w = rough * .32, amp = 1. / (1. + rough * 7.);
  float a = (smoothstep(.94 - w, .965, dot(r, l1)) * 6. + smoothstep(.962 - w, .978, dot(r, l2)) * 2.5) * amp;
  float sh = pow(max(dot(r, l1), 0.), 10.) * .35 + pow(max(dot(r, l2), 0.), 14.) * .15;
  // in the dark the gloss still catches a little of the room's glow
  return vec3(a + sh) * mix(.1, 1., uAmb) + mix(uAcc * .05, vec3(.035, .04, .05), uAmb);
}

// the surface under everything: five kinds, each in a lit and a dark room
vec3 surface(vec2 p){
  vec2 uv = p / uRes;
  float t = uTime;
  // a warm paper by day and a warm charcoal by night
  vec3 day = mix(vec3(.79, .765, .705), vec3(.90, .885, .835), uv.y) * (1. - .16 * length(uv - vec2(.5, .6)));
  vec3 night = vec3(.0105, .0098, .0088) * (1. - .3 * length(uv - .5));
  vec3 base = mix(night, day, uAmb);
  if (uBg == 1){
    vec2 a = vec2(.3 + .15 * sin(t * .11), .7 + .1 * cos(t * .13)), b = vec2(.75 + .1 * cos(t * .09), .3 + .15 * sin(t * .07));
    vec3 c1 = uAcc, c2 = uAcc.zxy * .8 + .2, c3 = vec3(1., .75, .55);
    vec3 g = c1 * exp(-6. * dot(uv - a, uv - a)) + c2 * exp(-5. * dot(uv - b, uv - b)) + c3 * .4 * exp(-8. * dot(uv - vec2(.8, .9), uv - vec2(.8, .9)));
    base = mix(night + g * .1, day * .82 + g * .28, uAmb);
  } else if (uBg == 2){
    vec2 q = p / 420.;
    float w1 = fbm(q + vec2(t * .03, -t * .02));
    float w2 = fbm(q * 1.4 + w1 * 2.2 + vec2(-t * .02, t * .025));
    float vein = smoothstep(.02, 0., abs(w2 - .52));
    vec3 tint = mix(day, day * mix(vec3(1.), uAcc, .35), w2);
    base = mix(night * (.6 + w2) + uAcc * vein * .06, tint * (.88 + .18 * w2) + vein * .06, uAmb);
  } else if (uBg == 3){
    vec2 s = (p - uRes * .5) / uRes.y;
    float hz = .2 + uPtr.y * .04;
    float z = 1. / max(hz - s.y, .004);
    vec2 g = vec2((s.x + uPtr.x * .06) * z * 1.6, z * .8 + t * .25);
    vec2 f = abs(fract(g) - .5) / max(fwidth(g), vec2(1e-4));
    if (s.y < hz){
      float line = (1. - min(min(f.x, f.y), 1.)) * smoothstep(60., 8., z);
      float fog = exp(-z * .22);
      vec3 floorD = day * (.86 + .14 * fog) - line * .1 * fog;
      vec3 floorN = night + uAcc * line * .25 * fog;
      base = mix(floorN, floorD, uAmb);
    } else {
      float k = s.y - hz;
      base = mix(night + uAcc * .08 * exp(-k * 14.), mix(vec3(.92, .905, .86), vec3(.82, .8, .75), k * 2.), uAmb);
    }
  } else if (uBg == 4){
    float e = 1.5, h = ripple(p);
    vec2 n = vec2(ripple(p + vec2(e, 0.)) - h, ripple(p + vec2(0., e)) - h) / e;
    vec2 q = p + n * 18.;
    vec2 g = abs(fract(q / 28.) - .5);
    float dots = smoothstep(.12, .06, length(g));
    base = base * (1. - .05 * dots * uAmb) + (uAcc * .04 * dots) * (1. - uAmb);
    float glint = pow(max(0., n.x * -.5 + n.y * .6), 2.) * 2.;
    base += glint * mix(uAcc * .35, vec3(.5), uAmb);
  }
  return base;
}
// shadows and spilled glow on top of the surface
vec3 table(vec2 p){
  vec3 base = surface(p);
  // each pour's own material sets its shadow: dense and metal ones block the light, clear ones
  // let it through and focus it into a bright band inside the shadow
  Mat s = field(p - vec2(4., -7.));
  float sgas = 1. - smoothstep(.05, .3, s.f.x), ssol = smoothstep(.72, .92, s.f.x);
  // how much light gets through the body: pigment and density tint it, milk and metal stop it
  float opq = clamp(max(smoothstep(.06, .7, s.q.x), max(s.q.z, s.q.w)), 0., 1.);
  vec3 tr = exp(-mix(sigA(s.glow), s.pig, s.t) * s.q.x * .9);
  float inS = smoothstep(mix(10., 4., ssol), mix(-6., -3., ssol), s.d);
  // a clear body bends the light away from its bevel: the rim of its shadow is dark, the middle
  // passes light, coloured by whatever the body is tinted with
  float core = smoothstep(-2., mix(-16., -10., ssol), s.d);
  vec3 clearSh = mix(vec3(.66), vec3(.97), core) * mix(vec3(1.), tr, .85);
  vec3 sh = mix(clearSh, vec3(.5), opq);
  vec3 shade = mix(vec3(1.), sh, inS * uAmb);
  // a gas casts only a faint, wide shade and focuses no light
  base *= mix(shade, vec3(1. - smoothstep(30., -60., s.d) * .12 * uAmb), sgas);
  float caus = (1. - opq) * (1. - sgas) * mix(.5, .7, ssol);
  if (caus > .01) base += smoothstep(-1.5, -4., s.d) * smoothstep(-12., -6., s.d) * caus * uAmb * mix(vec3(.95, .97, 1.), tr * mix(vec3(1.), s.glow, .4), .7);
  vec3 halo = vec3(0.);
  for (int i = 0; i < MAXB; i++){
    if (i >= uCount) break;
    float di = max(sdGel(p, i), 0.);
    vec3 g = uC[i].rgb; float t = uB[i].y;
    vec3 e = glowOut(emitOf(g, t), mix(sigA(g), uP[i], t), 1.) * (1. + uC[i].a) * uG[i].x;
    float rc = uG[i].y;
    halo += e * (exp(-di / (9. * rc)) * .42 + exp(-di / (30. * rc)) * .09) * smoothstep(260. * rc, 120. * rc, di);
  }
  for (int j = 0; j < MAXT; j++){
    if (j >= uTCount) break;
    float di = max(sdText(p, j), 0.);
    vec3 g = uTC[j].rgb; float t = uTB[j].x;
    vec3 e = glowOut(emitOf(g, t), mix(sigA(g), SIGB, t), 1.) * (1. + uTB[j].z) * uTC[j].a;
    // fades out well inside the field's padding, so no edge of the text's box ever shows
    halo += e * (exp(-di / 7.) * .25 + exp(-di / 18.) * .06) * smoothstep(${PAD - 4}., ${PAD / 2}., di);
  }
  return base + halo;
}
// what a mirror sees overhead: a soft studio dome with its two softboxes
vec3 dome(vec3 r, float rough){
  // a darker ceiling with a little structure, so a mirror reads as metal and not as a pale fill
  vec2 dir = r.xy / max(r.z, .25);
  float room = noise(dir * 2.2 + 3.1) * .5 + noise(dir * 5.3) * .25;
  vec3 sky = mix(vec3(.02, .022, .03), mix(vec3(.16, .17, .2), vec3(.46, .48, .53), smoothstep(.55, 1., r.z) * (.75 + room * .5)), uAmb);
  return sky + envR(r, rough) * .95;
}
vec3 horizon(vec3 r, float rough){
  float hz = smoothstep(-.06 - rough * .3, .1 + rough * .3, r.y + r.x * .25);
  vec3 sky = mix(vec3(.03, .035, .045), mix(vec3(.62, .66, .72), vec3(.95, .96, .98), smoothstep(.1, .7, r.y)), uAmb);
  vec3 ground = mix(vec3(.008, .009, .012), vec3(.1, .1, .11), uAmb);
  return mix(ground, sky, hz) + envR(r, rough) * 1.2;
}
// light from every other glowing pour that lands on this one
vec3 spill(vec2 p){
  vec3 s = vec3(0.);
  for (int i = 0; i < MAXB; i++){
    if (i >= uCount) break;
    float sd = sdGel(p, i);
    if (sd > 140. * uG[i].y) continue;
    float out1 = smoothstep(-1., 6., sd), di = max(sd, 0.);
    vec3 g = uC[i].rgb; float t = uB[i].y;
    vec3 e = glowOut(emitOf(g, t), mix(sigA(g), uP[i], t), 1.) * (1. + uC[i].a) * uG[i].x;
    float rc = uG[i].y;
    s += e * out1 * (exp(-di / (12. * rc)) * .55 + exp(-di / (38. * rc)) * .16) * smoothstep(140. * rc, 90. * rc, di);
  }
  return s;
}
// keeps the hue of bright glow instead of washing it to white
vec3 tone(vec3 c){
  float m = max(max(c.r, c.g), c.b);
  float mt = m < .72 ? m : .72 + .28 * (1. - exp(-(m - .72) / .28));
  vec3 o = c * (mt / max(m, 1e-5));
  return mix(o, vec3(mt), smoothstep(1.5, 9., m) * .45);
}

vec3 gel(vec2 p, Mat m){
  vec4 q = m.q, f = m.f; // q: density, refraction, metal, milk; f: state, roughness, specular, tint
  float gas = 1. - smoothstep(.05, .3, f.x), solid = smoothstep(.72, .92, f.x);
  float E = max(m.e, 4.), e = 1.;
  float inside = smoothstep(0., E, -m.d);
  float rip = (1. - solid) * (1. - gas);
  // solids are cut, not poured: a narrower bevel, a thicker body and a gently domed face
  float Eb = mix(E, min(E, 9.), solid * (1. - q.z));
  float ca = solid * 6. * (1. - q.z), crown = ca * m.crown;
  float raise = m.z * 4. * smoothstep(0., 3., -m.d);
  float hs = mix(1., 1.9, solid * (1. - q.w) * (1. - q.z));
  float h = lift(m.d, Eb) * hs + crown + raise + ripple(p) * inside * rip;
  float hx = lift(fieldD(p + vec2(e, 0.)), Eb) * hs + raise + ripple(p + vec2(e, 0.)) * inside * rip;
  float hy = lift(fieldD(p + vec2(0., e)), Eb) * hs + raise + ripple(p + vec2(0., e)) * inside * rip;
  float h0 = h - crown;
  vec3 n = normalize(vec3(-((hx - h0) / e + ca * m.cg.x), -((hy - h0) / e + ca * m.cg.y), 1.));
  n = normalize(mix(n, vec3(0., 0., 1.), gas));
  // a gas has no surface: its depth is how far inside the cloud we are
  float marble = fbm(p / mix(70., 40., gas) + vec2(uTime * .04, -uTime * .03) * (1. + gas * 5.) + fbm(p / 140. - uTime * .02) * 1.5);
  float cloud = smoothstep(0., 90., -m.d) * (.45 + .9 * marble);
  float L = mix(clamp((h - crown - raise) / (Eb * 1.15), 0., 1.4) * hs, cloud * 1.3, gas);
  float t = clamp(m.t + (marble - .5) * .22 * (4. * m.t * (1. - m.t) + .25) * (1. - solid * .7), 0., 1.);
  vec3 sg = mix(sigA(m.glow), m.pig, t) * q.x, em = emitOf(m.glow, t) * m.gain * (.82 + .36 * marble) * mix(1., cloud, gas);
  float bevel = 1. - smoothstep(0., Eb * 1.1, -m.d);
  vec2 off = n.xy * h * 1.1 * q.y * (1. - gas);
  vec3 under = table(p - off);
  // a clear solid splits white light at its bevel
  if (solid > .5 && q.y > 2.) under = vec3(table(p - off * 1.07).r, under.g, table(p - off * .93).b);
  vec3 body = glowOut(em, sg, L) + under * exp(-sg * L);
  // opaque bodies (milk, plastic, ceramic, rubber) keep their own colour in any room
  float sh = .72 + .28 * max(dot(n, normalize(vec3(-.4, .5, .77))), 0.);
  vec3 albedo = mix(vec3(.95, .95, .93), m.glow * .88 + .06, f.w);
  vec3 opaque = albedo * sh * mix(.9, 1., uAmb) * (1. - .45 * t * q.x) * (1. - .22 * bevel * solid) + em * .35;
  body = mix(body, opaque, q.w * mix(1., smoothstep(0., 70., -m.d) * (.5 + .7 * marble), gas));
  float F = (mix(.04, .025, q.w) + .96 * pow(1. - n.z, 5.)) * f.z * (1. - gas);
  vec3 r = reflect(vec3(0., 0., -1.), n);
  vec3 col = body * (1. - F) + envR(r, f.y) * F;
  // glass: a green cast where light runs long through the bevel, a bright line where the bevel
  // meets the face, a crisp outer edge and a faint window reflection across the face
  float glassy = solid * (1. - smoothstep(.05, .4, q.x)) * (1. - q.w) * (1. - q.z);
  if (glassy > .01){
    // the face is a window: what lies under it shows through almost unchanged
    vec3 face = under * vec3(.985, .995, .99);
    // in the bevel light runs a long way through green-tinged glass and turns back inside it,
    // so the edge reads darker and greener, and shows the room squeezed rather than the table
    float bv = smoothstep(.02, .4, bevel);
    float tir = smoothstep(.3, .7, bevel) * smoothstep(1., .75, bevel);
    vec3 edge = under * mix(vec3(.9, .96, .94), vec3(.5, .64, .6), bv);
    edge = mix(edge, horizon(r, .08) * mix(.18, .4, uAmb) * vec3(.8, .92, .88), tir * .5);
    vec3 g = mix(face, edge, bv);
    // highlights: the softboxes in the gloss, a bright line where bevel meets face, a crisp outer edge
    float inner = exp(-pow((-m.d - Eb * 1.05) / 1.2, 2.));
    float outer = exp(-pow((-m.d - .7) / .6, 2.));
    float window = smoothstep(.6, .95, sin((p.x - p.y * .6) * .011 + 1.3)) * (1. - bevel);
    g += envR(r, f.y) * F * .75 + vec3(.94, .97, 1.) * (inner * .45 + outer * .6) * mix(.3, 1., uAmb) + window * .05 * uAmb;
    col = mix(col, g, glassy);
  }
  // metal is opaque: overhead it mirrors the studio dome;
  // at the steep rim it mirrors the surface around it
  float graze = smoothstep(.15, .7, 1. - n.z);
  vec3 tint = mix(vec3(.84, .86, .9), m.glow * .7 + .3, .25 * f.w);
  vec3 sky = dome(r, f.y);
  vec3 mirror = mix(sky, table(p + n.xy * (14. + h * 2.)) * 1.1, graze) * tint;
  col = mix(col, mirror, q.z) + em * .6 * q.z;
  float rim = (1. - clamp(-m.d / E, 0., 1.)) * (1. - gas);
  col += (em * .5 * exp(-sg * .25) + emitOf(m.glow, 0.) * m.gain * m.rim * .35) * rim * rim;
  col += (.5 + .5 * cos(6.283 * (rim * 1.6 + vec3(0., .33, .67)))) * F * .2 * uAmb * (1. - q.z) * (1. - glassy);
  // neighbours' glow: caught by the gloss and the rim, and scattered a little in dark gel
  col += spill(p) * (F * 1.4 + rim * .45 + .1 * t + q.z * .6) * (.35 + .65 * t);
  return col;
}
void main(){
  vec2 p = gl_FragCoord.xy / uDpr;
  Mat m = field(p);
  // edges are blended across one device pixel, so outlines come out smooth, not stepped
  float aw = .75 / uDpr, gas = 1. - smoothstep(.05, .3, m.f.x), gw = gas * 30.;
  float cover = smoothstep(aw + gw * .4, -aw - gw * 2.6, m.d);
  if (gas > .01) cover *= mix(1., smoothstep(.25, .75, fbm(p / 38. + vec2(uTime * .3, -uTime * .2)) + smoothstep(10., 80., -m.d)), gas);
  vec3 col = vec3(0.);
  if (cover < 1.) col = table(p) * (1. - .2 * exp(-max(m.d, 0.) / 1.4) * uAmb);
  if (cover > 0.) col = mix(col, gel(p, m), cover);
  vec2 uv = p / uRes;
  // low sun: everything warms, and a little light rises from the bottom of the page
  if (uWarm > .001){ col *= mix(vec3(1.), vec3(1.13, .95, .8), uWarm); col += vec3(1., .5, .2) * uWarm * .07 * (1. - uv.y) * mix(.4, 1., uAmb); }
  // rain: the page dulls a little and thin streaks fall across it
  if (uWet > .001){
    float cx = floor(p.x / 5.), sp = 700. + hash(vec2(cx, 1.)) * 500., ph = hash(vec2(cx, 2.)) * 1000.;
    float yy = fract((p.y + uTime * sp + ph) / 260.);
    float streak = smoothstep(0., .02, yy) * smoothstep(.12, .02, yy) * step(.72, hash(vec2(cx, 3.))) * (1. - smoothstep(.1, .5, abs(fract(p.x / 5.) - .5)));
    col = col * (1. - .1 * uWet) + streak * uWet * .12 * mix(vec3(.6, .7, .8), vec3(1.), uAmb);
  }
  // haze: drifting murk that greys the colour out
  if (uHaze > .001){
    float f = fbm(p / 320. + vec2(uTime * .015, uTime * .006));
    float h = uHaze * (.5 + .6 * f) * (.75 + .25 * uv.y);
    vec3 fog = mix(vec3(.05, .05, .045), vec3(.8, .76, .68), uAmb);
    float l = dot(col, vec3(.3, .55, .15));
    col = mix(mix(col, vec3(l), uHaze * .45), fog, clamp(h * .7, 0., .8));
  }
  o = vec4(pow(tone(col * 1.05), vec3(1. / 2.2)), 1.);
}`;

let U = {};
const atlasTex = gl && gl.createTexture(), dispTex = gl && gl.createTexture(), dripTex = gl && gl.createTexture();
const floatLinear = gl && !!gl.getExtension("OES_texture_float_linear");
function texParams() {
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
}
if (gl) {
  const sh = (t, s) => { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(x)); return x; };
  const pr = gl.createProgram();
  gl.attachShader(pr, sh(gl.VERTEX_SHADER, "#version 300 es\nin vec2 a; void main(){ gl_Position = vec4(a, 0., 1.); }"));
  gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, fs));
  gl.bindAttribLocation(pr, 0, "a");
  gl.linkProgram(pr); gl.useProgram(pr);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  for (const n of ["uF", "uTF", "uTS", "uQ", "uTQ", "uG", "uP", "uGlow", "uRes", "uPtr", "uDpr", "uTime", "uAmb", "uVisc", "uCount", "uTCount", "uBg", "uAcc", "uA", "uB", "uC", "uM", "uAtlas", "uTR", "uTU", "uTB", "uTC", "uRip", "uHaze", "uWarm", "uWet", "uDisp", "uDispOn", "uDrip", "uDripN"]) U[n] = gl.getUniformLocation(pr, n);
  gl.bindTexture(gl.TEXTURE_2D, atlasTex); texParams();
  gl.bindTexture(gl.TEXTURE_2D, dispTex); texParams();
  gl.bindTexture(gl.TEXTURE_2D, dripTex); texParams();
  gl.uniform1i(U.uAtlas, 0); gl.uniform1i(U.uDisp, 1); gl.uniform1i(U.uDrip, 2);
}

/* ---------- per-element dials ---------- */
// data-t (0 glow to 1 ink), data-glow (hue name, index, degrees or #hex), data-mat, data-gain, data-reach,
// data-e (edge), data-rim, data-pig, data-dens, data-refr, data-metal, data-milk, data-state, data-rough,
// data-spec, data-tint, data-overflow, data-bounce, data-z (layer)
function readTune(el) {
  const d = el.dataset, num = (v) => (v === undefined || v === "" || isNaN(+v) ? null : +v);
  const t = { reach: num(d.reach), e: num(d.e), rim: num(d.rim), over: num(d.overflow), bounce: num(d.bounce) };
  for (const k of DIALS) t[k] = num(d[k]);
  t.rgb = parseColor(d.glow ?? d.hue);
  return t;
}
const matName = (el) => {
  const d = el.dataset;
  for (const v of [d.mat, d.matter, d.matterText, d.lum, d.lumText]) if (v && MATS[v]) return v;
  return null;
};
const matOf = (el) => MATS[matName(el)] || MATS[S.mat] || MATS.glow;
function dials(el, tu) {
  const m = matOf(el), o = {};
  for (const k of DIALS) o[k] = tu[k] ?? m[k];
  return o;
}
function inkFor(t, dl) {
  if (dl.metal > 0.5 || (dl.gain < 0.05 && dl.dens < 0.5 && dl.milk < 0.5)) return "page";
  if (dl.milk > 0.5) return "milk";
  return t < 0.45 && dl.gain > 0.05 ? "glow" : t < 0.45 ? "page" : "dark";
}
const pigOf = (el) => { const p = el.dataset.pig; if (p === undefined || p === "mix") return S.pig; return PIGS[p] ? Object.keys(PIGS).indexOf(p) : clamp(+p || 0, 0, 3); };
const tOf = (el) => { const v = el.dataset.t; return v === undefined || v === "" ? 0.25 : clamp(+v, 0, 1); };

/* ---------- pours ---------- */
const gels = [], byEl = new Map();
const io = "IntersectionObserver" in window ? new IntersectionObserver((es) => { for (const e of es) if (e.isIntersecting) { const g = byEl.get(e.target); if (g) g.seen = true; } }, { rootMargin: "60px" }) : null;
function addGel(el) {
  if (byEl.has(el)) return byEl.get(el);
  const g = { el, base: tOf(el), t: 1, z: +(el.dataset.z || 0), hover: 0, press: 0, focus: 0, flare: 0,
    s: 0, sv: 0, wob: 0, seen: !io, a: reduced ? 1 : 0, av: 0, show: 1, tune: readTune(el), off: [] };
  gels.push(g); byEl.set(el, g); if (io) io.observe(el);
  const target = el.closest("button,a,input,label,[role=button],[role=switch],[data-matter-hit]") || el;
  const on = (n, f) => { target.addEventListener(n, f); g.off.push(() => target.removeEventListener(n, f)); };
  on("pointerenter", () => { g.hover = 1; });
  on("pointerleave", () => { g.hover = 0; g.press = 0; });
  on("pointerdown", () => { g.press = 1; });
  // a click overshoots: the pour swells past its rest and bounces back
  on("pointerup", () => { g.press = 0; if (S.clicks) g.sv += 9; });
  on("focusin", () => { g.focus = 1; });
  on("focusout", () => { g.focus = 0; });
  return g;
}
function dropGel(el) {
  const g = byEl.get(el); if (!g) return;
  gels.splice(gels.indexOf(g), 1); byEl.delete(el); if (io) io.unobserve(el); g.off.forEach((f) => f());
}

/* ---------- headlines become distance fields (after Felzenszwalb and Huttenlocher, as in Mapbox's tiny-sdf) ---------- */
const INF = 1e20;
function edt1d(g, off, stride, len, f, v, z) {
  v[0] = 0; z[0] = -INF; z[1] = INF; f[0] = g[off];
  for (let q = 1, k = 0, s = 0; q < len; q++) {
    f[q] = g[off + q * stride];
    const q2 = q * q;
    do { const r = v[k]; s = (f[q] - f[r] + q2 - r * r) / (q - r) / 2; } while (s <= z[k] && --k > -1);
    k++; v[k] = q; z[k] = s; z[k + 1] = INF;
  }
  for (let q = 0, k = 0; q < len; q++) {
    while (z[k + 1] < q) k++;
    const r = v[k], qr = q - r;
    g[off + q * stride] = f[r] + qr * qr;
  }
}
function edt(g, w, h) {
  const n = Math.max(w, h), f = new Float64Array(n), v = new Uint16Array(n), z = new Float64Array(n + 1);
  for (let x = 0; x < w; x++) edt1d(g, x, w, h, f, v, z);
  for (let y = 0; y < h; y++) edt1d(g, y * w, 1, w, f, v, z);
}
const texts = [];
function addText(el) {
  if (texts.some((t) => t.el === el)) return;
  const tx = { el, base: tOf(el), t: tOf(el), hover: 0, uv: [0, 0, 0, 0], ok: false, tune: readTune(el), s: 0, sv: 0, off: [] };
  const on = (n, f) => { el.addEventListener(n, f); tx.off.push(() => el.removeEventListener(n, f)); };
  on("pointerenter", () => { tx.hover = 1; });
  on("pointerleave", () => { tx.hover = 0; });
  texts.push(tx); queueAtlas();
}
function dropText(el) { const i = texts.findIndex((t) => t.el === el); if (i < 0) return; texts[i].off.forEach((f) => f()); texts.splice(i, 1); queueAtlas(); }
let atlasQueued = 0;
function queueAtlas() { if (atlasQueued) return; atlasQueued = requestAnimationFrame(() => { atlasQueued = 0; buildAtlas(); }); }
function buildAtlas() {
  if (!gl || !texts.length) return;
  const live = texts.slice(0, MAXT);
  const blocks = live.map((tx) => { const r = tx.el.getBoundingClientRect(); return { tx, w: Math.ceil(r.width) + PAD * 2, h: Math.ceil(r.height) + PAD * 2, r }; });
  // drawn at up to twice the size, so the letters' edges come out smooth rather than stepped
  const cssW = Math.max(...blocks.map((b) => b.w)), cssH = blocks.reduce((s, b) => s + b.h, 0);
  const SC = Math.max(1, Math.min(2, 4096 / cssW, 4096 / cssH));
  const AW = Math.ceil(cssW * SC), AH = Math.ceil(cssH * SC);
  const c = document.createElement("canvas"); c.width = AW; c.height = AH;
  const x = c.getContext("2d", { willReadFrequently: true });
  x.scale(SC, SC); x.fillStyle = "#fff"; x.textBaseline = "alphabetic";
  let y0 = 0;
  for (const b of blocks) {
    const cs = getComputedStyle(b.tx.el);
    x.font = `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
    if ("letterSpacing" in x) x.letterSpacing = cs.letterSpacing === "normal" ? "0px" : cs.letterSpacing;
    const asc = x.measureText("Hg").fontBoundingBoxAscent;
    const walker = document.createTreeWalker(b.tx.el, NodeFilter.SHOW_TEXT);
    let node;
    while ((node = walker.nextNode())) {
      const re = /\S+/g; let mt;
      while ((mt = re.exec(node.data))) {
        const rg = document.createRange(); rg.setStart(node, mt.index); rg.setEnd(node, mt.index + mt[0].length);
        const wr = rg.getBoundingClientRect();
        x.fillText(mt[0], wr.left - b.r.left + PAD, y0 + wr.top - b.r.top + PAD + asc);
      }
    }
    b.tx.uv = [0, (y0 * SC) / AH, (b.w * SC) / AW, (b.h * SC) / AH];
    b.tx.ok = true;
    b.tx.me = Math.max(4, Math.min(9.5, parseFloat(cs.fontSize) * 0.095));
    y0 += b.h;
  }
  const img = x.getImageData(0, 0, AW, AH).data, N = AW * AH;
  const out = new Float64Array(N), inn = new Float64Array(N);
  for (let i = 0; i < N; i++) {
    const a = img[i * 4 + 3] / 255;
    out[i] = a === 1 ? 0 : a === 0 ? INF : Math.max(0, 0.5 - a) ** 2;
    inn[i] = a === 1 ? INF : a === 0 ? 0 : Math.max(0, a - 0.5) ** 2;
  }
  edt(out, AW, AH); edt(inn, AW, AH);
  const raw = new Float32Array(N), sd = new Float32Array(N);
  for (let i = 0; i < N; i++) raw[i] = clamp((Math.sqrt(out[i]) - Math.sqrt(inn[i])) / SC, -PAD, PAD);
  // one light blur takes the last of the pixel steps out of the slopes
  for (let yy = 0; yy < AH; yy++) for (let xx = 0; xx < AW; xx++) {
    let sum = 0, cnt = 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const X = xx + dx, Y = yy + dy;
      if (X < 0 || Y < 0 || X >= AW || Y >= AH) continue;
      const w = dx === 0 && dy === 0 ? 4 : dx === 0 || dy === 0 ? 2 : 1;
      sum += raw[Y * AW + X] * w; cnt += w;
    }
    sd[yy * AW + xx] = sum / cnt;
  }
  gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, atlasTex);
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
  gl.texImage2D(gl.TEXTURE_2D, 0, floatLinear ? gl.R32F : gl.R16F, AW, AH, 0, gl.RED, gl.FLOAT, sd);
}

/* ---------- gel type: headlines marked data-matter-goo can be poked, smeared and left to drip ---------- */
// a coarse grid over the screen holds a displacement; letters are drawn from where it points
const CELL = 8;
let GW = 0, GH = 0, DX, DY, VX, VY, WET, DISP, gooActive = false, gooLive = 0;
const goo = { drag: null, gravity: 1, reform: 1 };
let LANES, DL, DV, DWET, DLS, DLT, DOFF, DSPAN, DTOP, DRIP, DTMP, DEL;
function gooResize() {
  GW = Math.ceil(innerWidth / CELL) + 1; GH = Math.ceil(innerHeight / CELL) + 1;
  // every column gets its own pace; about one in four runs as a drip
  LANES = new Float32Array(GW);
  for (let c = 0; c < GW; c++) { const h = Math.abs(Math.sin(Math.floor(c / 2) * 12.9898 + 4.1) * 43758.5453) % 1; LANES[c] = h > 0.72 ? 0.9 + (h - 0.72) * 4 : 0.06 + h * 0.1; }
  DX = new Float32Array(GW * GH); DY = new Float32Array(GW * GH); VX = new Float32Array(GW * GH); VY = new Float32Array(GW * GH);
  WET = new Float32Array(GW * GH); DISP = new Float32Array(GW * GH * 2);
  DL = new Float32Array(GW); DV = new Float32Array(GW); DWET = new Float32Array(GW); DLS = new Float32Array(GW); DLT = new Float32Array(GW); DOFF = new Float32Array(GW); DSPAN = new Float32Array(GW); DTOP = new Float32Array(GW); DRIP = new Float32Array(GW * 4); DTMP = new Int32Array(GW); DEL = new Array(GW).fill(null);
}
const isGoo = (el) => el && el.closest && el.closest("[data-matter-goo],[data-lum-goo]");
function gooTouch(x, y, rad, fn) {
  const c0 = Math.max(0, Math.floor((x - rad) / CELL)), c1 = Math.min(GW - 1, Math.ceil((x + rad) / CELL));
  const r0 = Math.max(0, Math.floor((y - rad) / CELL)), r1 = Math.min(GH - 1, Math.ceil((y + rad) / CELL));
  for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) {
    const dx = c * CELL - x, dy = r * CELL - y, d = Math.hypot(dx, dy);
    if (d < rad) fn(r * GW + c, 1 - d / rad, dx, dy, d);
  }
}
function wetColumns(x, y, rad, amt) {
  const el = document.elementsFromPoint(x, y).map(isGoo).find(Boolean) || [...document.querySelectorAll("[data-matter-goo],[data-lum-goo]")].find((e) => { const r = e.getBoundingClientRect(); return x >= r.left && x <= r.right && y >= r.top - 20 && y <= r.bottom + 20; });
  if (!el) return;
  const c0 = Math.max(0, Math.floor((x - rad) / CELL)), c1 = Math.min(GW - 1, Math.ceil((x + rad) / CELL));
  // a drip hangs from the line that was touched, from just above its baseline, so it is drawn out of
  // the solid bottom stroke of the letter and never out of the hole in an o or an e
  const r = el.getBoundingClientRect(), cs = getComputedStyle(el), fsz = parseFloat(cs.fontSize);
  const lh = parseFloat(cs.lineHeight) || fsz * 1.1, lines = Math.max(1, Math.round(r.height / lh));
  const li = clamp(Math.floor((y - r.top) / (r.height / lines)), 0, lines - 1), lb = (li + 1) * (r.height / lines);
  for (let c = c0; c <= c1; c++) {
    const f = 1 - Math.abs(c * CELL - x) / rad;
    if (f > 0) { if (DEL[c] !== el || DL[c] < 2) { DOFF[c] = lb - fsz * 0.15; DSPAN[c] = fsz * 0.07; } DEL[c] = el; DWET[c] = Math.min(1.5, DWET[c] + f * amt); }
  }
}
function poke(x, y, power = 1) {
  if (!DX) gooResize();
  wetColumns(x, y, 70, 1.1 * power);
  gooActive = true; gooLive = 4;
  // a dent: the goo is pushed out from the finger and goes wet, ready to run
  gooTouch(x, y, 70, (i, f, dx, dy, d) => {
    const k = f * f * 16 * power / Math.max(d, 6);
    VX[i] += dx * k * 2; VY[i] += dy * k * 2; WET[i] = Math.min(1.6, WET[i] + f * 1.1 * power);
  });
}
function smear(x, y, vx, vy) {
  if (!DX) gooResize();
  gooActive = true; gooLive = 4;
  gooTouch(x, y, 60, (i, f) => { const k = f * f; VX[i] += vx * k * 0.9; VY[i] += vy * k * 0.9; WET[i] = Math.min(1.6, WET[i] + k * 0.25); });
  wetColumns(x, y, 40, 0.12);
}
function gooStep(dt) {
  if (!gooActive) return;
  const n = GW * GH, gr = goo.gravity, rf = goo.reform;
  let any = 0;
  for (let i = 0; i < n; i++) {
    const w = WET[i];
    WET[i] = w > 0.002 ? w * Math.exp(-dt * 1.2 * rf) : 0;
    // dry goo is pulled back into shape, at the page's viscosity
    const dry = 1 - Math.min(1, w) * 0.7;
    const k = (10 + 38 * (1 - S.visc)) * rf * dry, c = 2 * 0.85 * Math.sqrt(Math.max(k, 1e-3)) + 1.4;
    VX[i] += (-k * DX[i] - c * VX[i]) * dt; VY[i] += (-k * DY[i] - c * VY[i]) * dt;
    VX[i] *= Math.exp(-dt * 1.8 * S.visc); VY[i] *= Math.exp(-dt * 1.8 * S.visc);
    DX[i] += VX[i] * dt; DY[i] += VY[i] * dt;
    any += Math.abs(DX[i]) + Math.abs(DY[i]) + Math.abs(VX[i]) + Math.abs(VY[i]);
  }
  // goo holds together: each cell is pulled toward its neighbours, mostly up and down, so a drip
  // stays a narrow rope and keeps its rounded tip
  for (let pass = 0; pass < 2; pass++) for (let r = 1; r < GH - 1; r++) for (let c = 1; c < GW - 1; c++) {
    const i = r * GW + c;
    const ax = (DX[i - 1] + DX[i + 1] + DX[i - GW] + DX[i + GW]) * 0.25;
    const ayv = (DY[i - GW] + DY[i + GW]) * 0.5, ayh = (DY[i - 1] + DY[i + 1]) * 0.5;
    DX[i] += (ax - DX[i]) * 0.35; DY[i] += (ayv - DY[i]) * 0.3 + (ayh - DY[i]) * 0.08;
  }
  // drips: each column of a touched headline grows a rope downward while it is wet. Below the
  // anchor the letter's lower part is stretched down to the rope's tip, which ends round
  let dripping = 0;
  for (let c = 0; c < GW; c++) {
    const el = DEL[c];
    if (!el) continue;
    const w = DWET[c];
    if (w > 0.15) { DV[c] += 230 * gr * w * LANES[c] * dt; DWET[c] = w * Math.exp(-dt * 1.1 * rf); }
    else { DWET[c] = 0; const k = (6 + 20 * (1 - S.visc)) * rf; DV[c] += (-k * DL[c] - 2 * Math.sqrt(k) * DV[c]) * dt; }
    DV[c] *= Math.exp(-dt * (0.6 + 1.6 * S.visc));
    DL[c] = clamp(DL[c] + DV[c] * dt, 0, 150);
    if (DL[c] < 0.3 && w <= 0.15) { DL[c] = 0; DV[c] = 0; DEL[c] = null; }
    else dripping++;
  }
  // ropes hold together: a drip is a little wider than one column and rounds off at its sides
  DLS.fill(0);
  // widen each rope by a column, then soften: flat across, rounded at the shoulders, so the tip
  // ends as a bead rather than a point
  for (let c = 2; c < GW - 2; c++) DLT[c] = Math.max(DL[c - 2] * 0.8, DL[c - 1], DL[c], DL[c + 1], DL[c + 2] * 0.8);
  for (let pass = 0; pass < 4; pass++) {
    for (let c = 1; c < GW - 1; c++) DLS[c] = (DLT[c - 1] + 2 * DLT[c] + DLT[c + 1]) * 0.25;
    DLT.set(DLS);
  }
  if (dripping) gooLive = 4;
  const tops = new Map();
  for (let c = 0; c < GW; c++) if (DEL[c]) { if (!tops.has(DEL[c])) tops.set(DEL[c], DEL[c].getBoundingClientRect().top); DTOP[c] = tops.get(DEL[c]); }
  for (let r = 0; r < GH; r++) for (let c = 0; c < GW; c++) {
    // stored with the bottom row first and y pointing up, as the shader reads it
    const i = r * GW + c, o = ((GH - 1 - r) * GW + c) * 2;
    const dy = DY[i];
    DISP[o] = DX[i]; DISP[o + 1] = -dy;
  }
  // one row per column for the shader: drip length, anchor (screen px from the top), stretch span.
  // empty columns borrow the nearest drip's anchor so the edges of a rope blend cleanly
  let near = -1;
  for (let c = 0; c < GW; c++) { DRIP[c * 4] = DLS[c]; DRIP[c * 4 + 1] = -1; DRIP[c * 4 + 2] = 0; }
  for (let c = 0; c < GW; c++) if (DEL[c]) near = c; else if (near >= 0) DTMP[c] = near; else DTMP[c] = -1;
  near = -1;
  for (let c = GW - 1; c >= 0; c--) {
    if (DEL[c]) { near = c; DTMP[c] = c; continue; }
    if (near >= 0 && (DTMP[c] < 0 || near - c < c - DTMP[c])) DTMP[c] = near;
  }
  for (let c = 0; c < GW; c++) { const k = DTMP[c]; if (k >= 0) { DRIP[c * 4 + 1] = DTOP[k] + DOFF[k]; DRIP[c * 4 + 2] = DSPAN[k]; } }
  // where two ropes hang from different lines, neither reaches across the gap between them
  for (let c = 1; c < GW; c++) if (Math.abs(DRIP[c * 4 + 1] - DRIP[(c - 1) * 4 + 1]) > 4) { DRIP[c * 4] = Math.min(DRIP[c * 4], DL[c]); DRIP[(c - 1) * 4] = Math.min(DRIP[(c - 1) * 4], DL[c - 1]); }
  if (gl) {
    gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, dripTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, floatLinear ? gl.RGBA32F : gl.RGBA16F, GW, 1, 0, gl.RGBA, gl.FLOAT, DRIP);
  }
  if (gl) {
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, dispTex);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.texImage2D(gl.TEXTURE_2D, 0, floatLinear ? gl.RG32F : gl.RG16F, GW, GH, 0, gl.RG, gl.FLOAT, DISP);
    gl.activeTexture(gl.TEXTURE0);
  }
  if (any < 0.5 * n * 0.001) { gooLive -= dt; if (gooLive < 0) { gooActive = false; DX.fill(0); DY.fill(0); VX.fill(0); VY.fill(0); } }
}
addEventListener("pointerdown", (e) => {
  if (!isGoo(e.target)) return;
  poke(e.clientX, e.clientY, 1);
  goo.drag = { x: e.clientX, y: e.clientY, t: performance.now() };
});
addEventListener("pointermove", (e) => {
  if (!goo.drag) return;
  const now = performance.now(), dt = Math.max(8, now - goo.drag.t) / 1000;
  smear(e.clientX, e.clientY, (e.clientX - goo.drag.x) / dt * 0.06, (e.clientY - goo.drag.y) / dt * 0.06);
  goo.drag = { x: e.clientX, y: e.clientY, t: now };
});
addEventListener("pointerup", () => { goo.drag = null; });
addEventListener("pointercancel", () => { goo.drag = null; });

/* ---------- ripples: from presses, and from rain when the page is wet ---------- */
const rips = [];
let ptr = { x: 0, y: 0 }, lastRip = 0, rainAcc = 0;
function addRipple(x, y, a = 4) { rips.push({ x, y: innerHeight - y, age: 0, a }); if (rips.length > MAXR) rips.shift(); }
addEventListener("pointerdown", (e) => { if (!isGoo(e.target)) addRipple(e.clientX, e.clientY, S.bg === 4 ? 7 : 4); });
addEventListener("pointermove", (e) => {
  ptr = { x: e.clientX / innerWidth * 2 - 1, y: -(e.clientY / innerHeight * 2 - 1) };
  const now = performance.now();
  if (S.bg === 4 && now - lastRip > 90) { lastRip = now; addRipple(e.clientX, e.clientY, 1.6); }
});

/* ---------- size, fonts, watching the page ---------- */
const A = new Float32Array(MAXB * 4), B = new Float32Array(MAXB * 4), C = new Float32Array(MAXB * 4), M = new Float32Array(MAXB);
const TR = new Float32Array(MAXT * 4), TU = new Float32Array(MAXT * 4), TB = new Float32Array(MAXT * 4), TC = new Float32Array(MAXT * 4);
const RP = new Float32Array(MAXR * 4), P = new Float32Array(MAXB * 3), G = new Float32Array(MAXB * 2), Q = new Float32Array(MAXB * 4), TQ = new Float32Array(MAXT * 4), TS = new Float32Array(MAXT), FF = new Float32Array(MAXB * 4), TF = new Float32Array(MAXT * 4);
let W = 0, Hh = 0, dpr = 1, atlasW = 0;
function resize(keep) {
  if (keep !== true) dpr = Math.min(devicePixelRatio || 1, 2);
  W = innerWidth; Hh = innerHeight;
  cv.width = Math.round(W * dpr); cv.height = Math.round(Hh * dpr);
  if (gl) gl.viewport(0, 0, cv.width, cv.height);
  if (DX) gooResize();
}
addEventListener("resize", () => { resize(); if (innerWidth !== atlasW) { atlasW = innerWidth; queueAtlas(); } });

function scan(root) {
  if (root.nodeType !== 1) return;
  if (root.matches(POUR)) addGel(root);
  if (root.matches(TEXT)) addText(root);
  root.querySelectorAll(POUR).forEach(addGel);
  root.querySelectorAll(TEXT).forEach(addText);
}
function unscan(root) {
  if (root.nodeType !== 1) return;
  for (const el of [root, ...root.querySelectorAll(POUR + "," + TEXT)]) { dropGel(el); dropText(el); }
}
const mo = new MutationObserver((ms) => {
  for (const m of ms) {
    if (m.type === "childList") { m.removedNodes.forEach(unscan); m.addedNodes.forEach(scan); if (texts.some((t) => t.el.contains(m.target))) queueAtlas(); }
    else if (m.type === "characterData") { if (texts.some((t) => t.el.contains(m.target))) queueAtlas(); }
    else if (m.type === "attributes") {
      const el = m.target, g = byEl.get(el), tx = texts.find((t) => t.el === el);
      if (g) { g.tune = readTune(el); g.base = tOf(el); g.z = +(el.dataset.z || 0); }
      if (tx) { tx.tune = readTune(el); tx.base = tOf(el); }
      if (!g && !tx) scan(el);
    }
  }
});

/* ---------- the frame ---------- */
let last = performance.now(), clock = 0, running = true;
const ft = [], hooks = [];
function frame(now) {
  const dt = Math.min((now - last) / 1000, 0.05); last = now;
  if (!reduced) clock += dt;
  const v = S.visc;
  const ease = 1 - Math.exp(-dt * 3);
  S.amb += (S.ambTo - S.amb) * ease; S.haze += (S.hazeTo - S.haze) * ease * 0.5; S.warm += (S.warmTo - S.warm) * ease * 0.5; S.wet += (S.wetTo - S.wet) * ease;
  document.documentElement.classList.toggle("matter-dark", S.amb < 0.22);
  for (const f of hooks) f(dt, clock);
  // keep frames quick: step the resolution down if the device is struggling
  ft.push(dt); if (ft.length > 40) { const avg = ft.reduce((a, b) => a + b) / ft.length; ft.length = 0; if (avg > 0.034 && dpr > 1.05) { dpr = Math.max(1, dpr * 0.85); resize(true); } }
  // rain: drops land at random, on the page and on every pour
  if (S.wet > 0.02 && !reduced) {
    rainAcc += dt * S.wet * 9;
    while (rainAcc > 1) { rainAcc -= 1; addRipple(Math.random() * W, Math.random() * Hh, 1.2 + Math.random() * 2.2); }
  }
  // springs set by viscosity: water snaps and rings, honey and tar ooze
  if (S.bounceAuto) S.bounce = Math.max(0, 1 - v * 1.15);
  const k = 420 * (1 - v) ** 2 + 22;
  const zetaOf = (b) => 1.25 - b * 1.13, c = 2 * zetaOf(S.bounce) * Math.sqrt(k);
  const rate = 16 * (1 - v) ** 1.5 + 1.6;
  gooStep(dt);
  let n = 0;
  for (const g of gels) {
    if (!g.el.isConnected) continue;
    const r = g.el.getBoundingClientRect();
    g.flare *= Math.exp(-dt * 3);
    // pour in: grows from nothing to full size, oozing at the gel's viscosity
    const aim = g.seen ? g.show : 0;
    if (reduced) g.a = aim; else { g.av += (k * 0.6 * (aim - g.a) - c * 0.8 * g.av) * dt; g.a += g.av * dt; }
    if (!reduced) {
      const cg = g.tune.bounce != null ? 2 * zetaOf(g.tune.bounce) * Math.sqrt(k) : c;
      const ds = Math.min(dt, 0.025);
      for (let st = 0, steps = Math.ceil(dt / ds); st < steps; st++) { g.sv += (k * (g.hover * 0.45 + g.press - g.s) - cg * g.sv) * ds; g.s += g.sv * ds; }
      g.wob = Math.min(1, Math.abs(g.sv) * 0.12 * (1.2 - v));
    } else { g.s = 0; g.wob = 0; }
    const disabled = g.el.closest("button,input")?.disabled || g.el.getAttribute("aria-disabled") === "true";
    const want = disabled ? g.base : Math.max(0, g.base - g.hover * 0.14 - g.press * 0.25 - g.focus * 0.08 - g.flare * 0.1);
    g.t += (want - g.t) * (1 - Math.exp(-dt * (reduced ? 60 : rate)));
    const dl = dials(g.el, g.tune);
    // a pour that follows the page's material still shows its charge: a live part keeps a glow
    if (!matName(g.el) && dl.gain < 0.9) dl.gain = Math.max(dl.gain, clamp((0.55 - g.t) / 0.5, 0, 1) * 0.9);
    const ink = inkFor(g.t, dl);
    const cl = g.el.classList;
    if (g.ink !== ink) { if (g.ink) cl.remove("matter-ink-" + g.ink); cl.add("matter-ink-" + ink); g.ink = ink; }
    if (r.width < 1 || r.bottom < -80 || r.top > Hh + 80 || n >= MAXB || g.a < 0.02) continue;
    // solids barely give; gases billow
    const firm = clamp((dl.state - 0.7) / 0.25, 0, 1);
    const spread = firm > 0.5 ? -Math.max(0, g.s) * 1.6 : g.s * (g.tune.over ?? S.over) * (dl.state < 0.25 ? 1.8 : 1);
    if (firm > 0.5) { g.wob = 0; g.sv = clamp(g.sv, -2, 2); g.s = Math.min(g.s, 1); }
    const rr = getComputedStyle(g.el).borderTopLeftRadius;
    const rad = rr.endsWith("%") ? (parseFloat(rr) / 100) * r.width : parseFloat(rr) || 0;
    const sc = Math.max(0, g.a);
    A.set([r.left + r.width / 2, Hh - (r.top + r.height / 2), (r.width / 2) * sc + spread, (r.height / 2) * sc + spread * 0.5], n * 4);
    B.set([rad + spread * 0.5, g.t, g.wob, g.z], n * 4);
    const tu = g.tune;
    C.set([...(tu.rgb || S.acc), g.focus * 0.8 + g.flare * 0.8 + (tu.rim ?? 0)], n * 4);
    P.set(sigOf(PIG_LIST[pigOf(g.el)]), n * 3);
    G.set([dl.gain, tu.reach ?? 1], n * 2);
    Q.set([dl.dens, dl.refr, dl.metal, dl.milk], n * 4);
    FF.set([dl.state, dl.rough, dl.spec, dl.tint], n * 4);
    M[n] = (tu.e ?? clamp(Math.min(r.width, r.height) * 0.14, 5, 36)) * (1 - clamp(g.s * 0.25, -0.3, 0.5));
    n++;
  }
  let tn = 0;
  for (const tx of texts) {
    tx.t += (tx.base - tx.hover * 0.2 - tx.t) * (1 - Math.exp(-dt * rate));
    if (!reduced) { const ds = Math.min(dt, 0.025); tx.sv += (k * (tx.hover * 0.6 - tx.s) - c * tx.sv) * ds; tx.s += tx.sv * ds; }
    if (!tx.ok || tn >= MAXT || !tx.el.isConnected) continue;
    const r = tx.el.getBoundingClientRect();
    if (r.bottom < -260 || r.top > Hh + 40) continue;
    TR.set([r.left - PAD, Hh - r.bottom - PAD, r.width + PAD * 2, r.height + PAD * 2], tn * 4);
    TU.set(tx.uv, tn * 4);
    const tu = tx.tune, tdl = dials(tx.el, tu);
    TB.set([tx.t, 0, tx.hover * 0.5 + (tu.rim ?? 0), tu.e ?? tx.me], tn * 4);
    TC.set([...(tu.rgb || S.acc), tdl.gain], tn * 4);
    // letters are thin, so strong bending only turns into glitter: text refracts at under half strength
    TQ.set([tdl.dens, tdl.refr * 0.4, tdl.metal, tdl.milk], tn * 4);
    TF.set([tdl.state, tdl.rough, tdl.spec, tdl.tint], tn * 4);
    TS[tn] = tx.s * (tu.over ?? S.over) * 0.35;
    tn++;
  }
  RP.fill(0);
  for (let i = rips.length - 1; i >= 0; i--) { rips[i].age += dt; if (rips[i].age > 6) rips.splice(i, 1); }
  if (!reduced) rips.forEach((rp, i) => RP.set([rp.x, rp.y, rp.age, rp.a], i * 4));
  if (gl) {
    gl.uniform2f(U.uRes, W, Hh); gl.uniform2f(U.uPtr, ptr.x, ptr.y);
    gl.uniform1f(U.uDpr, dpr); gl.uniform1f(U.uTime, clock); gl.uniform1f(U.uAmb, S.amb); gl.uniform1f(U.uVisc, v);
    gl.uniform1f(U.uGlow, S.glow); gl.uniform3fv(U.uP, P); gl.uniform2fv(U.uG, G); gl.uniform4fv(U.uQ, Q); gl.uniform4fv(U.uTQ, TQ); gl.uniform1fv(U.uTS, TS); gl.uniform4fv(U.uF, FF); gl.uniform4fv(U.uTF, TF);
    gl.uniform1i(U.uCount, n); gl.uniform1i(U.uTCount, tn); gl.uniform1i(U.uBg, S.bg);
    gl.uniform3fv(U.uAcc, S.acc);
    gl.uniform4fv(U.uA, A); gl.uniform4fv(U.uB, B); gl.uniform4fv(U.uC, C); gl.uniform1fv(U.uM, M);
    gl.uniform4fv(U.uTR, TR); gl.uniform4fv(U.uTU, TU); gl.uniform4fv(U.uTB, TB); gl.uniform4fv(U.uTC, TC);
    gl.uniform4fv(U.uRip, RP);
    gl.uniform1f(U.uHaze, S.haze); gl.uniform1f(U.uWarm, S.warm); gl.uniform1f(U.uWet, S.wet); gl.uniform1i(U.uDispOn, gooActive ? 1 : 0); gl.uniform1f(U.uDripN, GW || 1);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, dispTex);
    gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, dripTex);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, atlasTex);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  if (running) requestAnimationFrame(frame);
}

/* ---------- public API ---------- */
function set(key, val) {
  if (typeof key === "object") { for (const k in key) set(k, key[k]); return api; }
  switch (key) {
    case "room": S.ambTo = val === "dark" ? 0 : val === "light" ? 1 : clamp(+val, 0, 1); break;
    case "surface": { const i = typeof val === "number" ? val : SURFACES.indexOf(val); S.bg = i < 0 ? 0 : i; break; }
    case "material": if (MATS[val]) S.mat = val; break;
    case "hue": case "accent": S.acc = parseColor(String(val)) || S.acc; break;
    case "viscosity": S.visc = clamp(+val, 0, 1); break;
    case "glow": S.glow = clamp(+val, 0, 3); break;
    case "pigment": S.pig = PIGS[val] ? Object.keys(PIGS).indexOf(val) : clamp(+val || 0, 0, 3); break;
    case "overflow": S.over = clamp(+val, 0, 30); break;
    case "bounce": if (val === "auto") S.bounceAuto = true; else { S.bounceAuto = false; S.bounce = clamp(+val, 0, 1); } break;
    case "clicks": S.clicks = !!val; break;
    case "haze": S.hazeTo = clamp(+val, 0, 1); break;
    case "warm": S.warmTo = clamp(+val, 0, 1); break;
    case "wet": case "rain": S.wetTo = clamp(+val, 0, 1); break;
    case "gravity": goo.gravity = clamp(+val, 0, 3); break;
    case "reform": goo.reform = clamp(+val, 0.05, 4); break;
  }
  return api;
}
function get(key) {
  return { room: S.ambTo, surface: SURFACES[S.bg], material: S.mat, accent: S.acc.slice(), viscosity: S.visc, glow: S.glow, pigment: S.pig,
    overflow: S.over, bounce: S.bounceAuto ? "auto" : S.bounce, haze: S.hazeTo, warm: S.warmTo, wet: S.wetTo, gravity: goo.gravity, reform: goo.reform }[key];
}
const api = {
  version: "1.0.0",
  materials: MATS, hues: HUES, pigments: PIGS, surfaces: SURFACES,
  set, get,
  /** add or replace a material: Matterism.material("frost", { gain: 0, dens: .1, refr: 2, state: 1, rough: .4 }) */
  material(name, d) { MATS[name] = { ...M0, name, group: "Custom", ...d }; return api; },
  ripple(x, y, a) { addRipple(x, y, a); return api; },
  poke(x, y, p) { poke(x, y, p); return api; },
  smear(x, y, vx, vy) { smear(x, y, vx, vy); return api; },
  flare(el) { const g = byEl.get(el); if (g) g.flare = 1; return api; },
  refresh() { scan(document.body); queueAtlas(); return api; },
  onFrame(fn) { hooks.push(fn); return () => hooks.splice(hooks.indexOf(fn), 1); },
  pour(el) { addGel(el); return api; },
  supported: !!gl,
};
window.Matterism = api;
// the system began as Lumorphism; pages written for that name keep working
window.Lumorphism = api;

function start() {
  set({ room: opt("room", "light"), surface: opt("surface", "table"), material: opt("material", "glow"), viscosity: opt("viscosity", 0.7),
    glow: opt("glow", 1), overflow: opt("overflow", 7), bounce: opt("bounce", "auto"), haze: opt("haze", 0), warm: opt("warm", 0), wet: opt("wet", 0) });
  if (opt("hue")) set("hue", opt("hue"));
  S.amb = S.ambTo; S.haze = S.hazeTo; S.warm = S.warmTo; S.wet = S.wetTo;
  if (!cv.isConnected) document.body.prepend(cv);
  resize(); atlasW = innerWidth;
  scan(document.body);
  mo.observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ["data-t", "data-glow", "data-hue", "data-mat", "data-matter", "data-matter-text", "data-lum", "data-lum-text", "data-gain", "data-reach", "data-e", "data-rim", "data-pig", "data-dens", "data-refr", "data-metal", "data-milk", "data-state", "data-rough", "data-spec", "data-tint", "data-overflow", "data-bounce", "data-z", "class"] });
  if (document.fonts) document.fonts.ready.then(queueAtlas);
  requestAnimationFrame(frame);
  document.dispatchEvent(new CustomEvent("matterism:ready", { detail: api }));
}
if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start();
})();
