// Logusma: words poured as matter. Type, and the letters gather out of grains; let go, and they
// fall as sand, rise as smoke or run as water. WebGL 2; the grains are moved on the GPU.
import { setup } from "../gl.js";

const UPDATE_FS = `#version 300 es
precision highp float;
out vec4 o;
uniform sampler2D uS, uTg;
uniform float uDt, uTime, uMode, uFree, uAspect, uInit;
uniform vec3 uPtr;
float hash(vec2 p){ p = fract(p*vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x*p.y); }
void main(){
  ivec2 id = ivec2(gl_FragCoord.xy);
  vec4 tg = texelFetch(uTg, id, 0);
  float rnd = tg.z;
  if (uInit > 0.5){
    o = vec4((vec2(hash(gl_FragCoord.xy), hash(gl_FragCoord.yx + 3.0))*2.0 - 1.0)*vec2(uAspect, 1.0), 0.0, 0.0);
    return;
  }
  vec4 s = texelFetch(uS, id, 0);
  vec2 p = s.xy, v = s.zw;
  if (uFree < 0.5){
    v += ((tg.xy - p)*(16.0 + rnd*16.0) - v*(5.0 + rnd*3.0))*uDt;
  } else if (uMode < 0.5){
    // sand: it falls, and heaps where it lands
    v.y -= 2.4*uDt; v.x += (hash(p*91.0 + uTime) - 0.5)*1.2*uDt; v *= exp(-uDt*0.2);
    float ground = -0.96 + rnd*rnd*(0.16 + 0.07*sin(p.x*2.3 + 1.0) + 0.04*sin(p.x*6.1));
    if (p.y < ground){ p.y = ground; v = vec2(0.0); }
  } else if (uMode < 1.5){
    // smoke: it rises and curls
    vec2 q = p*2.6 + rnd*0.6;
    vec2 curl = vec2(sin(q.y*1.7 + uTime*0.9) + 0.6*sin(q.y*3.1 - uTime*1.3 + q.x), cos(q.x*1.9 - uTime*0.7) + 0.6*sin(q.x*2.7 + uTime));
    v += (curl*0.55 + vec2(0.0, 0.5 + rnd*0.3))*uDt; v *= exp(-uDt*1.1);
  } else {
    // water: it runs down and spreads along the bottom
    v.y -= (1.3 + rnd)*uDt; v.x += sin(p.y*11.0 + rnd*30.0)*0.5*uDt; v *= exp(-uDt*0.5);
    float ground = -0.94 + 0.012*sin(p.x*9.0 + uTime*2.0);
    if (p.y < ground){ p.y = ground; v.y = 0.0; v.x += (rnd - 0.5)*3.0*uDt; }
  }
  vec2 d = p - uPtr.xy;
  v += normalize(d + 0.0001)*uPtr.z*exp(-dot(d, d)*28.0)*uDt*16.0;
  p += v*uDt;
  p.x = clamp(p.x, -uAspect, uAspect);
  o = vec4(p, v);
}`;
const DOT_VS = `#version 300 es
precision highp float;
uniform sampler2D uS, uTg;
uniform float uN, uAspect, uSize, uTime;
out float vSpeed;
out float vRnd;
out float vGlint;
void main(){
  ivec2 id = ivec2(gl_VertexID % int(uN), gl_VertexID / int(uN));
  vec4 s = texelFetch(uS, id, 0);
  vSpeed = length(s.zw);
  vRnd = texelFetch(uTg, id, 0).z;
  // a few grains in every hundred catch the light, and wink as they turn
  float spark = fract(vRnd*91.7);
  vGlint = step(0.965, spark)*(0.5 + 0.5*sin(uTime*(2.0 + spark*5.0) + vRnd*40.0));
  gl_Position = vec4(s.x/uAspect, s.y, 0.0, 1.0);
  gl_PointSize = uSize*(0.75 + 0.6*vRnd + vGlint*1.2);
}`;
const DOT_FS = `#version 300 es
precision highp float;
in float vSpeed;
in float vRnd;
in float vGlint;
uniform vec3 uCol, uHot; uniform float uSoft, uSpark;
out vec4 o;
void main(){
  float d = length(gl_PointCoord - 0.5)*2.0;
  float a = mix(smoothstep(1.0, 0.5, d), exp(-d*d*3.0)*0.5, uSoft);
  // no two grains the same shade; the quick ones run brighter
  vec3 col = mix(uCol*0.55, uHot, vRnd*vRnd)*(0.8 + min(vSpeed, 1.5)*0.35);
  col += vec3(1.0, 0.95, 0.85)*vGlint*uSpark;
  o = vec4(col*a, 1.0);
}`;
const BACK_FS = `#version 300 es
precision highp float;
in vec2 vUv; out vec4 o;
uniform vec3 uBg;
void main(){ vec2 c = vUv - 0.5; o = vec4(uBg*(1.4 - 1.6*dot(c, c)), 1.0); }`;

const MATTER = {
  Sand: {
    col: [0.62, 0.42, 0.2],
    hot: [1.0, 0.82, 0.5],
    bg: [0.05, 0.035, 0.02],
    soft: 0,
    size: 2,
    spark: 1.4,
  },
  Smoke: {
    col: [0.2, 0.22, 0.26],
    hot: [0.34, 0.36, 0.42],
    bg: [0.015, 0.016, 0.02],
    soft: 1,
    size: 5,
    spark: 0,
  },
  Water: {
    col: [0.08, 0.28, 0.55],
    hot: [0.35, 0.7, 1.0],
    bg: [0.008, 0.02, 0.04],
    soft: 0.4,
    size: 2.6,
    spark: 0.8,
  },
};
const WORDS = ["LOGUSMA", "QUARTIFEX", "ARTIFEX", "HELLO"];

