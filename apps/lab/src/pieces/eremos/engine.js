// Eremos: a sea of dunes that marches with the wind. Each crest has a long windward slope and a
// short steep lee, as real dunes do. WebGL 2; the sand is a height field, ray-marched.
import { setup } from "../gl.js";

const FS = `#version 300 es
precision highp float;
in vec2 vUv; out vec4 o;
uniform vec2 uRes;
uniform float uTime, uWind, uSun, uHeight, uDrift;
float hash(vec2 p){ p = fract(p*vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x*p.y); }
float noise(vec2 x){ vec2 i = floor(x), f = fract(x); f = f*f*(3.0 - 2.0*f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
// one train of dunes: gentle up the wind side, steep down the lee
float train(vec2 p, vec2 dir, float freq, float phase, float warp){
  float x = dot(p, dir)*freq - phase + (noise(p*0.35 + phase*0.05) - 0.5)*warp;
  float s = fract(x/6.2831853);
  float up = smoothstep(0.0, 0.78, s), down = 1.0 - smoothstep(0.78, 1.0, s);
  float along = 0.6 + 0.4*noise(vec2(dot(p, vec2(-dir.y, dir.x))*0.25, floor(x/6.2831853)));
  return up*down*along;
}
float land(vec2 p, float detail){
  vec2 d = vec2(cos(uWind), sin(uWind));
  float t = uDrift;
  float h = train(p, d, 0.42, t, 5.0)*1.0;
  h += train(p + 13.0, normalize(d + vec2(0.25, -0.2)), 0.95, t*1.7, 3.0)*0.32;
  h *= uHeight;
  if (detail > 0.5){
    // wind ripples
    h += sin(dot(p, d)*38.0 - t*9.0 + noise(p*2.0)*5.0)*0.006;
  }
  return h;
}
void main(){
  vec2 uv = (vUv*uRes*2.0 - uRes)/uRes.y;
  vec3 ro = vec3(uTime*0.25, 1.55, uTime*0.12);
  vec3 rd = normalize(vec3(uv.x, uv.y*0.9 - 0.42, 1.5));
  float sunA = uSun*1.5708;
  vec3 sun = normalize(vec3(cos(2.1)*cos(sunA), sin(sunA) + 0.03, sin(2.1)*cos(sunA)));
  float warm = 1.0 - smoothstep(0.1, 0.7, uSun);
  vec3 sunCol = mix(vec3(1.0, 0.95, 0.85), vec3(1.0, 0.5, 0.22), warm);
  vec3 skyTop = mix(vec3(0.22, 0.45, 0.8), vec3(0.2, 0.2, 0.42), warm);
  vec3 skyLow = mix(vec3(0.75, 0.82, 0.9), vec3(1.0, 0.62, 0.4), warm);
  vec3 sky = mix(skyLow, skyTop, smoothstep(-0.05, 0.6, rd.y)) + sunCol*pow(max(dot(rd, sun), 0.0), 300.0)*3.0 + sunCol*0.25*pow(max(dot(rd, sun), 0.0), 8.0);
  vec3 col = sky;
  float t = 0.0; bool hit = false;
  for (int i = 0; i < 110; i++){
    vec3 p = ro + rd*t;
    float d = p.y - land(p.xz, 0.0);
    if (d < 0.002*t){ hit = true; break; }
    t += d*0.5 + 0.004*t;
    if (t > 70.0) break;
  }
  if (hit){
    vec3 p = ro + rd*t;
    float e = 0.01 + 0.002*t;
    float h0 = land(p.xz, 1.0);
    vec3 n = normalize(vec3(h0 - land(p.xz + vec2(e, 0.0), 1.0), e, h0 - land(p.xz + vec2(0.0, e), 1.0)));
    // shadow: walk toward the sun
    float sh = 1.0; float st = 0.05;
    for (int i = 0; i < 26; i++){
      vec3 q = p + sun*st;
      float d = q.y - land(q.xz, 0.0);
      sh = min(sh, 10.0*d/st);
      st += max(d, 0.05);
      if (sh < 0.01 || st > 14.0) break;
    }
    sh = clamp(sh, 0.0, 1.0);
    vec3 sand = mix(vec3(0.82, 0.58, 0.34), vec3(0.93, 0.72, 0.46), noise(p.xz*0.7));
    sand *= 0.96 + 0.08*hash(floor(p.xz*220.0));
    float dif = max(dot(n, sun), 0.0)*sh;
    col = sand*(sunCol*dif*1.25 + skyTop*0.28*(0.6 + 0.4*n.y) + skyLow*0.08);
    // a glint of grains facing the sun
    col += sunCol*pow(max(dot(reflect(rd, n), sun), 0.0), 24.0)*0.12*sh;
    col = mix(col, skyLow, 1.0 - exp(-t*t*0.00045));
  }
  col = pow(col, vec3(0.92));
  col *= 1.0 - 0.25*dot(uv*0.5, uv*0.5);
  o = vec4(col, 1.0);
}`;

export function createEremos(canvas, options) {
  const g = setup(canvas, { dprCap: 1.25 });
  const { pointer } = g;
  const prog = g.program(FS);
  const P = { wind: 0.5, strength: 1, sun: 0.3, height: 1, steer: true };
  let wind = 0.5;
  let drift = 0;
  let t = 0;
  let shown = "";
  const compass = [
    "east",
    "north-east",
    "north",
    "north-west",
    "west",
    "south-west",
    "south",
    "south-east",
  ];
  g.loop((dt) => {
    const k = options.reducedMotion ? 0.1 : 1;
    t += dt * k;
    const want = P.steer && pointer.inside ? (pointer.x - 0.5) * 2.6 + 0.5 : P.wind;
    wind += (want - wind) * (1 - Math.exp(-dt * 0.8));
    drift += dt * P.strength * 0.5 * k;
    g.into(null);
    prog.use({
      uRes: [canvas.width, canvas.height],
      uTime: t,
      uWind: wind,
      uSun: P.sun,
      uHeight: P.height,
      uDrift: drift,
    });
    g.quad();
    const dir = compass[((Math.round((wind / (Math.PI * 2)) * 8) % 8) + 8) % 8];
    const text = `wind to the ${dir}\nthe dunes follow`;
    if (text !== shown) {
      shown = text;
      options.onReadout(text);
    }
  });
  return {
    controls: [
      {
        type: "range",
        key: "wind",
        label: "Wind direction",
        min: -1.5,
        max: 2.5,
        step: 0.01,
        value: 0.5,
      },
      {
        type: "range",
        key: "strength",
        label: "Wind strength",
        min: 0,
        max: 4,
        step: 0.01,
        value: 1,
      },
      { type: "range", key: "sun", label: "Sun height", min: 0.04, max: 1, step: 0.01, value: 0.3 },
      {
        type: "range",
        key: "height",
        label: "Dune height",
        min: 0.3,
        max: 1.8,
        step: 0.01,
        value: 1,
      },
      { type: "toggle", key: "steer", label: "Pointer steers the wind", value: true },
    ],
    set(key, value) {
      if (key in P) P[key] = value;
    },
    setSound() {},
    dispose: g.dispose,
  };
}
