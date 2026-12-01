// Punctum: a sphere drawn only in points, its surface folding like cloth in slow water.
// WebGL 2; every dot is placed in the vertex shader from its number alone.
import { rotation, setup } from "../gl.js";

const VS = `#version 300 es
precision highp float;
uniform float uTime, uAmp, uFreq, uSize, uAspect, uCols, uRows, uPalette, uPx, uPokeK;
uniform mat3 uRot;
uniform vec3 uPoke;
out vec3 vCol;
out float vA;
float hash(vec3 p){ p = fract(p*0.3183099 + 0.1); p *= 17.0; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
float noise(vec3 x){
  vec3 i = floor(x), f = fract(x); f = f*f*(3.0-2.0*f);
  return mix(mix(mix(hash(i), hash(i+vec3(1,0,0)), f.x), mix(hash(i+vec3(0,1,0)), hash(i+vec3(1,1,0)), f.x), f.y),
             mix(mix(hash(i+vec3(0,0,1)), hash(i+vec3(1,0,1)), f.x), mix(hash(i+vec3(0,1,1)), hash(i+vec3(1,1,1)), f.x), f.y), f.z);
}
float field(vec3 p){
  vec3 q = p*uFreq + vec3(0.0, uTime*0.22, uTime*0.13);
  // the second layer is bent by the first, which is what makes folds instead of bumps
  float a = noise(q);
  float b = noise(q*1.9 + a*2.2 + 4.0);
  return (a*0.65 + b*0.5) - 0.58;
}
void main(){
  float id = float(gl_VertexID);
  float c = mod(id, uCols), r = floor(id / uCols);
  float th = (c + 0.5*mod(r, 2.0)) / uCols * 6.2831853;
  float ph = acos(1.0 - 2.0*(r + 0.5)/uRows);
  vec3 n = vec3(sin(ph)*cos(th), cos(ph), sin(ph)*sin(th));
  float d = field(n);
  float h = d * uAmp * 1.5;
  vec3 nv = uRot * n;
  h += uPokeK * exp(-7.0*(1.0 - dot(nv, uPoke)));
  vec3 p = nv * (1.0 + h);
  float persp = 2.7 / (3.7 - p.z);
  float f = min(1.0, uAspect);
  gl_Position = vec4(p.x*persp*0.8*f/uAspect, p.y*persp*0.8*f, 0.0, 1.0);
  float crest = smoothstep(0.0, 0.5, d + 0.12);
  gl_PointSize = uSize * uPx * persp * (0.75 + crest*0.9) * f;
  float t = clamp(d*1.6 + 0.5, 0.0, 1.0);
  vec3 azure = mix(vec3(0.74, 0.42, 1.0), vec3(0.22, 0.62, 1.0), smoothstep(-0.75, 0.2, p.y)) + crest*vec3(0.15, 0.3, 0.3);
  vec3 ember = mix(vec3(0.3, 0.22, 1.0), vec3(1.0, 0.36, 0.06), smoothstep(0.25, 0.7, t)) + crest*vec3(0.3, 0.2, 0.0);
  vec3 spectrum = 0.55 + 0.45*cos(6.2831853*(t*0.9 + p.y*0.28 + vec3(0.0, 0.33, 0.67)));
  vCol = uPalette < 0.5 ? azure : uPalette < 1.5 ? ember : spectrum;
  // the far side shows through, dimmer
  vA = mix(0.16, 1.0, smoothstep(-0.7, 0.5, p.z)) * (0.55 + crest*0.6);
}`;
const FS = `#version 300 es
precision highp float;
in vec3 vCol; in float vA;
out vec4 o;
void main(){
  float d = length(gl_PointCoord - 0.5);
  float a = smoothstep(0.5, 0.32, d);
  o = vec4(vCol * a * vA, 1.0);
}`;

const DENSITY = { Fine: [300, 170], Medium: [220, 124], Coarse: [150, 84] };
const PALETTES = ["Azure", "Ember", "Spectrum"];

