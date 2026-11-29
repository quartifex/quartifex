/*!
 * Matterism mark: three spheres of different matter (glow gel, glass, chrome, milk) that drift,
 * merge into one body and trade materials as they go. Ray-marched live in WebGL 2.
 *
 *   <canvas data-matter-mark></canvas>                  transparent, for headers and sidebars
 *   <canvas data-matter-mark="tile"></canvas>           on a rounded app-icon tile
 *   <script src="mark.js" data-favicon></script>         also sets the page's favicon
 */
(() => {
"use strict";
if (window.MatterismMark) return;
const me = document.currentScript;
const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;

const FS = `#version 300 es
precision highp float;
uniform vec2 uRes; uniform float uTime, uDark, uTile, uZoom; uniform vec3 uAcc;
out vec4 o;
vec3 C0, C1, C2; vec4 M0, M1, M2;
const float R0 = .36, R1 = .31, R2 = .26;

float smin(float a, float b, float k){ float h = clamp(.5 + .5 * (b - a) / k, 0., 1.); return mix(b, a, h) - k * h * (1. - h); }
float map(vec3 p){
  float a = length(p - C0) - R0, b = length(p - C1) - R1, c = length(p - C2) - R2;
  return smin(smin(a, b, .22), c, .22);
}
// how much of each sphere's matter a point holds, so materials blend where the spheres flow together
vec4 matAt(vec3 p){
  float a = length(p - C0) - R0, b = length(p - C1) - R1, c = length(p - C2) - R2;
  vec3 w = exp(-vec3(a, b, c) * 9.);
  w /= w.x + w.y + w.z;
  return M0 * w.x + M1 * w.y + M2 * w.z;
}
vec3 nrm(vec3 p){ vec2 e = vec2(.0015, 0.); return normalize(vec3(map(p + e.xyy) - map(p - e.xyy), map(p + e.yxy) - map(p - e.yxy), map(p + e.yyx) - map(p - e.yyx))); }

// a studio: a pale ceiling, a darker floor, two softboxes
vec3 env(vec3 r){
  // a sharp horizon: pale above, dark below, so a mirror reads as metal and glass turns it over
  float up = smoothstep(-.03, .05, r.y);
  vec3 floorC = mix(vec3(.11, .095, .09), vec3(.03, .028, .027), uDark) * (1. + .6 * smoothstep(-.9, -.1, r.y));
  vec3 sky = mix(mix(vec3(.82, .8, .76), vec3(1., .985, .96), smoothstep(0., .8, r.y)), vec3(.3, .29, .28), uDark);
  vec3 c = mix(floorC, sky, up);
  vec3 l1 = normalize(vec3(-.55, .65, .55)), l2 = normalize(vec3(.8, .15, .55));
  c += smoothstep(.93, .965, dot(r, l1)) * 3.2 + smoothstep(.95, .975, dot(r, l2)) * 1.4;
  c += uAcc * .35 * smoothstep(-.1, -.7, r.y);
  return c;
}
vec3 shade(vec3 p, vec3 rd){
  vec3 n = nrm(p), v = -rd;
  vec4 m = matAt(p); // glow, glass, metal, milk
  float ndv = clamp(dot(n, v), 0., 1.), F = .04 + .96 * pow(1. - ndv, 5.);
  vec3 refl = env(reflect(rd, n));
  // glow gel: light from inside, brightest where the body is thickest, hue kept at the rim
  vec3 glow = uAcc * uAcc * (.55 + .95 * pow(ndv, 1.4)) + uAcc * .25 + vec3(1., .9, .8) * pow(ndv, 10.) * .45 + refl * F * .55;
  // glass: the studio seen through it, darker and greener where light runs long near the rim
  vec3 thru = env(refract(rd, n, 1. / 1.5));
  vec3 glass = mix(thru * vec3(.9, .99, .96), vec3(.05, .13, .11) * (1. - uDark * .4), pow(1. - ndv, 1.3) * .9) + refl * F * 1.4;
  // chrome: a mirror of the studio
  vec3 chrome = refl * vec3(.94, .95, .97);
  // milk: soft, bright and opaque
  vec3 L = normalize(vec3(-.4, .7, .6));
  vec3 milk = vec3(.96, .95, .93) * (.62 + .38 * max(dot(n, L), 0.)) * mix(1., .8, uDark) + refl * F * .45;
  vec3 col = glow * m.x + glass * m.y + chrome * m.z + milk * m.w;
  // a glowing neighbour lights the rest of the body
  col += uAcc * .35 * max(max(M0.x, M1.x), M2.x) * (1. - m.x) * (.4 + .6 * (1. - ndv));
  return col;
}
vec3 tone(vec3 c){ float mx = max(max(c.r, c.g), c.b); float t = mx < .8 ? mx : .8 + .2 * (1. - exp(-(mx - .8) / .2)); return c * (t / max(mx, 1e-5)); }

vec4 matOf(float k){
  // glow, glass, chrome, milk, in turn
  vec4 a = k < .5 ? vec4(1, 0, 0, 0) : k < 1.5 ? vec4(0, 1, 0, 0) : k < 2.5 ? vec4(0, 0, 1, 0) : vec4(0, 0, 0, 1);
  return a;
}
vec4 cycle(float i, float t){
  float ph = t / 3.2 + i * 1.37;
  float k0 = mod(floor(ph) + i, 4.), k1 = mod(k0 + 1., 4.);
  return mix(matOf(k0), matOf(k1), smoothstep(.72, 1., fract(ph)));
}
void main(){
  vec2 uv = (gl_FragCoord.xy - uRes * .5) / (uRes.y * .5);
  float t = uTime;
  // the spheres drift on slow loops, close enough to touch and merge, then part
  // three points on a slowly turning triangle, each breathing in and out, so the spheres part and meet
  float sp = .38 + .16 * sin(t * .5);
  C0 = vec3(cos(t * .35) * sp, sin(t * .35) * sp * .8, sin(t * .6) * .15);
  C1 = vec3(cos(t * .35 + 2.09) * sp * (1. + .2 * sin(t * .7)), sin(t * .35 + 2.09) * sp * .8, cos(t * .5) * .15);
  C2 = vec3(cos(t * .35 + 4.19) * sp, sin(t * .35 + 4.19) * sp * .8 * (1. + .25 * sin(t * .9 + 1.)), sin(t * .55 + 2.) * .15);
  M0 = cycle(0., t); M1 = cycle(1., t); M2 = cycle(2., t);

  float zoom = mix(1.12, 1.2, uTile) * uZoom;
  vec3 ro = vec3(0., 0., 3.2), rd = normalize(vec3(uv * zoom, -3.));
  float d = 0., md = 1e5, mdT = 0., hitT = -1.;
  for (int i = 0; i < 72; i++){
    vec3 p = ro + rd * d;
    float h = map(p);
    if (h / d < md){ md = h / d; mdT = d; }
    if (h < .0008){ hitT = d; break; }
    d += h;
    if (d > 6.) break;
  }
  float px = 2.2 / uRes.y * zoom;
  // the tile: a warm rounded square with a soft shadow under the spheres
  vec3 bgc = vec3(0.); float bga = 0.;
  if (uTile > .5){
    vec2 q = abs(uv) - vec2(.86); float r = .4;
    float sd = length(max(q + r, 0.)) + min(max(q.x + r, q.y + r), 0.) - r;
    float inside = smoothstep(px, -px, sd);
    vec3 top = mix(vec3(.985, .975, .955), vec3(.034, .032, .03), uDark), bot = mix(vec3(.9, .875, .83), vec3(.016, .015, .014), uDark);
    bgc = mix(bot, top, uv.y * .5 + .5);
    bgc += uAcc * .12 * exp(-dot(uv, uv) * 3.);
    bga = inside;
  }
  if (hitT > 0.){
    vec3 c = tone(shade(ro + rd * hitT, rd));
    o = vec4(pow(c, vec3(1. / 2.2)), 1.);
  } else {
    // soft edge, from how near the ray passed, and a little glow around a glowing body
    float a = 1. - smoothstep(0., px / 3.2, md);
    float gl = max(max(M0.x, M1.x), M2.x);
    float hA = exp(-md * 55.) * .55 * gl;
    vec3 accG = pow(uAcc, vec3(1. / 2.2));
    // on a transparent canvas the halo is pure glow colour; on the tile it tints the tile
    vec3 col = mix(accG, mix(pow(tone(bgc), vec3(1. / 2.2)), accG, hA * .6), bga);
    float alpha = max(bga, hA);
    if (a > 0.){ vec3 e = tone(shade(ro + rd * mdT, rd)); col = mix(col, pow(e, vec3(1. / 2.2)), a); alpha = max(alpha, a); }
    o = vec4(col * alpha, alpha);
  }
}`;

const marks = [];
function mount(cv, opts = {}) {
  if (cv._mark) return cv._mark;
  const tile = (opts.tile ?? cv.dataset.matterMark === "tile") ? 1 : 0;
  const gl = cv.getContext("webgl2", { premultipliedAlpha: true, alpha: true, antialias: false, preserveDrawingBuffer: !!opts.keep });
  if (!gl) { cv.style.display = "none"; return null; }
  const sh = (t, s) => { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(x)); return x; };
  const pr = gl.createProgram();
  gl.attachShader(pr, sh(gl.VERTEX_SHADER, "#version 300 es\nin vec2 a; void main(){ gl_Position = vec4(a, 0., 1.); }"));
  gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, FS));
  gl.bindAttribLocation(pr, 0, "a"); gl.linkProgram(pr); gl.useProgram(pr);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  const U = {}; for (const n of ["uRes", "uTime", "uDark", "uTile", "uAcc", "uZoom"]) U[n] = gl.getUniformLocation(pr, n);
  const m = { cv, gl, U, tile, t0: performance.now() - (opts.at ?? 14) * 1000, dark: opts.dark, acc: opts.acc, visible: true,
    draw(time) {
      const r = cv.getBoundingClientRect(), dpr = Math.min(devicePixelRatio || 1, 2) * (r.width < 64 ? 2 : 1);
      const w = Math.max(1, Math.round((r.width || cv.width) * dpr)), h = Math.max(1, Math.round((r.height || cv.height) * dpr));
      if (r.width && (cv.width !== w || cv.height !== h)) { cv.width = w; cv.height = h; }
      gl.viewport(0, 0, cv.width, cv.height);
      const dark = m.dark ?? (document.documentElement.classList.contains("matter-dark") || document.body.classList.contains("dark") ? 1 : 0);
      gl.uniform2f(U.uRes, cv.width, cv.height); gl.uniform1f(U.uTime, time); gl.uniform1f(U.uDark, dark); gl.uniform1f(U.uTile, tile);
      // small marks are framed closer, so the spheres still read at icon size
      gl.uniform1f(U.uZoom, !tile && r.width && r.width < 64 ? 0.66 : 1);
      gl.uniform3fv(U.uAcc, m.acc || api.accent);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    } };
  cv._mark = m; marks.push(m);
  if ("IntersectionObserver" in window) new IntersectionObserver((es) => { m.visible = es[0].isIntersecting; }).observe(cv);
  return m;
}
let favDone = false;
function favicon() {
  // a still frame of the tile, taken once, becomes the tab icon
  const c = document.createElement("canvas"); c.width = c.height = 128;
  c.style.cssText = "position:fixed;left:-200px;top:0;width:64px;height:64px";
  document.body.appendChild(c);
  const m = mount(c, { tile: true, keep: true, at: 14, dark: 0 });
  if (!m) return;
  m.draw(14);
  const url = c.toDataURL("image/png");
  marks.splice(marks.indexOf(m), 1); c.remove();
  let link = document.querySelector("link[rel~=icon]");
  if (!link) { link = document.createElement("link"); link.rel = "icon"; document.head.appendChild(link); }
  link.type = "image/png"; link.href = url;
}
function loop(now) {
  for (const m of marks) if (m.visible) m.draw(reduced ? 14 : (now - m.t0) / 1000);
  if (!favDone && me && me.hasAttribute("data-favicon")) { favDone = true; favicon(); }
  if (!reduced || marks.some((m) => !m.drawn && (m.drawn = true))) requestAnimationFrame(loop);
}
const api = { accent: [0.96, 0.5, 0.34], mount, marks };
window.MatterismMark = api;
function start() {
  if (me && me.dataset.accent) api.accent = me.dataset.accent.split(",").map(Number);
  document.querySelectorAll("canvas[data-matter-mark]").forEach((c) => mount(c));
  requestAnimationFrame(loop);
}
if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start();
})();
