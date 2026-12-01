// Formica: an ant colony. Each ant knows almost nothing: it lays a scent as it walks and follows
// the scent of others. Out of that come roads from the nest to food. WebGL 2.
import { setup } from "../gl.js";

const AGENT_FS = `#version 300 es
precision highp float;
out vec4 o;
uniform sampler2D uA, uT;
uniform float uTime, uAspect, uInit;
uniform float uFood[12];
float hash(vec2 p){ p = fract(p*vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x*p.y); }
void main(){
  vec2 id = gl_FragCoord.xy;
  vec2 asp = vec2(1.0/uAspect, 1.0);
  if (uInit > 0.5){
    float a = hash(id + uInit)*6.2831853;
    o = vec4(vec2(0.5) + vec2(cos(a), sin(a))*asp*0.02*hash(id*1.9), a, 0.0);
    return;
  }
  vec4 s = texelFetch(uA, ivec2(id), 0);
  vec2 p = s.xy; float ang = s.z;
  float carry = step(5.0, s.w), age = s.w - carry*10.0;
  float rnd = hash(p*913.0 + uTime + id*0.01);
  vec2 dir = vec2(cos(ang), sin(ang));
  // a searcher follows the scent of food; a carrier follows the scent of home
  #define SENSE(a) dot(texture(uT, p + vec2(cos(ang + a), sin(ang + a))*asp*0.022).rg, vec2(carry, 1.0 - carry))
  float f = SENSE(0.0), l = SENSE(0.5), r = SENSE(-0.5);
  if (f < l || f < r) ang += (l > r ? 1.0 : -1.0)*0.3;
  ang += (rnd - 0.5)*0.55;
  dir = vec2(cos(ang), sin(ang));
  vec2 np = p + dir*asp*0.0013;
  bool blocked = texture(uT, p + dir*asp*0.008).b > 0.5 || np.x < 0.01 || np.x > 0.99 || np.y < 0.01 || np.y > 0.99;
  if (blocked) ang += 2.2 + rnd*2.0; else p = np;
  age = min(age + 0.0012, 4.0);
  if (carry < 0.5){
    for (int i = 0; i < 6; i++){
      vec2 fp = vec2(uFood[i*2], uFood[i*2 + 1]);
      if (fp.x >= 0.0 && length((p - fp)/asp) < 0.03){ carry = 1.0; age = 0.0; ang += 3.14159; }
    }
  } else if (length((p - 0.5)/asp) < 0.035){ carry = 0.0; age = 0.0; ang += 3.14159; }
  if (carry < 0.5 && length((p - 0.5)/asp) < 0.035) age = 0.0;
  o = vec4(p, ang, carry*10.0 + age);
}`;
const TRAIL_FS = `#version 300 es
precision highp float;
in vec2 vUv; out vec4 o;
uniform sampler2D uT;
uniform vec2 uPx;
uniform float uAspect, uClear, uFade;
uniform vec3 uBrush;
void main(){
  vec4 c = texture(uT, vUv);
  vec2 s = vec2(0.0);
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) s += texture(uT, vUv + vec2(x, y)*uPx).rg;
  vec2 v = mix(c.rg, s/9.0, 0.35)*vec2(0.9985, uFade);
  float wall = c.b;
  float d = length((vUv - uBrush.xy)*vec2(uAspect, 1.0));
  if (uBrush.z > 0.5 && d < 0.014) wall = 1.0;
  if (uClear > 0.5) wall = 0.0;
  if (uClear > 1.5) v = vec2(0.0);
  if (wall > 0.5) v = vec2(0.0);
  o = vec4(min(v, vec2(3.0)), wall, 1.0);
}`;
const ANT_VS = `#version 300 es
precision highp float;
uniform sampler2D uA;
uniform float uN, uSize;
out float vCarry; out float vAge;
void main(){
  ivec2 id = ivec2(gl_VertexID % int(uN), gl_VertexID / int(uN));
  vec4 s = texelFetch(uA, id, 0);
  vCarry = step(5.0, s.w); vAge = s.w - vCarry*10.0;
  gl_Position = vec4(s.xy*2.0 - 1.0, 0.0, 1.0);
  gl_PointSize = uSize;
}`;
const DEPOSIT_FS = `#version 300 es
precision highp float;
in float vCarry; in float vAge;
out vec4 o;
void main(){ float k = 0.06*exp(-vAge*2.2); o = vec4(k*(1.0 - vCarry), k*vCarry, 0.0, 0.0); }`;
const ANT_FS = `#version 300 es
precision highp float;
in float vCarry; in float vAge;
out vec4 o;
void main(){
  float d = length(gl_PointCoord - 0.5);
  if (d > 0.5) discard;
  o = vec4(mix(vec3(0.12, 0.07, 0.04), vec3(0.25, 0.45, 0.1), vCarry*step(d, 0.3)), 1.0);
}`;
const SHOW_FS = `#version 300 es
precision highp float;
in vec2 vUv; out vec4 o;
uniform sampler2D uT;
uniform float uAspect;
uniform float uFood[12];
float hash(vec2 p){ p = fract(p*vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x*p.y); }
void main(){
  vec4 t = texture(uT, vUv);
  vec3 col = vec3(0.8, 0.7, 0.52)*(0.93 + 0.1*hash(floor(gl_FragCoord.xy/2.0)));
  col = mix(col, vec3(0.55, 0.62, 0.72), clamp(t.r*0.5, 0.0, 0.35));
  col = mix(col, vec3(0.62, 0.3, 0.12), clamp(t.g*0.9, 0.0, 0.75));
  if (t.b > 0.5) col = vec3(0.38, 0.36, 0.34)*(0.8 + 0.4*hash(floor(gl_FragCoord.xy/5.0)));
  vec2 asp = vec2(uAspect, 1.0);
  float dn = length((vUv - 0.5)*asp);
  col = mix(col, vec3(0.42, 0.3, 0.18), smoothstep(0.05, 0.03, dn));
  col = mix(col, vec3(0.08, 0.05, 0.03), smoothstep(0.016, 0.01, dn));
  for (int i = 0; i < 6; i++){
    vec2 fp = vec2(uFood[i*2], uFood[i*2 + 1]);
    if (fp.x >= 0.0){
      float d = length((vUv - fp)*asp);
      col = mix(col, mix(vec3(0.3, 0.55, 0.12), vec3(0.5, 0.7, 0.2), hash(floor(vUv*300.0))), smoothstep(0.03, 0.026, d));
    }
  }
  vec2 c = vUv - 0.5;
  col *= 1.0 - 0.35*dot(c, c);
  o = vec4(col, 1.0);
}`;

