// Latrunculi: chessmen turned in liquid metal, alone under studio lights on black glass.
// WebGL 2; each piece is a profile spun round its axis, ray-marched. The set stands on a board of
// glass squares, and each piece carries the board in its skin.
import { setup } from "../gl.js";

const FS = `#version 300 es
precision highp float;
in vec2 vUv; out vec4 o;
uniform vec2 uRes, uLight;
uniform float uPiece, uCam, uMetal, uSet;
// The set as it stands on the board: x, z and which piece (0 pawn, 1 rook, 2 bishop, 3 queen, 4 king).
const vec3 SET[7] = vec3[7](
  vec3(-0.5, 0.5, 3.0), vec3(0.5, 0.5, 4.0), vec3(-1.5, 0.5, 2.0), vec3(1.5, 0.5, 1.0),
  vec3(-0.5, -0.5, 0.0), vec3(0.5, -0.5, 0.0), vec3(1.5, -1.5, 0.0));
float smin(float a, float b, float k){ float h = max(k - abs(a - b), 0.0)/k; return min(a, b) - h*h*k*0.25; }
float box2(vec2 p, vec2 b, float r){ vec2 d = abs(p) - b + r; return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0) - r; }
float trap(vec2 p, float r1, float r2, float he){
  vec2 k1 = vec2(r2, he), k2 = vec2(r2 - r1, 2.0*he);
  p.x = abs(p.x);
  vec2 ca = vec2(p.x - min(p.x, (p.y < 0.0) ? r1 : r2), abs(p.y) - he);
  vec2 cb = p - k1 + k2*clamp(dot(k1 - p, k2)/dot(k2, k2), 0.0, 1.0);
  float s = (cb.x < 0.0 && ca.y < 0.0) ? -1.0 : 1.0;
  return s*sqrt(min(dot(ca, ca), dot(cb, cb)));
}
float man(vec3 p, float kind){
  vec2 q = vec2(length(p.xz), p.y);
  float tall = kind < 0.5 ? 0.0 : kind < 2.5 ? 0.18 : 0.38;   // pawn, then rook and bishop, then queen and king
  // foot, waist and collar, common to the set
  float d = box2(q - vec2(0.0, 0.07), vec2(0.36, 0.07), 0.05);
  d = smin(d, length(q - vec2(0.27, 0.19)) - 0.07, 0.05);
  d = smin(d, trap(q - vec2(0.0, 0.5 + tall*0.5), 0.22, 0.11, 0.32 + tall*0.5), 0.12);
  float top = 0.84 + tall;
  d = smin(d, box2(q - vec2(0.0, top), vec2(0.19, 0.022), 0.02), 0.04);
  if (kind < 0.5){
    d = smin(d, length(q - vec2(0.0, top + 0.2)) - 0.19, 0.03);
  } else if (kind < 1.5){
    // rook: a tower with a hollow crown and battlements
    float tower = box2(q - vec2(0.0, top + 0.14), vec2(0.21, 0.14), 0.02);
    float a = atan(p.z, p.x);
    float notch = max(abs(fract(a*6.0/6.2831853) - 0.5) - 0.2, -(p.y - (top + 0.2)));
    tower = max(tower, -max(notch, 0.15 - q.x));
    tower = max(tower, -max(q.x - 0.14, top + 0.17 - p.y));
    d = smin(d, tower, 0.03);
  } else if (kind < 2.5){
    // bishop: a mitre with its cut, and a bead
    vec2 m = q - vec2(0.0, top + 0.2); m.y *= 0.72;
    float mitre = length(m) - 0.17;
    vec3 c = p - vec3(0.09, top + 0.3, 0.0);
    mitre = max(mitre, -(abs(dot(c, normalize(vec3(0.75, 0.66, 0.0)))) - 0.02));
    d = smin(d, mitre, 0.03);
    d = smin(d, length(q - vec2(0.0, top + 0.48)) - 0.05, 0.02);
  } else if (kind < 3.5){
    // queen: a flared crown ringed with beads
    d = smin(d, trap(q - vec2(0.0, top + 0.13), 0.12, 0.2, 0.12), 0.04);
    float a = atan(p.z, p.x);
    float seg = 6.2831853/9.0;
    float aa = mod(a + seg*0.5, seg) - seg*0.5;
    vec3 b = vec3(cos(aa)*q.x, p.y, sin(aa)*q.x) - vec3(0.2, top + 0.27, 0.0);
    d = smin(d, length(b) - 0.045, 0.02);
    d = smin(d, length(q - vec2(0.0, top + 0.3)) - 0.1, 0.03);
  } else {
    // king: a crown and a cross
    d = smin(d, trap(q - vec2(0.0, top + 0.12), 0.13, 0.19, 0.11), 0.04);
    d = smin(d, length(q - vec2(0.0, top + 0.26)) - 0.09, 0.03);
    vec3 c = p - vec3(0.0, top + 0.47, 0.0);
    float cross = min(box2(c.xy, vec2(0.03, 0.13), 0.01), box2(c.xy - vec2(0.0, 0.03), vec2(0.1, 0.03), 0.01));
    d = smin(d, max(cross, abs(c.z) - 0.028), 0.02);
  }
  return d*0.8;
}
float map(vec3 p){
  if (uSet < 0.5) return man(p, uPiece);
  // only the nearest piece is worked out; a step never reaches past the line halfway to the next
  float best = 1e3, next = 1e3;
  vec3 who = SET[0];
  for (int i = 0; i < 7; i++){
    float far = length(p.xz - SET[i].xy);
    if (far < best){ next = best; best = far; who = SET[i]; }
    else next = min(next, far);
  }
  return min(man(p - vec3(who.x, 0.0, who.y), who.z), (next - best)*0.5 + 0.1);
}
vec3 normal(vec3 p){
  vec2 e = vec2(0.0012, -0.0012);
  return normalize(e.xyy*map(p + e.xyy) + e.yyx*map(p + e.yyx) + e.yxy*map(p + e.yxy) + e.xxx*map(p + e.xxx));
}
vec3 studio(vec3 d){
  vec3 c = vec3(0.01);
  vec3 key = normalize(vec3(uLight.x*1.6, 0.6 + uLight.y*0.8, -0.7));
  c += vec3(1.0, 0.98, 0.95)*smoothstep(0.8, 0.93, dot(d, key))*3.0;
  c += vec3(0.75, 0.85, 1.0)*smoothstep(0.32, 0.05, abs(d.x - 0.7))*smoothstep(-0.2, 0.3, d.y)*smoothstep(1.0, 0.5, d.y)*1.6;
  c += vec3(1.0, 0.9, 0.8)*smoothstep(0.28, 0.05, abs(d.x + 0.75))*smoothstep(-0.1, 0.2, d.y)*1.2;
  c += vec3(0.9, 0.92, 1.0)*smoothstep(0.55, 0.95, d.y)*1.5;
  c += vec3(0.1, 0.11, 0.14)*smoothstep(-0.3, 0.4, d.y);
  c += vec3(0.35, 0.36, 0.4)*smoothstep(0.12, 0.0, abs(d.y + 0.02));
  return c;
}
float march(vec3 ro, vec3 rd){
  float t = 0.0;
  for (int i = 0; i < 120; i++){ float h = map(ro + rd*t); if (h < 0.0008) return t; t += h; if (t > 16.0) break; }
  return -1.0;
}
vec3 metal(){ return uMetal < 0.5 ? vec3(0.95, 0.96, 0.98) : uMetal < 1.5 ? vec3(1.0, 0.74, 0.32) : uMetal < 2.5 ? vec3(0.96, 0.55, 0.4) : vec3(0.32, 0.33, 0.36); }
// How far a point on the board is from the nearest piece's foot.
float reach(vec2 xz){
  float d = 1e3;
  for (int i = 0; i < 7; i++) d = min(d, length(xz - SET[i].xy));
  return d;
}
// The board: squares of black glass and smoked glass, fading into the dark.
vec3 board(vec3 p, vec3 rd, out float gloss){
  vec2 sq = floor(p.xz);
  float light = mod(sq.x + sq.y, 2.0);
  vec2 edge = abs(fract(p.xz) - 0.5);
  float seam = smoothstep(0.492, 0.5, max(edge.x, edge.y));
  float on = uSet*step(max(abs(p.x), abs(p.z)), 4.0);
  float fall = uSet > 0.5 ? exp(-dot(p.xz, p.xz)*0.045) : exp(-dot(p.xz, p.xz)*0.35);
  gloss = (0.08 + 0.5*pow(1.0 - max(-rd.y, 0.0), 3.0))*mix(1.0, 0.55 + 0.45*light, on)*fall;
  vec3 base = mix(vec3(0.01, 0.01, 0.014), mix(vec3(0.006, 0.006, 0.008), vec3(0.075, 0.078, 0.086), light)*(1.0 - seam*0.7), on);
  // the pieces stand in their own shade
  float shade = uSet > 0.5 ? 0.3 + 0.7*smoothstep(0.3, 0.8, reach(p.xz)) : 1.0;
  return base*fall*shade;
}
vec3 shadeOnce(vec3 p, vec3 rd){
  vec3 n = normal(p);
  float f = 0.82 + 0.18*pow(1.0 - max(dot(-rd, n), 0.0), 5.0);
  return studio(reflect(rd, n))*metal()*f;
}
// A piece as the eye sees it: the studio in its skin, and the board with it.
vec3 shade(vec3 p, vec3 rd){
  vec3 n = normal(p);
  vec3 r = reflect(rd, n);
  float f = 0.82 + 0.18*pow(1.0 - max(dot(-rd, n), 0.0), 5.0);
  vec3 seen = studio(r);
  if (uSet > 0.5 && r.y < -0.02){
    vec3 fp = p + r*(-p.y/r.y);
    float gloss;
    vec3 base = board(fp, r, gloss);
    seen = base*6.0 + studio(reflect(r, vec3(0, 1, 0)))*gloss*0.5;
  }
  return seen*metal()*f;
}
void main(){
  vec2 uv = (vUv*uRes*2.0 - uRes)/uRes.y;
  vec3 ta = uSet > 0.5 ? vec3(0.0, 0.6, -0.2) : vec3(0.0, 0.7, 0.0);
  float far = uSet > 0.5 ? 5.4 : 2.7;
  vec3 ro = ta + vec3(sin(uCam)*far, uSet > 0.5 ? 1.05 : 0.35, -cos(uCam)*far);
  vec3 cw = normalize(ta - ro), cu = normalize(cross(cw, vec3(0, 1, 0))), cv = cross(cu, cw);
  vec3 rd = normalize(uv.x*cu + uv.y*cv + 2.5*cw);
  vec3 col = vec3(0.012, 0.012, 0.016)*(1.0 + uv.y);
  float t = march(ro, rd);
  if (t > 0.0) col = shade(ro + rd*t, rd);
  else if (rd.y < 0.0){
    // the glass underfoot, with the pieces standing in it
    float tf = -ro.y/rd.y;
    vec3 p = ro + rd*tf;
    vec3 r = reflect(rd, vec3(0, 1, 0));
    float t2 = march(p + vec3(0, 0.002, 0), r);
    float gloss;
    vec3 base = board(p, rd, gloss);
    vec3 refl = t2 > 0.0 ? shadeOnce(p + r*t2, r) : studio(r)*0.25;
    col = refl*gloss + base;
  }
  col = 1.0 - exp(-col*1.5);
  col = pow(col, vec3(0.85));
  col *= 1.0 - 0.3*dot(uv*0.55, uv*0.55);
  o = vec4(col, 1.0);
}`;

