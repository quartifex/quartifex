// Fractura: a porcelain plate, dropped. It breaks along its own grain, in slow motion, and can be
// put back together with seams of gold, as in kintsugi. WebGL 2; one fragment shader.
import { setup } from "../gl.js";

const FS = `#version 300 es
precision highp float;
in vec2 vUv; out vec4 o;
uniform vec2 uRes, uHit;
uniform float uT, uGold, uSeed, uPattern;
const float G = 4.5;   // shards across the plate's radius
vec2 hash2(vec2 p){ p = vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3))); return fract(sin(p + uSeed)*43758.5453); }
vec2 seedOf(vec2 c){ return c + 0.15 + 0.7*hash2(c); }
// which shard a point of the whole plate belongs to, and how near it is to a crack
vec3 shardAt(vec2 p){
  vec2 g = floor(p*G); float best = 9.0, second = 9.0; vec2 id = g;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++){
    vec2 c = g + vec2(x, y);
    float d = length(p*G - seedOf(c));
    if (d < best){ second = best; best = d; id = c; } else if (d < second) second = d;
  }
  return vec3(id, second - best);
}
vec3 glaze(vec2 p, float edge){
  float r = length(p);
  vec3 white = vec3(0.93, 0.94, 0.95);
  vec3 blue = uPattern < 0.5 ? vec3(0.1, 0.2, 0.55) : uPattern < 1.5 ? vec3(0.6, 0.12, 0.1) : vec3(0.1, 0.35, 0.3);
  float a = atan(p.y, p.x);
  float ring = smoothstep(0.012, 0.004, abs(r - 0.9)) + smoothstep(0.008, 0.002, abs(r - 0.62)) + smoothstep(0.006, 0.002, abs(r - 0.58));
  float petals = smoothstep(0.03, 0.0, abs(r - (0.76 + 0.06*cos(a*16.0)))) + smoothstep(0.05, 0.0, length(vec2(fract(a*8.0/6.2831853) - 0.5, (r - 0.76)*3.0)) - 0.12)*0.8;
  float centre = smoothstep(0.02, 0.0, abs(r - (0.2 + 0.08*cos(a*6.0))))*step(r, 0.4) + smoothstep(0.07, 0.05, r);
  vec3 col = mix(white, blue, clamp(ring + petals + centre, 0.0, 1.0));
  // the well of the plate, and its rim
  float well = smoothstep(0.5, 0.66, r);
  col *= 0.86 + 0.14*well + 0.06*p.y;
  col *= 1.0 - 0.25*smoothstep(0.93, 1.0, r);
  // old breaks, mended in gold
  float seam = smoothstep(0.05, 0.0, edge);
  vec3 gold = vec3(1.0, 0.72, 0.25)*(0.7 + 0.5*sin(p.x*40.0 + p.y*27.0));
  return mix(col, gold, seam*uGold);
}
void main(){
  vec2 uv = (vUv*uRes*2.0 - uRes)/uRes.y * 1.25;
  // a linen cloth
  vec2 w = gl_FragCoord.xy;
  vec3 col = vec3(0.2, 0.19, 0.18)*(0.92 + 0.08*sin(w.x*1.3)*sin(w.y*1.3));
  col *= 1.0 - 0.3*dot(uv*0.5, uv*0.5);
  float shadow = 0.0; vec3 top = vec3(0.0); float topA = 0.0; float topZ = -1.0;
  float t = uT;
  for (int cy = -5; cy <= 5; cy++) for (int cx = -5; cx <= 5; cx++){
    vec2 c = vec2(cx, cy);
    vec2 s = seedOf(c)/G;
    if (length(s) > 1.12) continue;
    vec2 h = hash2(c + 3.0);
    // thrown outward from where it struck; nearer shards go further
    vec2 away = s - uHit; float dist = length(away) + 0.05;
    vec2 vel = normalize(away + (h - 0.5)*0.4)*(0.5 + 0.9*h.x)/(0.35 + dist);
    float ease = 1.0 - exp(-t*2.2);
    vec2 off = vel*ease*0.42;
    float ang = (h.y - 0.5)*5.0*ease/(0.4 + dist);
    float lift = sin(min(t*1.6, 3.14159))*0.5*(0.5 + h.x);   // it leaves the cloth, then lies on it
    vec2 q = uv - s - off;
    float ca = cos(-ang), sa = sin(-ang);
    vec2 p = vec2(ca*q.x - sa*q.y, sa*q.x + ca*q.y)/(1.0 + lift*0.12) + s;
    vec2 qs = uv - s - off - vec2(0.03, -0.04)*(0.3 + lift*2.0)*step(0.001, t);
    vec2 ps = vec2(ca*qs.x - sa*qs.y, sa*qs.x + ca*qs.y) + s;
    if (length(ps) < 1.0){ vec3 k = shardAt(ps); if (k.xy == c) shadow = max(shadow, 0.5*step(0.001, t) + 0.0); }
    if (length(p) < 1.0){
      vec3 k = shardAt(p);
      if (k.xy == c){
        float z = lift + h.x*0.01;
        if (z > topZ){
          topZ = z;
          vec3 g = glaze(p, k.z);
          // a chipped white edge where it broke
          g = mix(g, vec3(0.97), smoothstep(0.035, 0.0, k.z)*step(0.02, t)*(1.0 - uGold));
          top = g*(1.0 + lift*0.15); topA = 1.0;
        }
      }
    }
  }
  // the whole plate casts a soft shadow too
  float under = smoothstep(1.08, 0.98, length(uv - vec2(0.02, -0.03)))*0.45*(1.0 - step(0.001, t));
  col *= 1.0 - max(shadow, under);
  col = mix(col, top, topA);
  o = vec4(pow(col, vec3(0.95)), 1.0);
}`;

