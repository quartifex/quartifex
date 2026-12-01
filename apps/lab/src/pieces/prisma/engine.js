// Prisma: a solid of clear glass. Each colour of light bends by a different amount on the way
// through, so the edges split into a spectrum. WebGL 2; ray-marched, three rays a pixel.
import { rotation, setup } from "../gl.js";

const FS = `#version 300 es
precision highp float;
in vec2 vUv; out vec4 o;
uniform vec2 uRes;
uniform mat3 uRot;
uniform float uForm, uIor, uDisp, uPaper;
float cap(vec3 p, vec3 a, float r){ float h = clamp(dot(p, a)/dot(a, a), -1.0, 1.0); return length(p - a*h) - r; }
float smin(float a, float b, float k){ float h = max(k - abs(a - b), 0.0)/k; return min(a, b) - h*h*k*0.25; }
float map(vec3 p){
  p = uRot*p;
  if (uForm < 0.5){
    // three bars crossed in a plane: a six-armed star
    float d = cap(p, vec3(0.78, 0.0, 0.0), 0.2);
    d = smin(d, cap(p, vec3(0.39, 0.675, 0.0), 0.2), 0.08);
    d = smin(d, cap(p, vec3(-0.39, 0.675, 0.0), 0.2), 0.08);
    return d;
  }
  if (uForm < 1.5) return length(vec2(length(p.xy) - 0.58, p.z)) - 0.24;
  if (uForm < 2.5){ vec3 q = abs(p) - 0.46; return length(max(q, 0.0)) + min(max(q.x, max(q.y, q.z)), 0.0) - 0.1; }
  return length(p) - 0.7 + 0.09*sin(p.x*7.0)*sin(p.y*7.0)*sin(p.z*7.0);
}
vec3 normal(vec3 p){
  vec2 e = vec2(0.0015, -0.0015);
  return normalize(e.xyy*map(p + e.xyy) + e.yyx*map(p + e.yyx) + e.yxy*map(p + e.yxy) + e.xxx*map(p + e.xxx));
}
vec3 paper(){ return mix(vec3(0.87, 0.875, 0.85), vec3(0.06, 0.06, 0.07), uPaper); }
// the room the glass sees: paper, a window, a dark doorway, a strip of sky
vec3 room(vec3 d){
  vec3 c = paper();
  c = mix(c, vec3(1.4), smoothstep(0.82, 0.9, dot(d, normalize(vec3(-0.5, 0.7, 0.5)))));
  c = mix(c, vec3(0.03, 0.03, 0.05), smoothstep(0.1, 0.0, abs(d.x + 0.55))*step(-0.3, d.y)*0.9);
  c = mix(c, vec3(0.03, 0.03, 0.05), smoothstep(0.86, 0.9, dot(d, normalize(vec3(0.7, -0.3, -0.6)))));
  c = mix(c, vec3(1.2, 1.25, 1.4), smoothstep(0.08, 0.0, abs(d.y - 0.45))*step(0.0, d.x)*0.8);
  c = mix(c, vec3(0.02), smoothstep(0.05, 0.0, abs(d.y + 0.5))*0.7);
  c = mix(c, vec3(0.03, 0.03, 0.05), smoothstep(0.07, 0.0, abs(d.x - 0.3))*step(d.y, 0.2)*0.85);
  return c;
}
float through(vec3 ro, vec3 rd, vec3 n, float ior, int ch){
  vec3 d = refract(rd, n, 1.0/ior);
  vec3 p = ro - n*0.004;
  float t = 0.0;
  for (int i = 0; i < 40; i++){ float h = -map(p + d*t); if (h < 0.001) break; t += max(h, 0.003); if (t > 3.0) break; }
  vec3 q = p + d*t;
  vec3 n2 = -normal(q);
  vec3 outD = refract(d, n2, ior);
  if (dot(outD, outD) < 0.01) outD = reflect(d, n2);
  vec3 c = room(outD);
  return (ch == 0 ? c.r : ch == 1 ? c.g : c.b)*exp(-t*0.08);
}
void main(){
  vec2 uv = (vUv*uRes*2.0 - uRes)/uRes.y;
  vec3 ro = vec3(0.0, 0.0, -2.9), rd = normalize(vec3(uv, 2.6));
  vec3 col = paper();
  // a soft shadow on the paper beneath
  col *= 1.0 - 0.22*exp(-dot(uv - vec2(0.05, -0.12), uv - vec2(0.05, -0.12))*2.2)*(1.0 - uPaper);
  float t = 2.0; bool hit = false;
  for (int i = 0; i < 80; i++){ float h = map(ro + rd*t); if (h < 0.001){ hit = true; break; } t += h; if (t > 5.5) break; }
  if (hit){
    vec3 p = ro + rd*t, n = normal(p);
    float fres = 0.04 + 0.96*pow(1.0 - max(dot(-rd, n), 0.0), 5.0);
    vec3 inside = vec3(through(p, rd, n, uIor - uDisp, 0), through(p, rd, n, uIor, 1), through(p, rd, n, uIor + uDisp, 2));
    col = mix(inside, room(reflect(rd, n)), fres);
  }
  o = vec4(pow(col, vec3(0.9)), 1.0);
}`;

const FORMS = ["Star", "Ring", "Cube", "Pebble"];

export function createPrisma(canvas, options) {
  const g = setup(canvas, { dprCap: 1.25 });
  const { pointer } = g;
  const prog = g.program(FS);
  const P = { form: 0, ior: 1.45, disp: 0.1, spin: true, dark: false };
  let ax = 0.5;
  let ay = 0.3;
  let paper = 0;
  canvas.style.cursor = "grab";
  pointer.onMove = () => {
    if (pointer.down) {
      ay += (pointer.x - pointer.px) * 5;
      ax -= (pointer.y - pointer.py) * 5;
    }
  };
  options.onReadout("one white light in\nevery colour out");
  g.loop((dt) => {
    if (P.spin && !pointer.down && !options.reducedMotion) {
      ay += dt * 0.35;
      ax += dt * 0.13;
    }
    paper += ((P.dark ? 1 : 0) - paper) * (1 - Math.exp(-dt * 4));
    g.into(null);
    prog.use({
      uRes: [canvas.width, canvas.height],
      uRot: rotation(ax, ay),
      uForm: P.form,
      uIor: P.ior,
      uDisp: P.disp,
      uPaper: paper,
    });
    g.quad();
  });
  return {
    controls: [
      { type: "select", key: "form", label: "Form", options: FORMS, value: "Star" },
      {
        type: "range",
        key: "disp",
        label: "Splitting",
        min: 0,
        max: 0.16,
        step: 0.001,
        value: 0.1,
      },
      {
        type: "range",
        key: "ior",
        label: "Glass density",
        min: 1.1,
        max: 1.9,
        step: 0.01,
        value: 1.45,
      },
      { type: "toggle", key: "spin", label: "Turn slowly", value: true },
      { type: "toggle", key: "dark", label: "Dark room", value: false },
    ],
    set(key, value) {
      if (key === "form") P.form = FORMS.indexOf(value);
      else if (key in P) P[key] = value;
    },
    setSound() {},
    dispose: g.dispose,
  };
}