export function createFormica(canvas, options) {
  const g = setup(canvas, { float: true });
  const { gl, pointer } = g;
  const small = Math.min(innerWidth, innerHeight) < 700;
  const N = small ? 100 : 160;
  const agentStep = g.program(AGENT_FS);
  const trailStep = g.program(TRAIL_FS);
  const deposit = g.program(DEPOSIT_FS, ANT_VS);
  const ants = g.program(ANT_FS, ANT_VS);
  const show = g.program(SHOW_FS);
  const agents = g.pair(N, N, "32f", false);
  const P = { fade: 0.5, speed: 2 };
  let trail = null;
  let aspect = 1;
  let init = 1;
  let clear = 0;
  let t = 0;
  const food = new Float32Array(12).fill(-1);
  let crumbs = [];
  function pack() {
    food.fill(-1);
    crumbs.forEach((c, i) => {
      food[i * 2] = c[0];
      food[i * 2 + 1] = c[1];
    });
    options.onReadout(
      `${(N * N).toLocaleString("en-GB")} ants\n${crumbs.length} ${crumbs.length === 1 ? "leaf" : "leaves"} to carry home`,
    );
  }
  function scatter() {
    crumbs = [0, 1, 2].map((i) => {
      const a = (i / 3) * Math.PI * 2 + Math.random() * 1.5;
      const r = 0.26 + Math.random() * 0.12;
      return [0.5 + (Math.cos(a) * r) / Math.max(aspect, 1), 0.5 + Math.sin(a) * r];
    });
    pack();
  }
  pointer.onUp = () => {
    if (pointer.moved < 0.01) {
      crumbs.push([pointer.x, pointer.y]);
      if (crumbs.length > 6) crumbs.shift();
      pack();
    }
  };
  canvas.style.cursor = "crosshair";
  g.loop(
    (dt) => {
      const steps = options.reducedMotion ? 1 : Math.round(P.speed);
      for (let i = 0; i < steps; i++) {
        t += dt;
        gl.disable(gl.BLEND);
        g.into(agents.write);
        agentStep.use({
          uA: agents.read.tex,
          uT: trail.read.tex,
          uTime: t,
          uAspect: aspect,
          uInit: init,
          uFood: food,
        });
        g.quad();
        agents.swap();
        init = 0;
        g.into(trail.write);
        trailStep.use({
          uT: trail.read.tex,
          uPx: [1 / trail.read.w, 1 / trail.read.h],
          uAspect: aspect,
          uClear: clear,
          uFade: 0.999 - P.fade * 0.012,
          uBrush: [pointer.x, pointer.y, pointer.down && pointer.moved > 0.01 ? 1 : 0],
        });
        g.quad();
        clear = 0;
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.ONE, gl.ONE);
        deposit.use({ uA: agents.read.tex, uN: N, uSize: 1 });
        gl.drawArrays(gl.POINTS, 0, N * N);
        gl.disable(gl.BLEND);
        trail.swap();
      }
      g.into(null);
      show.use({ uT: trail.read.tex, uAspect: aspect, uFood: food });
      g.quad();
      ants.use({ uA: agents.read.tex, uN: N, uSize: Math.max(2, (canvas.height / 900) * 4.5) });
      gl.drawArrays(gl.POINTS, 0, N * N);
    },
    (w, h) => {
      aspect = w / h;
      const H = 420;
      trail = g.pair(Math.min(1400, Math.round(H * aspect)), H, "16f", true);
      init = 1 + Math.random() * 20;
      if (crumbs.length === 0) scatter();
    },
  );
  return {
    controls: [
      { type: "range", key: "fade", label: "Scent fades", min: 0, max: 1, step: 0.01, value: 0.5 },
      { type: "range", key: "speed", label: "Speed", min: 1, max: 5, step: 1, value: 2 },
      { type: "action", key: "leaves", label: "New leaves" },
      { type: "action", key: "stones", label: "Clear the stones" },
      { type: "action", key: "again", label: "Begin again" },
    ],
    set(key, value) {
      if (key === "leaves") scatter();
      else if (key === "stones") clear = 1;
      else if (key === "again") {
        init = 1 + Math.random() * 20;
        clear = 2;
      } else if (key in P) P[key] = value;
    },
    setSound() {},
    dispose: g.dispose,
  };
}
