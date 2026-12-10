// Ferrum: ferrofluid. A black liquid full of iron rises into a crown of spikes wherever a magnet
// comes near. WebGL 2; the surface is a height field, ray-marched, lit by studio lights. The
// liquid lies in a round pool on a stone table.
import { setup } from "../gl.js";

const FS = `#version 300 es
precision highp float;
in vec2 vUv; out vec4 o;
uniform vec2 uRes;
uniform vec3 uM1, uM2;   // magnet x, z, strength
uniform float uFine, uTime, uTint;
vec4 hexCell(vec2 p){
  vec2 r = vec2(1.0, 1.7320508), h = r*0.5;
  vec2 a = mod(p, r) - h, b = mod(p - h, r) - h;
  vec2 gv = dot(a, a) < dot(b, b) ? a : b;
  return vec4(gv, p - gv);
}
const float POOL = 2.15;
float field(vec2 c){
  vec2 a = c - uM1.xy, b = c - uM2.xy;
  return uM1.z*exp(-dot(a, a)*0.7) + uM2.z*exp(-dot(b, b)*0.7);
}
float surf(vec2 p){
  vec4 hc = hexCell(p*uFine);
  vec2 centre = hc.zw/uFine;
  float B = field(centre);
  float d = length(hc.xy);
  // each spike is a sharp cone with a rounded foot, taller and keener where the field is strong
  float cone = max(1.0 - d/0.6, 0.0);
  float spike = mix(cone*cone, pow(cone, 2.6), 0.5);
  float grow = smoothstep(0.1, 0.42, B);
  float pool = smoothstep(POOL + 0.1, POOL - 0.12, length(p));
  float liquid = field(p)*0.16 + spike*grow*min(B, 1.2)*0.72 + 0.004*sin(p.x*3.0 + uTime)*sin(p.y*2.3 - uTime*0.7);
  // the liquid lies in a shallow pool; outside it is the table
  return mix(-0.05, liquid + 0.02*smoothstep(POOL - 0.6, POOL - 0.1, length(p)), pool);
}
vec3 studio(vec3 d){
  // two soft boxes and a strip, on black
  vec3 c = vec3(0.012);
  float a = smoothstep(0.86, 0.93, dot(d, normalize(vec3(-0.6, 0.7, 0.3))));
  float b = smoothstep(0.9, 0.95, dot(d, normalize(vec3(0.7, 0.5, -0.4))));
  float strip = smoothstep(0.05, 0.0, abs(d.y - 0.25))*smoothstep(-0.2, 0.6, d.z);
  c += vec3(1.0, 0.97, 0.92)*a*2.2 + mix(vec3(0.7, 0.85, 1.0), vec3(1.0, 0.6, 0.3), uTint)*b*1.6 + vec3(0.9)*strip*0.7;
  c += vec3(0.85, 0.9, 1.0)*smoothstep(0.7, 0.97, d.y)*1.1;
  c += vec3(0.5, 0.52, 0.56)*smoothstep(0.22, 0.0, abs(d.y - 0.08))*0.55;
  c += mix(vec3(0.1, 0.13, 0.2), vec3(0.2, 0.1, 0.06), uTint)*max(d.y, 0.0)*0.6;
  // a wide soft box overhead and a long strip low behind, which rim every spike
  c += vec3(0.95, 0.97, 1.0)*smoothstep(0.3, 0.8, d.y)*0.9;
  c += mix(vec3(0.8, 0.9, 1.0), vec3(1.0, 0.75, 0.5), uTint)*smoothstep(0.16, 0.0, abs(d.y - 0.14))*smoothstep(-0.1, 0.5, d.z)*2.4;
  return c;
}
void main(){
  vec2 uv = (vUv*uRes*2.0 - uRes)/uRes.y;
  vec3 ro = vec3(0.0, 1.5, -3.25);
  vec3 cw = normalize(vec3(0.0, 0.12, -0.2) - ro), cu = normalize(cross(cw, vec3(0, 1, 0))), cv = cross(cu, cw);
  vec3 rd = normalize(uv.x*cu + uv.y*cv + 2.3*cw);
  float t = 0.0;
  bool hit = false;
  for (int i = 0; i < 240; i++){
    vec3 p = ro + rd*t;
    float d = p.y - surf(p.xz);
    if (d < 0.0015 + t*0.0006){ hit = true; break; }
    t += d*0.2;
    if (t > 22.0) break;
  }
  // a dim studio wall behind, so the table has an end
  vec3 col = vec3(0.02, 0.021, 0.026)*smoothstep(-0.05, 0.5, rd.y) + vec3(0.05, 0.052, 0.06)*exp(-abs(rd.y - 0.02)*14.0);
  if (hit){
    vec3 p = ro + rd*t;
    float e = 0.004 + t*0.0016;
    float h0 = surf(p.xz);
    vec3 n = normalize(vec3(h0 - surf(p.xz + vec2(e, 0.0)), e, h0 - surf(p.xz + vec2(0.0, e))));
    float fres = 0.16 + 0.84*pow(1.0 - max(dot(-rd, n), 0.0), 4.0);
    float wet = smoothstep(POOL + 0.06, POOL - 0.04, length(p.xz));
    vec3 liquid = studio(reflect(rd, n))*fres + vec3(0.004, 0.004, 0.006);
    // the table: dark stone that takes a soft, dim reflection, and darkens under the pool's lip
    vec3 stone = vec3(0.022, 0.023, 0.027) + studio(reflect(rd, vec3(0.0, 1.0, 0.0)))*0.035*(0.3 + 0.7*pow(1.0 - max(-rd.y, 0.0), 3.0));
    stone *= 0.45 + 0.55*smoothstep(POOL, POOL + 0.7, length(p.xz));
    vec3 lit = mix(stone, liquid, wet);
    col = mix(col, lit, smoothstep(16.0, 5.0, length(p.xz)));
  }
  col = 1.0 - exp(-col*2.1);
  col = pow(col, vec3(0.8));
  col *= 1.0 - 0.28*dot(uv*0.6, uv*0.6);
  o = vec4(col, 1.0);
}`;