export function createPunctum(canvas, options) {
  const g = setup(canvas);
  const { gl, pointer } = g;
  const prog = g.program(FS, VS);
  const P = { palette: 0, amp: 0.3, freq: 1.5, speed: 1, size: 1, density: "Medium", spin: true };
  let ax = 0.25;
  let ay = 0;
  let vy = 0.12;
  let vx = 0;
  let poke = 0;
  let pokeTo = 0;
  let t = 0;
  const pokeDir = [0, 0, 1];
  canvas.style.cursor = "grab";
  pointer.onMove = () => {
    if (pointer.down) {
      vy = (pointer.x - pointer.px) * 9;
      vx = -(pointer.y - pointer.py) * 9;
      ay += (pointer.x - pointer.px) * 4;
      ax -= (pointer.y - pointer.py) * 4;
    }
  };
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE);
  gl.blendEquation(gl.MAX); // dots never pile up into white
  g.loop((dt) => {
    t += dt * P.speed * (options.reducedMotion ? 0.15 : 1);
    if (!pointer.down) {
      ay += vy * dt;
      ax += vx * dt;
      vx *= Math.exp(-dt * 2);
      vy += ((P.spin && !options.reducedMotion ? 0.12 : 0) - vy) * (1 - Math.exp(-dt * 1.2));
    }
    ax = Math.max(-1.2, Math.min(1.2, ax));
    // the pointer raises the skin beneath it
    const aspect = canvas.width / canvas.height;
    const x = (pointer.x * 2 - 1) * Math.max(aspect, 1) * 1.35;
    const y = (pointer.y * 2 - 1) * Math.max(1 / aspect, 1) * 1.35;
    const r2 = x * x + y * y;
    pokeTo = pointer.inside && r2 < 1 && !pointer.down ? 0.22 : 0;
    if (r2 < 1) {
      pokeDir[0] = x;
      pokeDir[1] = y;
      pokeDir[2] = Math.sqrt(1 - r2);
    }
    poke += (pokeTo - poke) * (1 - Math.exp(-dt * 5));
    const [cols, rows] = DENSITY[P.density];
    g.into(null);
    gl.clearColor(0, 0, 0, 1);
    gl.clear(gl.COLOR_BUFFER_BIT);
    prog.use({
      uTime: t,
      uAmp: P.amp,
      uFreq: P.freq,
      uSize: P.size * 4.4 * (220 / cols),
      uAspect: aspect,
      uCols: cols,
      uRows: rows,
      uPalette: P.palette,
      uPx: canvas.height / 900,
      uPokeK: poke,
      uRot: rotation(ax, ay),
      uPoke: pokeDir,
    });
    gl.drawArrays(gl.POINTS, 0, cols * rows);
  });
  options.onReadout(
    `${(DENSITY[P.density][0] * DENSITY[P.density][1]).toLocaleString("en-GB")} points\none surface`,
  );
  return {
    controls: [
      { type: "select", key: "palette", label: "Colour", options: PALETTES, value: "Azure" },
      {
        type: "select",
        key: "density",
        label: "Weave",
        options: Object.keys(DENSITY),
        value: "Medium",
      },
      { type: "range", key: "amp", label: "Folds", min: 0, max: 0.6, step: 0.01, value: 0.3 },
      { type: "range", key: "freq", label: "Fineness", min: 0.6, max: 3, step: 0.01, value: 1.5 },
      { type: "range", key: "speed", label: "Speed", min: 0, max: 3, step: 0.01, value: 1 },
      { type: "range", key: "size", label: "Point size", min: 0.4, max: 2, step: 0.01, value: 1 },
      { type: "toggle", key: "spin", label: "Turn slowly", value: true },
    ],
    set(key, value) {
      if (key === "palette") P.palette = PALETTES.indexOf(value);
      else if (key === "density") {
        P.density = value;
        const [c, r] = DENSITY[value];
        options.onReadout(`${(c * r).toLocaleString("en-GB")} points\none surface`);
      } else if (key in P) P[key] = value;
    },
    setSound() {},
    dispose: g.dispose,
  };
}
