// Abyssus: an endless flight through a fractal of spheres folded into spheres.
// WebGL 2; one fragment shader marches a ray for every pixel.
import { setup } from "../gl.js";

const FS = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 o;
uniform vec2 uRes, uLook;
uniform float uTime, uShape, uPalette, uFog;
vec4 orb;
float map(vec3 p){
  float scale = 1.0;
  orb = vec4(1000.0);
  for (int i = 0; i < 8; i++){
    p = -1.0 + 2.0*fract(0.5*p + 0.5);
    float r2 = dot(p, p);
    orb = min(orb, vec4(abs(p), r2));
    float k = uShape / r2;
    p *= k; scale *= k;
  }
  return 0.25*abs(p.y)/scale;
}
float march(vec3 ro, vec3 rd){
  float t = 0.01;
  for (int i = 0; i < 160; i++){
    float h = map(ro + rd*t);
    if (h < 0.0004*t || t > 30.0) break;
    t += h;
  }
  return t;
}
vec3 normal(vec3 p, float t){
  vec2 e = vec2(1.0, -1.0)*0.5773*0.0006*t;
  return normalize(e.xyy*map(p + e.xyy) + e.yyx*map(p + e.yyx) + e.yxy*map(p + e.yxy) + e.xxx*map(p + e.xxx));
}
vec3 path(float t){ return vec3(2.8*cos(0.1 + 0.33*t), 0.4 + 0.3*cos(0.37*t), 2.8*cos(0.5 + 0.35*t)); }
void main(){
  vec2 uv = (vUv*uRes*2.0 - uRes)/uRes.y;
  float t = uTime*0.25;
  vec3 ro = path(t);
  vec3 ta = path(t + 0.6) + vec3(uLook.x, uLook.y, 0.0)*1.2;
  float roll = 0.3*cos(0.1*t);
  vec3 cw = normalize(ta - ro);
  vec3 cu = normalize(cross(cw, vec3(sin(roll), cos(roll), 0.0)));
  vec3 cv = cross(cu, cw);
  vec3 rd = normalize(uv.x*cu + uv.y*cv + 1.7*cw);
  float d = march(ro, rd);
  vec4 tra = orb;
  vec3 a = uPalette < 0.5 ? vec3(1.0, 0.55, 0.2) : uPalette < 1.5 ? vec3(0.25, 0.7, 1.0) : vec3(0.85, 0.85, 0.9);
  vec3 b = uPalette < 0.5 ? vec3(0.9, 0.15, 0.3) : uPalette < 1.5 ? vec3(0.5, 0.3, 1.0) : vec3(0.35, 0.4, 0.5);
  vec3 col = vec3(0.0);
  if (d < 30.0){
    vec3 p = ro + rd*d;
    vec3 n = normal(p, d);
    vec3 l1 = normalize(vec3(0.58, 0.58, -0.58));
    float key = clamp(dot(l1, n), 0.0, 1.0);
    float back = clamp(0.2 + 0.8*dot(-l1.xzy, n), 0.0, 1.0);
    float ao = pow(clamp(tra.w*2.0, 0.0, 1.0), 1.2);
    vec3 base = vec3(0.8);
    base = mix(base, a, clamp(6.0*tra.y, 0.0, 1.0));
    base = mix(base, b, pow(clamp(1.0 - 2.0*tra.z, 0.0, 1.0), 8.0));
    col = base*(vec3(0.4)*ao + key*vec3(1.0, 0.95, 0.85)*ao*1.1 + back*b*0.35*ao);
    col = mix(col, b*0.06, 1.0 - exp(-uFog*0.12*d*d));
  }
  col = sqrt(col);
  col *= 1.0 - 0.35*dot(uv*0.6, uv*0.6);
  o = vec4(col, 1.0);
}`;

const PALETTES = ["Ember", "Abyss", "Marble"];

export function createAbyssus(canvas, options) {
  const g = setup(canvas, { dprCap: 1.25 });
  const { pointer } = g;
  const prog = g.program(FS);
  const P = { speed: 1, shape: 1.18, palette: 0, fog: 1, steer: true };
  let t = 12;
  const look = [0, 0];
  let fallen = 0;
  let shown = "";
  g.loop((dt) => {
    const step = dt * P.speed * (options.reducedMotion ? 0.1 : 1);
    t += step;
    fallen += step;
    const tx = P.steer && pointer.inside ? pointer.x * 2 - 1 : 0;
    const ty = P.steer && pointer.inside ? pointer.y * 2 - 1 : 0;
    look[0] += (tx - look[0]) * (1 - Math.exp(-dt * 2));
    look[1] += (ty - look[1]) * (1 - Math.exp(-dt * 2));
    g.into(null);
    prog.use({
      uRes: [canvas.width, canvas.height],
      uLook: look,
      uTime: t,
      uShape: P.shape,
      uPalette: P.palette,
      uFog: P.fog,
    });
    g.quad();
    const text = `falling for ${Math.floor(fallen)} s\nno floor found`;
    if (text !== shown) {
      shown = text;
      options.onReadout(text);
    }
  });
  return {
    controls: [
      { type: "select", key: "palette", label: "Light", options: PALETTES, value: "Ember" },
      { type: "range", key: "speed", label: "Speed", min: 0, max: 4, step: 0.01, value: 1 },
      {
        type: "range",
        key: "shape",
        label: "Shape",
        min: 1.02,
        max: 1.45,
        step: 0.001,
        value: 1.18,
      },
      { type: "range", key: "fog", label: "Depth haze", min: 0, max: 3, step: 0.01, value: 1 },
      { type: "toggle", key: "steer", label: "Pointer steers", value: true },
    ],
    set(key, value) {
      if (key === "palette") P.palette = PALETTES.indexOf(value);
      else if (key in P) P[key] = value;
    },
    setSound() {},
    dispose: g.dispose,
  };
}