export function createFerrum(canvas, options) {
  const g = setup(canvas, { dprCap: 1.25 });
  const { pointer } = g;
  const prog = g.program(FS);
  const P = { strength: 1, fine: 5, second: true, tint: 0 };
  const m = [0, 0];
  let t = 0;
  canvas.style.cursor = "none";
  options.onReadout("one magnet in your hand\nanother wandering");
  g.loop((dt) => {
    t += dt * (options.reducedMotion ? 0.2 : 1);
    // the pointer, laid on the liquid's plane
    const aspect = canvas.width / canvas.height;
    const tx = pointer.inside ? (pointer.x - 0.5) * 2.6 * aspect : Math.sin(t * 0.5) * 0.9;
    const tz = pointer.inside ? (pointer.y - 0.4) * 4.4 : Math.cos(t * 0.37) * 0.6;
    m[0] += (tx - m[0]) * (1 - Math.exp(-dt * 6));
    m[1] += (tz - m[1]) * (1 - Math.exp(-dt * 6));
    g.into(null);
    prog.use({
      uRes: [canvas.width, canvas.height],
      uM1: [m[0], m[1], P.strength * (pointer.down ? 1.5 : 1)],
      uM2: [
        Math.cos(t * 0.31) * 1.3,
        Math.sin(t * 0.43) * 0.8 + 0.5,
        P.second ? P.strength * 0.8 : 0,
      ],
      uFine: P.fine,
      uTime: t,
      uTint: P.tint,
    });
    g.quad();
  });
  return {
    controls: [
      {
        type: "range",
        key: "strength",
        label: "Magnet strength",
        min: 0,
        max: 1.6,
        step: 0.01,
        value: 1,
      },
      {
        type: "range",
        key: "fine",
        label: "Spike fineness",
        min: 2.5,
        max: 9,
        step: 0.01,
        value: 5,
      },
      { type: "range", key: "tint", label: "Warm light", min: 0, max: 1, step: 0.01, value: 0 },
      { type: "toggle", key: "second", label: "A second magnet", value: true },
    ],
    set(key, value) {
      if (key in P) P[key] = value;
    },
    setSound() {},
    dispose: g.dispose,
  };
}