const PIECES = ["Pawn", "Rook", "Bishop", "Queen", "King"];
const WHOLE = "The set";
const METALS = ["Chrome", "Gold", "Copper", "Black nickel"];

export function createLatrunculi(canvas, options) {
  const g = setup(canvas, { dprCap: 1.25 });
  const { pointer } = g;
  const prog = g.program(FS);
  const P = { piece: 3, set: true, metal: 0, spin: true };
  let cam = 0.4;
  const light = [-0.4, 0.3];
  canvas.style.cursor = "grab";
  pointer.onMove = () => {
    if (pointer.down) cam -= (pointer.x - pointer.px) * 5;
  };
  const say = () =>
    options.onReadout(
      `${P.set ? "the set" : PIECES[P.piece].toLowerCase()} in ${METALS[P.metal].toLowerCase()}\nthe light follows you`,
    );
  say();
  g.loop((dt) => {
    if (P.spin && !pointer.down && !options.reducedMotion) cam += dt * 0.22;
    const tx = pointer.inside ? pointer.x * 2 - 1 : -0.4;
    const ty = pointer.inside ? pointer.y * 2 - 1 : 0.3;
    light[0] += (tx - light[0]) * (1 - Math.exp(-dt * 4));
    light[1] += (ty - light[1]) * (1 - Math.exp(-dt * 4));
    g.into(null);
    prog.use({
      uRes: [canvas.width, canvas.height],
      uLight: light,
      uPiece: P.piece,
      uSet: P.set ? 1 : 0,
      uCam: cam,
      uMetal: P.metal,
    });
    g.quad();
  });
  return {
    controls: [
      { type: "select", key: "piece", label: "Piece", options: [WHOLE, ...PIECES], value: WHOLE },
      { type: "select", key: "metal", label: "Metal", options: METALS, value: "Chrome" },
      { type: "toggle", key: "spin", label: "Turn slowly", value: true },
    ],
    set(key, value) {
      if (key === "piece") {
        P.set = value === WHOLE;
        if (!P.set) P.piece = PIECES.indexOf(value);
      } else if (key === "metal") P.metal = METALS.indexOf(value);
      else if (key in P) P[key] = value;
      say();
    },
    setSound() {},
    dispose: g.dispose,
  };
}