const PATTERNS = ["Cobalt", "Oxblood", "Celadon"];

export function createFractura(canvas, options) {
  const g = setup(canvas, { dprCap: 1.25 });
  const { pointer } = g;
  const prog = g.program(FS);
  const P = { slow: 0.35, pattern: 0 };
  let t = 0;
  let dir = 0;
  let gold = 0;
  let seed = 1;
  let breaks = 0;
  const hit = [0.1, 0.05];
  let shown = "";
  const say = () => {
    const text =
      breaks === 0
        ? "whole\nclick to drop it"
        : `broken ${breaks} ${breaks === 1 ? "time" : "times"}\n${dir < 0 || t === 0 ? "mended with gold" : "click again to mend"}`;
    if (text !== shown) {
      shown = text;
      options.onReadout(text);
    }
  };
  function drop(x, y) {
    if (t > 0 && dir >= 0) {
      dir = -1; // gather the pieces
      return;
    }
    if (t === 0) {
      // a mended plate breaks somewhere new
      if (breaks > 0) seed = 1 + Math.random() * 50;
      gold = 0;
      hit[0] = x;
      hit[1] = y;
      dir = 1;
      breaks++;
    }
  }
  pointer.onDown = () => {
    const aspect = canvas.width / canvas.height;
    drop((pointer.x * 2 - 1) * aspect * 1.25, (pointer.y * 2 - 1) * 1.25);
  };
  canvas.style.cursor = "pointer";
  g.loop((dt) => {
    const rate = options.reducedMotion ? 3 : P.slow;
    if (dir > 0) t = Math.min(4, t + dt * rate);
    else if (dir < 0) {
      t = Math.max(0, t - dt * rate * Math.max(0.35, t));
      if (t < 0.003) {
        t = 0;
        dir = 0;
      }
    }
    if (dir < 0 || (t === 0 && breaks > 0)) gold = Math.min(1, gold + dt * 0.8);
    g.into(null);
    prog.use({
      uRes: [canvas.width, canvas.height],
      uHit: hit,
      uT: t,
      uGold: gold,
      uSeed: seed,
      uPattern: P.pattern,
    });
    g.quad();
    say();
  });
  return {
    controls: [
      { type: "select", key: "pattern", label: "Glaze", options: PATTERNS, value: "Cobalt" },
      {
        type: "range",
        key: "slow",
        label: "Speed of time",
        min: 0.05,
        max: 2,
        step: 0.01,
        value: 0.35,
      },
      { type: "action", key: "drop", label: "Drop it" },
      { type: "action", key: "mend", label: "Mend it" },
      { type: "action", key: "fresh", label: "A new plate" },
    ],
    set(key, value) {
      if (key === "pattern") P.pattern = PATTERNS.indexOf(value);
      else if (key === "drop") {
        if (t === 0) drop((Math.random() - 0.5) * 0.8, (Math.random() - 0.5) * 0.8);
      } else if (key === "mend") {
        if (t > 0) dir = -1;
      } else if (key === "fresh") {
        t = 0;
        dir = 0;
        gold = 0;
        breaks = 0;
        seed = 1 + Math.random() * 50;
      } else if (key in P) P[key] = value;
    },
    setSound() {},
    dispose: g.dispose,
  };
}