export function createLogusma(canvas, options) {
  const g = setup(canvas, { float: true });
  const { gl, pointer, on } = g;
  const small = Math.min(innerWidth, innerHeight) < 700;
  const N = small ? 200 : 320;
  const update = g.program(UPDATE_FS);
  const dots = g.program(DOT_FS, DOT_VS);
  const back = g.program(BACK_FS);
  const state = g.pair(N, N, "32f", false);
  const targets = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, targets);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
  const P = { matter: "Sand", auto: true };
  let text = "LOGUSMA";
  let typed = false;
  let free = 0;
  let since = 0;
  let init = 1;
  let aspect = 1;
  let t = 0;

  function retarget() {
    const W = 1400;
    const H = 420;
    const c = document.createElement("canvas");
    c.width = W;
    c.height = H;
    const x = c.getContext("2d", { willReadFrequently: true });
    x.fillStyle = "#fff";
    x.textAlign = "center";
    x.textBaseline = "middle";
    let size = 300;
    x.font = `600 ${size}px Georgia, "Times New Roman", serif`;
    const wide = x.measureText(text || " ").width;
    if (wide > W * 0.94) size = Math.floor((size * W * 0.94) / wide);
    x.font = `600 ${size}px Georgia, "Times New Roman", serif`;
    x.fillText(text, W / 2, H / 2);
    const px = x.getImageData(0, 0, W, H).data;
    const inked = [];
    for (let j = 0; j < H; j += 2)
      for (let i = 0; i < W; i += 2) if (px[(j * W + i) * 4 + 3] > 128) inked.push(i, j);
    const span = Math.min(aspect * 0.92, 1.7);
    const data = new Float32Array(N * N * 4);
    const count = inked.length / 2;
    for (let k = 0; k < N * N; k++) {
      const r = Math.random();
      if (count > 0) {
        const m = Math.floor(Math.random() * count) * 2;
        data[k * 4] = ((inked[m] + Math.random() * 2) / W - 0.5) * 2 * span;
        data[k * 4 + 1] =
          -((inked[m + 1] + Math.random() * 2) / H - 0.5) * 2 * span * (H / W) + 0.08;
      } else {
        data[k * 4] = (Math.random() - 0.5) * 2 * aspect;
        data[k * 4 + 1] = -0.93;
      }
      data[k * 4 + 2] = r;
      data[k * 4 + 3] = 1;
    }
    gl.bindTexture(gl.TEXTURE_2D, targets);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, N, N, 0, gl.RGBA, gl.FLOAT, data);
    options.onReadout(
      `${text ? `“${text}”` : "nothing"} in ${(N * N).toLocaleString("en-GB")} grains\ntype to change the word`,
    );
  }
  const gather = () => {
    free = 0;
    since = 0;
  };
  on(window, "keydown", (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (
      e.target instanceof HTMLElement &&
      /^(INPUT|SELECT|TEXTAREA|BUTTON)$/.test(e.target.tagName)
    )
      return;
    if (e.key === "Backspace") text = typed ? text.slice(0, -1) : "";
    else if (e.key === "Enter") {
      free = 1;
      since = 0;
      return;
    } else if (e.key.length === 1) text = ((typed ? text : "") + e.key.toUpperCase()).slice(-16);
    else return;
    typed = true;
    e.preventDefault();
    retarget();
    gather();
  });
  pointer.onUp = () => {
    if (pointer.moved < 0.01) {
      free = free ? 0 : 1;
      since = 0;
    }
  };
  canvas.style.cursor = "pointer";
  g.loop(
    (dt) => {
      t += dt;
      since += dt;
      if (P.auto && !options.reducedMotion) {
        if (!free && since > 7) {
          free = 1;
          since = 0;
        } else if (free && since > 4.5) gather();
      }
      const m = MATTER[P.matter];
      gl.disable(gl.BLEND);
      g.into(state.write);
      update.use({
        uS: state.read.tex,
        uTg: targets,
        uDt: dt,
        uTime: t,
        uMode: Object.keys(MATTER).indexOf(P.matter),
        uFree: free,
        uAspect: aspect,
        uInit: init,
        uPtr: [(pointer.x * 2 - 1) * aspect, pointer.y * 2 - 1, pointer.inside ? 1 : 0],
      });
      g.quad();
      state.swap();
      init = 0;
      g.into(null);
      back.use({ uBg: m.bg });
      g.quad();
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE);
      dots.use({
        uS: state.read.tex,
        uN: N,
        uAspect: aspect,
        uSize: Math.max(1.5, m.size * (canvas.height / 900)),
        uCol: m.col,
        uHot: m.hot,
        uSoft: m.soft,
        uSpark: m.spark,
        uTg: targets,
        uTime: t,
      });
      gl.drawArrays(gl.POINTS, 0, N * N);
      gl.disable(gl.BLEND);
    },
    (w, h) => {
      aspect = w / h;
      retarget();
    },
  );
  return {
    controls: [
      {
        type: "select",
        key: "matter",
        label: "Matter",
        options: Object.keys(MATTER),
        value: "Sand",
      },
      { type: "select", key: "word", label: "Word", options: WORDS, value: "LOGUSMA" },
      { type: "toggle", key: "auto", label: "Let go and gather by itself", value: true },
      { type: "action", key: "go", label: "Let go" },
      { type: "action", key: "gather", label: "Gather" },
    ],
    set(key, value) {
      if (key === "word") {
        text = value;
        typed = true;
        retarget();
        gather();
      } else if (key === "go") {
        free = 1;
        since = 0;
      } else if (key === "gather") gather();
      else if (key in P) P[key] = value;
    },
    setSound() {},
    dispose: g.dispose,
  };
}
