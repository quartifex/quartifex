// Jugnu: a small creature made of glowing grains. About 140,000 grains fill a soft body; each is
// sprung to its place in the body, so the creature squashes, stretches, jiggles and morphs from
// one form to another. Its face (eyes, mouth, cheeks) is drawn crisp over the glow and follows the
// pointer. It likes being petted, startles at sudden movement, sulks when poked too often, and
// falls asleep when left alone. WebGPU only.

import { bloom } from "three/addons/tsl/display/BloomNode.js";
import {
  abs,
  atan,
  clamp,
  cos,
  dot,
  exp,
  Fn,
  float,
  floor,
  fract,
  hash,
  If,
  instancedArray,
  instanceIndex,
  length,
  max,
  min,
  mix,
  pass,
  pow,
  screenUV,
  sin,
  smoothstep,
  step,
  uniform,
  uv,
  vec2,
  vec3,
  vec4,
} from "three/tsl";
import * as THREE from "three/webgpu";

const N = 140000;
const MOTES = 420;
const SPARKS = 900;
const FLOOR = -0.66;

/* ---------- the forms, as distance functions (inside is negative) ---------- */
const v3 = (x, y, z) => ({ x, y, z });
const sub = (a, b) => v3(a.x - b.x, a.y - b.y, a.z - b.z);
const len = (a) => Math.hypot(a.x, a.y, a.z);
const sminF = (a, b, k) => {
  const h = Math.max(0, Math.min(1, 0.5 + (0.5 * (b - a)) / k));
  return b * (1 - h) + a * h - k * h * (1 - h);
};
const ellipsoid = (p, c, r) => {
  const q = v3((p.x - c.x) / r.x, (p.y - c.y) / r.y, (p.z - c.z) / r.z);
  const k0 = len(q);
  const k1 = Math.hypot(q.x / r.x, q.y / r.y, q.z / r.z);
  return k1 === 0 ? -Math.min(r.x, r.y, r.z) : (k0 * (k0 - 1)) / k1;
};
// a cone with rounded ends, from a (radius ra) to b (radius rb)
const roundCone = (p, a, b, ra, rb) => {
  const ba = sub(b, a);
  const pa = sub(p, a);
  const l2 = ba.x * ba.x + ba.y * ba.y + ba.z * ba.z;
  const t = Math.max(0, Math.min(1, (pa.x * ba.x + pa.y * ba.y + pa.z * ba.z) / l2));
  const q = sub(pa, v3(ba.x * t, ba.y * t, ba.z * t));
  return len(q) - (ra + (rb - ra) * t);
};
// each returns [distance, part]: 0 body, 1 ears, 2 frills, 3 tail, 4 whiskers, 5 hem
const FORMS = {
  Mochi: (p) => {
    let d = ellipsoid(p, v3(0, -0.02, 0), v3(0.8, 0.66, 0.7));
    d = Math.max(d, -(p.y - FLOOR - 0.04));
    return [d, 0];
  },
  Cat: (p) => {
    let d = ellipsoid(p, v3(0, 0.0, 0), v3(0.74, 0.7, 0.66));
    d = Math.max(d, -(p.y - FLOOR - 0.04));
    const s = Math.sign(p.x) || 1;
    const ear = roundCone(p, v3(s * 0.4, 0.42, 0), v3(s * 0.56, 0.9, -0.02), 0.2, 0.035);
    const tail = roundCone(p, v3(0.45, -0.5, -0.45), v3(0.9, -0.1, -0.62), 0.1, 0.06);
    let best = 0;
    let out = d;
    const e = sminF(out, ear, 0.07);
    if (ear < d) best = 1;
    out = e;
    const t = sminF(out, tail, 0.06);
    if (tail < out && tail < d) best = 3;
    out = t;
    return [out, best];
  },
  Axolotl: (p) => {
    const head = ellipsoid(p, v3(0, 0.14, 0), v3(0.72, 0.56, 0.58));
    const body = ellipsoid(p, v3(0, -0.42, -0.08), v3(0.38, 0.26, 0.34));
    let d = sminF(head, body, 0.12);
    const tail = roundCone(p, v3(0.2, -0.5, -0.3), v3(0.78, -0.56, -0.44), 0.16, 0.04);
    let part = 0;
    if (tail < d) part = 3;
    d = sminF(d, tail, 0.08);
    const s = Math.sign(p.x) || 1;
    for (let k = 0; k < 3; k++) {
      const y = 0.08 + k * 0.2;
      const f = roundCone(
        p,
        v3(s * 0.58, y, -0.02),
        v3(s * (0.98 - k * 0.04), y + 0.12 + k * 0.1, -0.04),
        0.075,
        0.04,
      );
      if (f < d) part = 2;
      d = sminF(d, f, 0.05);
    }
    return [d, part];
  },
  Ghost: (p) => {
    const top = len(sub(p, v3(0, 0.14, 0))) - 0.68;
    const r = Math.hypot(p.x, p.z);
    const skirt = Math.max(r - 0.68, Math.max(p.y - 0.14, -(p.y + 0.62)));
    const d = Math.min(top, skirt);
    return [d, p.y < -0.38 ? 5 : 0];
  },
  Bunny: (p) => {
    let d = ellipsoid(p, v3(0, -0.06, 0), v3(0.76, 0.6, 0.66));
    d = Math.max(d, -(p.y - FLOOR - 0.04));
    const s = Math.sign(p.x) || 1;
    const ear = roundCone(p, v3(s * 0.24, 0.42, -0.04), v3(s * 0.38, 1.18, -0.1), 0.15, 0.11);
    const e = Math.max(ear, Math.abs(p.z + 0.07) - 0.07);
    const part = e < d ? 1 : 0;
    return [sminF(d, e, 0.06), part];
  },
};
// where on each form the face sits, and how its features are spaced
const FACES = {
  Mochi: { y: 0.0, gap: 0.27, eyeY: 0.06, mouthY: -0.1, nose: true, mouth: "curve" },
  Cat: { y: 0.0, gap: 0.24, eyeY: 0.08, mouthY: -0.06, nose: false, mouth: "cat" },
  Axolotl: { y: 0.1, gap: 0.3, eyeY: 0.05, mouthY: -0.08, nose: false, mouth: "curve" },
  Ghost: { y: 0.18, gap: 0.22, eyeY: 0.06, mouthY: -0.12, nose: false, mouth: "curve" },
  Bunny: { y: -0.04, gap: 0.25, eyeY: 0.06, mouthY: -0.08, nose: true, mouth: "cat" },
};

/* ---------- colours: top, bottom, rim (linear), plus the eye glow for the night palette ---------- */
const PALETTES = {
  Moonlight: {
    top: [0.18, 0.22, 0.9],
    bottom: [0.45, 0.8, 1.0],
    rim: [0.7, 0.66, 1.0],
    bg: [0.006, 0.008, 0.03],
    prism: 0,
  },
  Mint: {
    top: [0.25, 0.9, 0.62],
    bottom: [0.75, 1.0, 0.75],
    rim: [0.6, 1.0, 0.85],
    bg: [0.004, 0.02, 0.035],
    prism: 0,
  },
  Prism: {
    top: [0.02, 0.02, 0.03],
    bottom: [0.06, 0.05, 0.08],
    rim: [1, 1, 1],
    bg: [0.0, 0.0, 0.0],
    prism: 1,
  },
  Ember: {
    top: [1.0, 0.32, 0.08],
    bottom: [1.0, 0.75, 0.3],
    rim: [1.0, 0.6, 0.35],
    bg: [0.03, 0.008, 0.004],
    prism: 0,
  },
  Rose: {
    top: [0.95, 0.3, 0.6],
    bottom: [1.0, 0.75, 0.85],
    rim: [1.0, 0.7, 0.9],
    bg: [0.025, 0.006, 0.02],
    prism: 0,
  },
  "Night teal": {
    top: [0.02, 0.06, 0.07],
    bottom: [0.03, 0.1, 0.12],
    rim: [0.15, 0.85, 0.75],
    bg: [0.008, 0.02, 0.024],
    prism: 0,
  },
};

/* ---------- moods: how the face is set and how the body moves ---------- */
// open, tilt (+ cross, - sad), bottom (cheeks lift the lower lid), arc (0 open eyes, 1 closed arcs),
// arcDir (1 happy arch, -1 asleep), pupil, mouth (0 curve, 1 o, 2 cat, 3 wavy, 4 open grin), curve,
// blush, look down, breathing rate, bounce, tremble, ears (+ up, - droop)
const MOODS = {
  Happy: {
    open: 0.92,
    tilt: 0,
    bottom: 0.3,
    arc: 0,
    arcDir: 1,
    pupil: 1,
    mouth: 0,
    curve: 0.8,
    blush: 0.45,
    down: 0,
    breath: 1.3,
    bounce: 0.25,
    tremble: 0,
    ears: 0.4,
  },
  Curious: {
    open: 1.12,
    tilt: -0.05,
    bottom: 0,
    arc: 0,
    arcDir: 1,
    pupil: 1.18,
    mouth: 1,
    curve: 0,
    blush: 0.15,
    down: 0,
    breath: 1.1,
    bounce: 0.05,
    tremble: 0,
    ears: 0.8,
  },
  Sleepy: {
    open: 0.34,
    tilt: -0.05,
    bottom: 0,
    arc: 0,
    arcDir: 1,
    pupil: 1,
    mouth: 0,
    curve: 0.05,
    blush: 0.1,
    down: 0.25,
    breath: 0.6,
    bounce: 0,
    tremble: 0,
    ears: -0.5,
  },
  Asleep: {
    open: 0,
    tilt: 0,
    bottom: 0,
    arc: 1,
    arcDir: -1,
    pupil: 1,
    mouth: 1,
    curve: 0,
    blush: 0.2,
    down: 0.2,
    breath: 0.4,
    bounce: 0,
    tremble: 0,
    ears: -0.8,
  },
  Grumpy: {
    open: 0.55,
    tilt: 0.42,
    bottom: 0.1,
    arc: 0,
    arcDir: 1,
    pupil: 0.95,
    mouth: 0,
    curve: -0.55,
    blush: 0,
    down: 0,
    breath: 1.6,
    bounce: 0,
    tremble: 0,
    ears: -0.2,
  },
  Shy: {
    open: 0.72,
    tilt: -0.12,
    bottom: 0.2,
    arc: 0,
    arcDir: 1,
    pupil: 1.05,
    mouth: 0,
    curve: 0.35,
    blush: 1,
    down: 0.6,
    breath: 1.2,
    bounce: 0,
    tremble: 0,
    ears: -0.3,
  },
  Scared: {
    open: 1.3,
    tilt: -0.3,
    bottom: 0,
    arc: 0,
    arcDir: 1,
    pupil: 0.5,
    mouth: 3,
    curve: 0,
    blush: 0,
    down: 0,
    breath: 2.6,
    bounce: 0,
    tremble: 1,
    ears: -0.9,
  },
  Excited: {
    open: 0,
    tilt: 0,
    bottom: 0,
    arc: 1,
    arcDir: 1,
    pupil: 1,
    mouth: 4,
    curve: 1,
    blush: 0.7,
    down: 0,
    breath: 2,
    bounce: 1,
    tremble: 0,
    ears: 1,
  },
  Sad: {
    open: 0.82,
    tilt: -0.4,
    bottom: 0,
    arc: 0,
    arcDir: 1,
    pupil: 1.25,
    mouth: 0,
    curve: -0.6,
    blush: 0,
    down: 0.35,
    breath: 0.8,
    bounce: 0,
    tremble: 0,
    ears: -1,
  },
};
const MOOD_NAMES = ["Follow me", ...Object.keys(MOODS).filter((m) => m !== "Asleep")];
const EYES = ["Glossy", "Dots", "Glowing", "Gleam"];

export async function createJugnu(canvas, options) {
  if (!("gpu" in navigator)) throw new Error("webgpu-unavailable");
  const renderer = new THREE.WebGPURenderer({ canvas, antialias: false });
  await renderer.init();
  if (!renderer.backend.isWebGPUBackend) {
    renderer.dispose();
    throw new Error("webgpu-unavailable");
  }
  const reduced = options.reducedMotion;
  const P = {
    form: "Mochi",
    palette: "Moonlight",
    mood: "Follow me",
    eyes: "Glossy",
    fireflies: true,
    reflection: true,
    cheeks: false,
  };

  /* ---------- the grains ---------- */
  const restData = new Float32Array(N * 4); // xyz, part
  const nrmData = new Float32Array(N * 4); // surface normal, random seed
  const rest = instancedArray(restData, "vec4");
  const nrm = instancedArray(nrmData, "vec4");
  const pos = instancedArray(N, "vec4");
  const vel = instancedArray(N, "vec4");

  // fill the form: grains crowd toward the surface so the edge glows, with a little fuzz outside it
  function sample(formName) {
    const f = FORMS[formName];
    const e = 0.004;
    let n = 0;
    let guard = 0;
    while (n < N && guard < N * 40) {
      guard++;
      const p = v3(
        Math.random() * 2.4 - 1.2,
        Math.random() * 2.1 - 0.75,
        Math.random() * 1.8 - 0.9,
      );
      const [d, part] = f(p);
      if (d > 0.05) continue;
      const keep = d > 0 ? 0.25 * (1 - d / 0.05) : 0.18 + 0.82 * Math.exp(d * 9);
      if (Math.random() > keep) continue;
      const gx = f(v3(p.x + e, p.y, p.z))[0] - f(v3(p.x - e, p.y, p.z))[0];
      const gy = f(v3(p.x, p.y + e, p.z))[0] - f(v3(p.x, p.y - e, p.z))[0];
      const gz = f(v3(p.x, p.y, p.z + e))[0] - f(v3(p.x, p.y, p.z - e))[0];
      const gl = Math.hypot(gx, gy, gz) || 1;
      // part in the whole number, depth below the surface in the fraction
      restData.set([p.x, p.y, p.z, part + Math.min(0.99, Math.max(0, -d) / 0.4)], n * 4);
      nrmData.set([gx / gl, gy / gl, gz / gl, Math.random()], n * 4);
      n++;
    }
    // whiskers, for the cat: a few fine lines of grains
    if (formName === "Cat") {
      let w = 0;
      for (let s = -1; s <= 1; s += 2)
        for (let k = 0; k < 3; k++)
          for (let j = 0; j < 700; j++, w++) {
            const t = j / 700;
            const i = (N - 1 - w) * 4;
            const ang = (k - 1) * 0.16;
            restData.set(
              [s * (0.5 + t * 0.42), -0.05 + Math.sin(ang) * t * 0.42 + k * 0.02, 0.5 - t * 0.1, 4],
              i,
            );
            nrmData.set([s, 0, 0.3, Math.random()], i);
          }
    }
    rest.value.needsUpdate = true;
    nrm.value.needsUpdate = true;
  }
  // the front of the face: march along +z from inside the body to its surface
  function faceDepth(formName, y) {
    const f = FORMS[formName];
    let z = 0;
    for (let i = 0; i < 200; i++) {
      if (f(v3(0, y, z))[0] > 0) break;
      z += 0.005;
    }
    return z;
  }

  /* ---------- the body's motion, set each frame from the creature's state ---------- */
  const uTime = uniform(0);
  const uDt = uniform(1 / 60);
  const uSquash = uniform(1);
  const uBreath = uniform(0.02);
  const uBreathRate = uniform(1.3);
  const uLean = uniform(new THREE.Vector2());
  const uLift = uniform(0); // hop height
  const uJig = uniform(0);
  const uEars = uniform(0.4);
  const uTremble = uniform(0);
  const uFuzz = uniform(0.35);
  const uSoft = uniform(0.5);
  const uGrab = uniform(new THREE.Vector4(0, 0, 0, 0)); // grab point (local), weight
  const uGrabDelta = uniform(new THREE.Vector3());
  const uPoke = uniform(new THREE.Vector4(0, 0, 0, 0)); // poke point (local), strength
  const uBurst = uniform(0); // one frame of outward kick: it puffs into dust, then gathers itself

  const deform = (r, partDepth, n, seed) => {
    const part = floor(partDepth);
    const t = uTime;
    const p = r.toVar();
    const side = p.x.sign();
    // ears perk or droop with the mood, and twitch now and then
    If(part.equal(1), () => {
      const above = max(r.y.sub(0.42), 0);
      const twitch = sin(t.mul(7).add(side.mul(1.7)))
        .mul(smoothstep(0.92, 1, sin(t.mul(0.9).add(side))))
        .mul(0.25);
      p.x.addAssign(side.mul(above).mul(twitch.add(uEars.mul(-0.25)).add(0.05)));
      p.y.subAssign(above.mul(max(uEars.negate(), 0)).mul(0.35));
    });
    // frills wave like weed in a current
    If(part.equal(2), () => {
      p.y.addAssign(
        sin(t.mul(2.6).add(r.x.mul(5)))
          .mul(0.045)
          .mul(abs(r.x).sub(0.5).max(0).mul(3)),
      );
    });
    // a tail swishes
    If(part.equal(3), () => {
      p.x.addAssign(
        sin(t.mul(2.2).sub(r.z.mul(4)))
          .mul(0.12)
          .mul(max(r.z.negate().sub(0.3), 0).mul(2)),
      );
    });
    // whiskers twitch
    If(part.equal(4), () => {
      p.y.addAssign(sin(t.mul(9).add(r.x.mul(3))).mul(0.006));
    });
    // a ghost's hem ripples
    If(part.equal(5), () => {
      p.y.addAssign(
        sin(atan(r.z, r.x).mul(5).add(t.mul(2.6)))
          .mul(0.05)
          .mul(smoothstep(-0.38, -0.62, r.y)),
      );
    });
    // squash keeps the volume: taller is thinner
    const sy = uSquash;
    const sxz = float(1).div(sy.sqrt());
    const breathe = float(1).add(uBreath.mul(sin(t.mul(uBreathRate))));
    const h = p.y.sub(FLOOR);
    const q = vec3(
      p.x.mul(sxz).mul(breathe),
      h.mul(sy).mul(breathe).add(FLOOR),
      p.z.mul(sxz).mul(breathe),
    ).toVar();
    // leaning toward what it watches, more at the top than the bottom
    q.x.addAssign(uLean.x.mul(h));
    q.z.addAssign(uLean.y.mul(h));
    // a jiggle runs up the body after a poke or a landing
    q.x.addAssign(
      uJig
        .mul(sin(h.mul(5).sub(t.mul(14))))
        .mul(h)
        .mul(0.12),
    );
    // held: the part near the hand follows it, and the rest comes after
    const gd = r.xy.sub(uGrab.xy);
    const gw = exp(dot(gd, gd).mul(-5)).mul(uGrab.w);
    q.addAssign(uGrabDelta.mul(gw));
    // a poke dents the front
    const pd = q.xy.sub(uPoke.xy);
    const dent = exp(dot(pd, pd).mul(-22)).mul(uPoke.w).mul(max(n.z, 0));
    q.z.subAssign(dent.mul(0.22));
    q.xy.addAssign(pd.mul(dent).mul(0.6));
    // trembling, when scared
    q.x.addAssign(
      sin(t.mul(53).add(seed.mul(9)))
        .mul(uTremble)
        .mul(0.008),
    );
    q.y.addAssign(uLift);
    return q;
  };

  const init = Fn(() => {
    const r = rest.element(instanceIndex);
    pos.element(instanceIndex).assign(vec4(r.xyz, 1));
    vel.element(instanceIndex).assign(vec4(0));
  })().compute(N);
  const update = Fn(() => {
    const i = instanceIndex;
    const r = rest.element(i);
    const n = nrm.element(i);
    const target = deform(r.xyz, r.w, n.xyz, n.w).toVar();
    // each grain drifts a little about its place, so the body shimmers like fur or mist
    const s = n.w.mul(100);
    const drift = vec3(
      sin(uTime.mul(1.3).add(s)),
      sin(uTime.mul(1.7).add(s.mul(1.3))),
      sin(uTime.mul(1.1).add(s.mul(0.7))),
    ).mul(uFuzz.mul(0.018));
    target.addAssign(drift.add(n.xyz.mul(uFuzz.mul(0.012).mul(sin(uTime.mul(2).add(s.mul(2)))))));
    const p = pos.element(i);
    const v = vel.element(i);
    // springs: softer means more jelly
    const k = mix(float(260), float(60), uSoft);
    const c = mix(float(26), float(8), uSoft);
    const a = target.sub(p.xyz).mul(k).sub(v.xyz.mul(c));
    // a puff: every grain is thrown outward, each a little differently, and the springs bring it home
    const scatter = vec3(sin(s.mul(7.1)), sin(s.mul(3.3)).add(0.5), sin(s.mul(5.7))).mul(0.7);
    const kick = n.xyz.add(scatter).mul(uBurst.mul(n.w.mul(0.9).add(0.35)));
    const nv = v.xyz.add(a.mul(uDt)).add(kick);
    vel.element(i).assign(vec4(nv, 0));
    pos.element(i).assign(vec4(p.xyz.add(nv.mul(uDt)), 1));
  })().compute(N);

  /* ---------- drawing the grains ---------- */
  const uTop = uniform(new THREE.Color());
  const uBottom = uniform(new THREE.Color());
  const uRim = uniform(new THREE.Color());
  const uPrism = uniform(0);
  const uGain = uniform(1);
  const additive = {
    transparent: true,
    depthWrite: false,
    depthTest: false,
    blending: THREE.AdditiveBlending,
  };
  const scene = new THREE.Scene();
  const hueOf = (a) =>
    vec3(sin(a), sin(a.add(2.094)), sin(a.add(4.189)))
      .mul(0.5)
      .add(0.5);
  const grainColour = (r, n, flicker, depth) => {
    // lit from within, brightest low down and at the rim, as a soft lamp is
    const height = smoothstep(-0.65, 0.75, r.y);
    const base = mix(uBottom, uTop, height);
    // the rim belongs to grains near the surface; deep ones stay the body's colour
    const rimK = pow(float(1).sub(abs(n.z)), 2.2).mul(smoothstep(0.35, 0.05, depth));
    const rimCol = mix(uRim, hueOf(atan(n.y, n.x).mul(1.0).add(uTime.mul(0.4))).mul(1.4), uPrism);
    const under = smoothstep(-0.2, -0.65, r.y).mul(0.6);
    return base
      .mul(float(0.55).add(under))
      .add(rimCol.mul(rimK).mul(mix(float(0.9), float(2.2), uPrism)))
      .mul(flicker);
  };
  {
    const p = pos.toAttribute();
    const r = rest.toAttribute();
    const n = nrm.toAttribute();
    const material = new THREE.SpriteNodeMaterial(additive);
    material.positionNode = p.xyz;
    // most grains shimmer; a few glint like frost
    const glint = step(0.955, n.w)
      .mul(
        pow(
          sin(uTime.mul(2.4).add(n.w.mul(900)))
            .mul(0.5)
            .add(0.5),
          10,
        ),
      )
      .mul(7);
    const twinkle = float(0.75)
      .add(sin(uTime.mul(3).add(n.w.mul(80))).mul(0.25))
      .add(glint);
    material.scaleNode = float(0.011).add(n.w.mul(0.008));
    const d = uv().sub(0.5);
    const shape = exp(dot(d, d).mul(-16));
    const whisker = floor(r.w).equal(4).select(float(2.5), float(1));
    // brightness per grain is set by how many there are, so the body glows its colour instead of burning white
    material.colorNode = vec4(
      grainColour(r.xyz, n.xyz, twinkle, fract(r.w))
        .mul(shape)
        .mul(uGain)
        .mul(4200 / N)
        .mul(whisker),
      1,
    );
    const mesh = new THREE.Sprite(material);
    mesh.count = N;
    mesh.frustumCulled = false;
    scene.add(mesh);
  }
  // a dim reflection in a dark floor
  const uReflect = uniform(1);
  {
    const p = pos.toAttribute();
    const r = rest.toAttribute();
    const n = nrm.toAttribute();
    const material = new THREE.SpriteNodeMaterial(additive);
    const y = float(FLOOR * 2).sub(p.y);
    material.positionNode = vec3(p.x, y, p.z);
    material.scaleNode = float(0.016).add(n.w.mul(0.01));
    const d = uv().sub(0.5);
    const shape = exp(dot(d, d).mul(-12));
    // fainter the further below the floor
    const away = exp(y.sub(FLOOR).mul(4)).clamp(0, 1);
    material.colorNode = vec4(
      grainColour(r.xyz, n.xyz, float(1), fract(r.w))
        .mul(shape)
        .mul(uGain)
        .mul(840 / N)
        .mul(away)
        .mul(uReflect),
      1,
    );
    const mesh = new THREE.Sprite(material);
    mesh.count = N;
    mesh.frustumCulled = false;
    scene.add(mesh);
  }

  /* ---------- fireflies about it, and sparks when it is happy ---------- */
  const uMotes = uniform(1);
  {
    const material = new THREE.SpriteNodeMaterial(additive);
    const i = float(instanceIndex);
    const h1 = hash(i.add(1.3));
    const h2 = hash(i.add(7.1));
    const h3 = hash(i.add(13.7));
    const t = uTime.mul(h3.mul(0.15).add(0.05));
    const a = h1.mul(6.283).add(t);
    const rr = h2.mul(1.9).add(0.9);
    const mp = vec3(
      cos(a).mul(rr),
      sin(t.mul(1.7).add(h3.mul(9)))
        .mul(0.6)
        .add(h2.mul(1.6))
        .sub(0.3),
      sin(a).mul(rr).mul(0.6).sub(0.4),
    );
    material.positionNode = mp;
    material.scaleNode = h3.mul(0.012).add(0.006);
    const d = uv().sub(0.5);
    const blink = smoothstep(0.55, 1, sin(uTime.mul(h1.mul(2).add(0.6)).add(h2.mul(40))));
    material.colorNode = vec4(
      mix(uRim, uBottom, h1)
        .mul(exp(dot(d, d).mul(-18)))
        .mul(blink)
        .mul(uMotes)
        .mul(1.6),
      1,
    );
    const mesh = new THREE.Sprite(material);
    mesh.count = MOTES;
    mesh.frustumCulled = false;
    scene.add(mesh);
  }
  const spark = instancedArray(SPARKS, "vec4"); // position, age (s)
  const sparkV = instancedArray(SPARKS, "vec4");
  const uEmit = uniform(new THREE.Vector4(0, 0, 0, 0)); // where, how many
  const uEmitAt = uniform(0);
  const sparks = Fn(() => {
    const i = instanceIndex;
    const s = spark.element(i);
    const v = sparkV.element(i);
    const fi = float(i);
    const rel = fi.sub(uEmitAt).add(SPARKS).mod(SPARKS);
    If(rel.lessThan(uEmit.w), () => {
      const h1 = hash(fi.add(uTime.mul(13.1)));
      const h2 = hash(fi.add(uTime.mul(7.7)).add(3));
      const h3 = hash(fi.add(uTime.mul(3.3)).add(9));
      const dir = vec3(h1.sub(0.5), h2.mul(0.8).add(0.4), h3.sub(0.5).mul(0.6));
      spark.element(i).assign(vec4(uEmit.xyz.add(dir.mul(0.25)), 0));
      sparkV.element(i).assign(vec4(dir.mul(1.6), 0));
    }).Else(() => {
      const nv = v.xyz.mul(float(1).sub(uDt.mul(1.6))).add(vec3(0, 0.25, 0).mul(uDt));
      sparkV.element(i).assign(vec4(nv, 0));
      spark.element(i).assign(vec4(s.xyz.add(nv.mul(uDt)), s.w.add(uDt)));
    });
  })().compute(SPARKS);
  const sparkInit = Fn(() => {
    spark.element(instanceIndex).assign(vec4(0, -50, 0, 99));
  })().compute(SPARKS);
  {
    const s = spark.toAttribute();
    const material = new THREE.SpriteNodeMaterial(additive);
    material.positionNode = s.xyz;
    const life = smoothstep(1.4, 0.2, s.w).mul(smoothstep(0, 0.05, s.w));
    material.scaleNode = life.mul(0.035).add(0.002);
    const d = uv().sub(0.5);
    // a little four-pointed star
    const star = exp(abs(d.x).mul(abs(d.y)).mul(-900))
      .mul(exp(dot(d, d).mul(-6)))
      .add(exp(dot(d, d).mul(-60)));
    material.colorNode = vec4(
      mix(uRim, vec3(1, 0.95, 0.8), 0.5)
        .mul(star)
        .mul(life)
        .mul(2.2),
      1,
    );
    const mesh = new THREE.Sprite(material);
    mesh.count = SPARKS;
    mesh.frustumCulled = false;
    scene.add(mesh);
  }
  // z's when it sleeps
  const uSleep = uniform(0);
  const uHead = uniform(new THREE.Vector3(0, 0.5, 0));
  {
    const material = new THREE.SpriteNodeMaterial(additive);
    const i = float(instanceIndex);
    const ph = fract(uTime.mul(0.28).add(i.div(3)));
    material.positionNode = uHead.add(vec3(ph.mul(0.35).add(0.25), ph.mul(0.7).add(0.15), 0.1));
    material.scaleNode = ph.mul(0.1).add(0.07);
    const q = uv().sub(0.5).mul(2);
    // the letter z: two bars and a diagonal
    const bar = (y) => smoothstep(0.16, 0.08, abs(q.y.sub(y))).mul(step(abs(q.x), 0.55));
    const diag = smoothstep(0.17, 0.08, abs(q.y.sub(q.x.mul(0.85))))
      .mul(step(abs(q.x), 0.55))
      .mul(step(abs(q.y), 0.5));
    const z = clamp(bar(0.5).add(bar(-0.5)).add(diag), 0, 1);
    const life = smoothstep(0, 0.15, ph).mul(smoothstep(1, 0.6, ph));
    material.colorNode = vec4(uRim.mul(z).mul(life).mul(uSleep).mul(1.4), 1);
    const mesh = new THREE.Sprite(material);
    mesh.count = 3;
    mesh.frustumCulled = false;
    scene.add(mesh);
  }
  // a lamp at its heart, beating with its breath
  {
    const material = new THREE.SpriteNodeMaterial(additive);
    material.positionNode = vec3(uLean.x.mul(0.5), uLift.sub(0.12), 0);
    material.scaleNode = float(3.4);
    const d = uv().sub(0.5);
    const beat = float(1).add(sin(uTime.mul(uBreathRate)).mul(0.2));
    material.colorNode = vec4(
      uBottom
        .mul(exp(dot(d, d).mul(-26)).sub(0.0015).max(0))
        .mul(0.09)
        .mul(beat),
      1,
    );
    const heart = new THREE.Sprite(material);
    heart.frustumCulled = false;
    scene.add(heart);
  }
  // a soft pool of light where it sits
  const uPool = uniform(1);
  {
    const material = new THREE.MeshBasicNodeMaterial(additive);
    const d = uv().sub(0.5).mul(vec2(1, 3.2));
    material.colorNode = vec4(
      mix(uBottom, uRim, 0.5)
        .mul(exp(dot(d, d).mul(-9)))
        .mul(0.1)
        .mul(uPool),
      1,
    );
    const pool = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 1.2), material);
    pool.rotation.x = -Math.PI / 2;
    pool.position.y = FLOOR + 0.002;
    scene.add(pool);
  }

  /* ---------- the face, drawn crisp over the glow ---------- */
  const F = {
    open: uniform(1),
    tilt: uniform(0),
    bottom: uniform(0),
    arc: uniform(0),
    arcDir: uniform(1),
    pupil: uniform(1),
    mouth: uniform(0),
    curve: uniform(0.6),
    blush: uniform(0),
    look: uniform(new THREE.Vector2()),
    blink: uniform(1),
    gap: uniform(0.27),
    eyeY: uniform(0.06),
    mouthY: uniform(-0.1),
    nose: uniform(1),
    size: uniform(1),
    style: uniform(0),
    eyeCol: uniform(new THREE.Color()),
    ring: uniform(new THREE.Color()),
    catMouth: uniform(0),
  };
  const faceMat = new THREE.MeshBasicNodeMaterial({
    transparent: true,
    depthTest: false,
    depthWrite: false,
  });
  {
    const q = uv().sub(0.5).mul(vec2(1.0, 0.7));
    const aa = float(0.006);
    // layers are composited as plain expressions: each lays its colour over what is below
    let col = vec3(0);
    let alpha = float(0);
    const over = (c, a) => {
      col = mix(col, c, a);
      alpha = alpha.add(a.mul(float(1).sub(alpha)));
    };
    // cheeks
    for (const s of [-1, 1]) {
      const d = q.sub(vec2(F.gap.add(0.1).mul(s), F.eyeY.sub(0.11))).mul(vec2(1, 1.7));
      over(vec3(1.0, 0.45, 0.55), exp(dot(d, d).mul(-90)).mul(F.blush).mul(0.55));
    }
    const rx = F.size.mul(0.09);
    const ry = F.size.mul(0.105);
    for (const s of [-1, 1]) {
      const d = q.sub(vec2(F.gap.mul(s), F.eyeY));
      const open = max(F.open.mul(F.blink), 0.04);
      const e = length(d.div(vec2(rx, ry.mul(open))));
      let inside = smoothstep(1, float(1).sub(aa.div(rx).mul(1.5)), e);
      // the upper lid: tilted toward the nose when cross, away from it when sad
      const toNose = d.x.mul(-s);
      const lidY = ry
        .mul(open)
        .mul(0.98)
        .sub(F.tilt.mul(toNose.add(rx)).mul(0.9));
      inside = inside.mul(smoothstep(aa, aa.negate(), d.y.sub(lidY)));
      // the lower lid lifts into a crescent when it smiles
      const bottomY = ry
        .mul(open)
        .negate()
        .add(F.bottom.mul(ry).mul(float(1.2).sub(d.x.div(rx).pow(2).mul(0.7))));
      inside = inside.mul(smoothstep(aa.negate(), aa, d.y.sub(bottomY)));
      // closed eyes: an arch for joy, a hammock for sleep
      const ring = abs(length(d.div(vec2(rx, ry.mul(0.75)))).sub(1));
      const arc = smoothstep(0.24, 0.12, ring).mul(step(0, d.y.mul(F.arcDir)));
      const eye = mix(inside, arc, F.arc);
      // the eye itself, by style
      const pupilD = length(
        d
          .sub(F.look.mul(rx).mul(0.35))
          .div(vec2(rx, ry.mul(open)).mul(0.78).mul(F.pupil.min(1.25))),
      );
      const pupil = smoothstep(1, 0.9, pupilD);
      const glossy = mix(F.ring, F.eyeCol, pupil);
      const slit = smoothstep(
        0.22,
        0.12,
        abs(d.x.sub(F.look.x.mul(rx).mul(0.3)).div(rx.mul(F.pupil.mul(0.6).add(0.15)))),
      );
      const glowing = mix(vec3(1.6, 0.75, 0.12), vec3(0.05, 0.02, 0), slit.mul(F.arc.oneMinus()));
      const eyeColour = F.style
        .equal(0)
        .select(
          glossy,
          F.style.equal(1).select(F.eyeCol, F.style.equal(2).select(glowing, vec3(2.2, 2.2, 2.4))),
        );
      const arcColour = F.style
        .equal(2)
        .select(vec3(1.6, 0.75, 0.12), F.style.equal(3).select(vec3(2.2), F.eyeCol));
      over(mix(eyeColour, arcColour, F.arc), eye);
      // highlights, on glossy and dot eyes, while they are open
      const hl = F.style
        .lessThan(2)
        .select(float(1), float(0))
        .mul(F.arc.oneMinus())
        .mul(smoothstep(0.25, 0.5, open));
      const h1 = length(d.sub(vec2(rx.mul(0.3), ry.mul(open).mul(0.35))).div(rx.mul(0.26)));
      const h2 = length(d.sub(vec2(rx.mul(-0.28), ry.mul(open).mul(-0.3))).div(rx.mul(0.11)));
      over(
        vec3(1),
        smoothstep(1, 0.75, h1)
          .add(smoothstep(1, 0.7, h2).mul(0.8))
          .clamp(0, 1)
          .mul(hl)
          .mul(inside),
      );
    }
    // nose
    {
      const d = q.sub(vec2(0, F.eyeY.sub(0.075))).div(vec2(0.018, 0.013));
      over(
        F.eyeCol,
        smoothstep(1, 0.75, length(d))
          .mul(F.nose)
          .mul(F.style.equal(3).select(float(0), float(1))),
      );
    }
    // mouths
    {
      const m = q.sub(vec2(0, F.mouthY));
      const ink = F.style.equal(3).select(vec3(2.0), F.eyeCol);
      const thick = float(0.009);
      // a curve: a smile or a frown
      const w = float(0.085);
      const cy = F.curve.mul(m.x.div(w).pow(2).sub(0.4)).mul(0.035);
      const curve = smoothstep(thick, thick.mul(0.4), abs(m.y.sub(cy))).mul(
        smoothstep(w.add(0.004), w, abs(m.x)),
      );
      // a little o
      const o = smoothstep(0.03, 0.022, length(m.div(vec2(1, 1.25))));
      // the cat's mouth: two small arcs
      const c1 = abs(length(m.sub(vec2(-0.024, 0.008))).sub(0.024));
      const c2 = abs(length(m.sub(vec2(0.024, 0.008))).sub(0.024));
      const cat = smoothstep(thick, thick.mul(0.3), min(c1, c2)).mul(step(m.y, 0.008));
      // a wobbly line
      const wav = smoothstep(thick, thick.mul(0.3), abs(m.y.sub(sin(m.x.mul(90)).mul(0.008)))).mul(
        smoothstep(0.07, 0.066, abs(m.x)),
      );
      // an open grin, with a tongue
      const grinD = m.div(vec2(0.075, 0.06));
      const grin = smoothstep(1, 0.9, length(grinD)).mul(step(m.y, 0.0));
      const tongue = smoothstep(1, 0.85, length(m.sub(vec2(0, -0.04)).div(vec2(0.045, 0.025)))).mul(
        grin,
      );
      const kind = F.mouth;
      const curveOrCat = F.catMouth
        .greaterThan(0.5)
        .and(F.curve.greaterThan(0.2))
        .select(cat, curve);
      const mask = kind
        .equal(0)
        .select(
          curveOrCat,
          kind.equal(1).select(o, kind.equal(2).select(cat, kind.equal(3).select(wav, grin))),
        );
      over(ink, mask);
      over(vec3(1.0, 0.4, 0.45), tongue.mul(kind.equal(4).select(float(1), float(0))));
    }
    faceMat.colorNode = col;
    faceMat.opacityNode = alpha;
  }
  const face = new THREE.Mesh(new THREE.PlaneGeometry(1, 0.7), faceMat);
  face.renderOrder = 10;
  face.frustumCulled = false;
  scene.add(face);

  /* ---------- background: a dark room with a little grain ---------- */
  const uBg = uniform(new THREE.Color());
  scene.backgroundNode = uBg.mul(
    float(1.6)
      .sub(screenUV.sub(vec2(0.5, 0.55)).length().mul(1.8))
      .max(0.2),
  );

  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 40);
  camera.position.set(0, 0.25, 4.7);
  camera.lookAt(0, 0.05, 0);

  const Pipeline = THREE.RenderPipeline ?? THREE.PostProcessing;
  const pipeline = new Pipeline(renderer);
  const uBloom = uniform(0.8);
  const uGrain = uniform(1);
  {
    const scenePass = pass(scene, camera);
    const colour = scenePass.getTextureNode("output");
    const glow = bloom(colour, 1, 0.55, 0.05);
    const hdr = colour.rgb.add(glow.rgb.mul(uBloom));
    const gp = screenUV.mul(vec2(1731, 977)).add(fract(uTime.mul(7.3)).mul(100));
    const g = fract(sin(dot(gp, vec2(12.9898, 78.233))).mul(43758.5453))
      .sub(0.5)
      .mul(0.045)
      .mul(uGrain);
    const toned = float(1).sub(exp(hdr.mul(1.3).negate()));
    pipeline.outputNode = vec4(toned.add(g.mul(toned.add(0.15))), 1);
  }

  /* ---------- the creature's state ---------- */
  const S = {
    squash: 1,
    squashV: 0,
    lift: 0,
    liftV: 0,
    jig: 0,
    lean: new THREE.Vector2(),
    look: new THREE.Vector2(),
    lookTo: new THREE.Vector2(),
    poke: 0,
    pokeAt: new THREE.Vector2(),
    grab: null,
    grabDelta: new THREE.Vector3(),
    grabV: new THREE.Vector3(),
    idle: 0,
    pet: 0,
    annoy: 0,
    fright: 0,
    mood: "Happy",
    moodHold: 0,
    blinkT: 2,
    blink: 1,
    emitAt: 0,
    form: P.form,
    face: { ...MOODS.Happy },
    faceZ: 0.7,
    excited: 0,
    wave: 0,
    burst: 0,
  };
  let eyeSize = 1.12;
  function setForm(name) {
    P.form = name;
    sample(name);
    const f = FACES[name];
    F.gap.value = f.gap;
    F.eyeY.value = f.eyeY;
    F.mouthY.value = f.mouthY;
    F.nose.value = f.nose ? 1 : 0;
    F.catMouth.value = f.mouth === "cat" ? 1 : 0;
    S.faceY = f.y;
    S.faceZ = faceDepth(name, f.y + f.eyeY * 0.5);
    S.squashV -= 2.5; // it shakes itself into the new shape
    S.burst = 2.2; // and comes apart on the way
  }
  function setPalette(name) {
    P.palette = name;
    const c = PALETTES[name];
    uTop.value.setRGB(...c.top);
    uBottom.value.setRGB(...c.bottom);
    uRim.value.setRGB(...c.rim);
    uBg.value.setRGB(...c.bg);
    uPrism.value = c.prism;
    uGain.value = name === "Prism" || name === "Night teal" ? 1.4 : 1;
    applyEyes();
  }
  function applyEyes() {
    F.style.value = EYES.indexOf(P.eyes);
    const dark = P.palette === "Prism" || P.palette === "Night teal";
    F.eyeCol.value.setRGB(0.012, 0.012, 0.03);
    const r = PALETTES[P.palette].rim;
    F.ring.value.setRGB(...r.map((v) => (dark ? 0.2 + v * 0.3 : 0.25 + v * 0.45)));
  }

  /* ---------- pointer ---------- */
  const raycaster = new THREE.Raycaster();
  const plane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
  let pointer = null;
  let lastPointer = null;
  let pointerSpeed = 0;
  let pressed = null;
  let lastClick = 0;
  const toWorld = (e) => {
    const r = canvas.getBoundingClientRect();
    const ndc = new THREE.Vector2(
      ((e.clientX - r.left) / r.width) * 2 - 1,
      -((e.clientY - r.top) / r.height) * 2 + 1,
    );
    raycaster.setFromCamera(ndc, camera);
    const hit = new THREE.Vector3();
    raycaster.ray.intersectPlane(plane, hit);
    return hit;
  };
  // is a point on the creature? (in the plane through its middle)
  const onBody = (p) => FORMS[P.form](v3(p.x, p.y - S.lift, 0))[0] < 0.08;
  function onDown(e) {
    canvas.focus();
    canvas.setPointerCapture(e.pointerId);
    const p = toWorld(e);
    pointer = p;
    const now = performance.now();
    if (onBody(p)) {
      if (now - lastClick < 320) hop(1);
      lastClick = now;
      pressed = { at: p.clone(), t: now, moved: 0 };
      S.grab = { local: new THREE.Vector2(p.x, p.y - S.lift) };
      // a boop: the front dents where it was touched
      S.poke = 1;
      S.pokeAt.set(p.x, p.y - S.lift);
      S.squashV -= 1.2;
      S.annoy += 0.34;
      S.idle = 0;
      chirp(S.annoy > 1 ? 260 : 620 + Math.random() * 200, 0.09);
      if (S.annoy > 1) S.burst = 2.2; // a huff
    }
  }
  function onMove(e) {
    const p = toWorld(e);
    if (lastPointer) {
      const d = p.distanceTo(lastPointer);
      pointerSpeed = pointerSpeed * 0.7 + d * 30 * 0.3;
      // stroking it, gently, is petting
      if (!pressed && onBody(p) && d > 0.004 && d < 0.08) {
        S.pet = Math.min(1.6, S.pet + d * 2.4);
        if (Math.random() < 0.35) emit(p.x, p.y, 0.4, 1);
      }
      if (pressed) pressed.moved += d;
    }
    // a sudden dash close by startles it
    if (pointerSpeed > 5 && p.distanceTo(new THREE.Vector3(0, S.lift, 0)) < 1.6 && !pressed)
      S.fright = Math.min(1, S.fright + 0.25);
    lastPointer = p;
    pointer = p;
    S.idle = Math.min(S.idle, 6);
    if (S.mood === "Asleep" && pointerSpeed > 0.6) wake();
  }
  function onUp() {
    if (S.grab) {
      // let go: it springs back and wobbles
      S.grabV.copy(S.grabDelta).multiplyScalar(-6);
      S.jig = Math.min(1, S.grabDelta.length() * 2);
      S.burst = Math.max(S.burst, S.grabDelta.length() * 3);
    }
    S.grab = null;
    pressed = null;
  }
  function onLeave() {
    pointer = null;
    lastPointer = null;
  }
  const onKey = (e) => {
    if (e.key === " " || e.key === "Enter") {
      hop(1);
      e.preventDefault();
    }
  };
  canvas.addEventListener("pointerdown", onDown);
  canvas.addEventListener("pointermove", onMove);
  canvas.addEventListener("pointerup", onUp);
  canvas.addEventListener("pointercancel", onUp);
  canvas.addEventListener("pointerleave", onLeave);
  canvas.addEventListener("keydown", onKey);

  function hop(power) {
    if (S.lift > 0.02) return;
    S.squashV -= 3 * power; // crouch first
    S.hopPending = 0.12;
    S.hopPower = power;
    S.idle = 0;
    S.excited = Math.min(1, S.excited + 0.4);
    chirp(880, 0.12, 1.4);
  }
  function wake() {
    S.mood = "Curious";
    S.moodHold = 2.5;
    S.idle = 0;
    S.squashV += 2;
    chirp(500, 0.12, 1.6);
  }
  function emit(x, y, z, count) {
    uEmit.value.set(x, y, z, count);
    uEmitAt.value = S.emitAt;
    S.emitAt = (S.emitAt + count) % SPARKS;
    renderer.compute(sparks);
    uEmit.value.w = 0;
  }

  /* ---------- sound: small synthesised chirps, a purr, and breathing in sleep ---------- */
  const audio = { ctx: null, on: false, purr: null, purrGain: null };
  function setSound(on) {
    if (on && !audio.ctx) {
      const C = new AudioContext();
      const out = C.createGain();
      out.gain.value = 0.5;
      out.connect(C.destination);
      // purr: a low hum, pulsed
      const o = C.createOscillator();
      o.type = "sawtooth";
      o.frequency.value = 26;
      const lp = C.createBiquadFilter();
      lp.type = "lowpass";
      lp.frequency.value = 180;
      const g = C.createGain();
      g.gain.value = 0;
      o.connect(lp).connect(g).connect(out);
      o.start();
      Object.assign(audio, { ctx: C, out, purr: o, purrGain: g });
    }
    if (!audio.ctx) return;
    audio.on = on;
    audio.ctx.resume();
    if (!on) audio.purrGain.gain.setTargetAtTime(0, audio.ctx.currentTime, 0.2);
  }
  function chirp(freq, dur, rise = 1.25) {
    if (!audio.on) return;
    const C = audio.ctx;
    const o = C.createOscillator();
    o.type = "sine";
    const g = C.createGain();
    const t = C.currentTime;
    o.frequency.setValueAtTime(freq, t);
    o.frequency.exponentialRampToValueAtTime(freq * rise, t + dur);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.12, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur + 0.05);
    o.connect(g).connect(audio.out);
    o.start(t);
    o.stop(t + dur + 0.08);
  }

  /* ---------- settings ---------- */
  let fixedMood = null;
  const mix1 = (a, b, k) => a + (b - a) * k;
  function chooseMood(dt) {
    if (fixedMood) return fixedMood;
    S.idle += dt;
    S.pet = Math.max(0, S.pet - dt * 0.25);
    S.annoy = Math.max(0, S.annoy - dt * 0.18);
    S.fright = Math.max(0, S.fright - dt * 0.6);
    S.excited = Math.max(0, S.excited - dt * 0.4);
    if (S.moodHold > 0) {
      S.moodHold -= dt;
      return S.mood;
    }
    if (S.mood === "Asleep" && S.idle > 12) return "Asleep";
    if (S.fright > 0.5) return "Scared";
    if (S.annoy > 1.1) return "Grumpy";
    if (S.excited > 0.6) return "Excited";
    if (S.pet > 1.1) return "Excited";
    if (S.pet > 0.35) return "Happy";
    if (S.idle > 26) return "Asleep";
    if (S.idle > 14) return "Sleepy";
    if (pointer && pointer.distanceTo(new THREE.Vector3(0, S.lift, 0)) < 1.4) return "Curious";
    return "Happy";
  }

  setPalette(P.palette);
  setForm(P.form);
  renderer.compute(init);
  renderer.compute(sparkInit);
  S.squashV = 0;

  let disposed = false;
  let last = performance.now();
  let clock = 0;
  let shown = "";
  function frame(now) {
    if (disposed) return;
    const dt = Math.min((now - last) / 1000, 1 / 30);
    last = now;
    clock += dt;
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    if (w < 2 || h < 2) return;
    const pr = Math.min(devicePixelRatio, 2);
    if (canvas.width !== Math.floor(w * pr) || canvas.height !== Math.floor(h * pr)) {
      renderer.setPixelRatio(pr);
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      // keep the creature framed on narrow screens
      camera.fov = camera.aspect < 1 ? 30 / camera.aspect ** 0.7 : 30;
      camera.updateProjectionMatrix();
    }
    uTime.value = clock;
    uDt.value = dt;

    /* mood, eased toward its face */
    const mood = chooseMood(dt);
    if (mood !== S.mood) {
      if (mood === "Excited" || mood === "Happy") emit(0, S.lift + 0.5, 0.4, 24);
      if (mood === "Scared") {
        chirp(1200, 0.08, 0.7);
        S.burst = 1.6;
      }
      S.mood = mood;
    }
    const M = MOODS[mood];
    const ease = 1 - Math.exp(-dt * 7);
    for (const k of Object.keys(M))
      if (typeof M[k] === "number" && k !== "mouth") S.face[k] = mix1(S.face[k], M[k], ease);
    S.face.mouth = M.mouth;
    const blush = Math.max(S.face.blush, P.cheeks ? 0.55 : 0, Math.min(1, S.pet * 0.6));

    /* blinking */
    S.blinkT -= dt;
    if (S.blinkT < 0) {
      S.blink = 0;
      S.blinkT = 2 + Math.random() * 4;
    }
    S.blink = Math.min(1, S.blink + dt * 9);
    const blinkShape = S.blink < 0.5 ? 1 - S.blink * 2 : (S.blink - 0.5) * 2;

    /* looking: at the pointer, or about the room when it is alone */
    if (pointer)
      S.lookTo.set(
        THREE.MathUtils.clamp(pointer.x * 0.9, -1, 1),
        THREE.MathUtils.clamp((pointer.y - S.lift - 0.1) * 0.9, -1, 1),
      );
    else S.lookTo.set(Math.sin(clock * 0.37) * 0.6, Math.sin(clock * 0.23) * 0.3);
    S.lookTo.y -= S.face.down;
    S.look.lerp(S.lookTo, 1 - Math.exp(-dt * 10));
    S.lean.lerp(new THREE.Vector2(S.look.x * 0.08, -S.face.down * 0.05), 1 - Math.exp(-dt * 3));

    /* body springs: squash, hop, jiggle */
    const soft = uSoft.value;
    const k = 120 * (1.2 - soft);
    S.squashV += (-(S.squash - 1) * k - S.squashV * (6 - soft * 3)) * dt;
    S.squash += S.squashV * dt;
    if (S.hopPending !== undefined && S.hopPending > 0) {
      S.hopPending -= dt;
      if (S.hopPending <= 0) {
        S.liftV = 3.4 * (S.hopPower || 1);
        S.squashV += 5;
      }
    }
    // a happy creature bounces a little on its own
    if (!reduced && S.face.bounce > 0.3 && S.lift <= 0 && Math.random() < dt * S.face.bounce * 0.9)
      hop(0.45 + S.face.bounce * 0.3);
    // left to itself and content, it gives a small hop now and then (without counting as company)
    if (
      !reduced &&
      !pointer &&
      mood === "Happy" &&
      S.lift <= 0 &&
      !(S.hopPending > 0) &&
      Math.random() < dt * 0.09
    ) {
      S.squashV -= 1.8;
      S.hopPending = 0.12;
      S.hopPower = 0.55;
    }
    if (S.lift > 0 || S.liftV > 0) {
      S.liftV -= 9.8 * dt;
      S.lift += S.liftV * dt;
      if (S.lift <= 0) {
        S.lift = 0;
        // landing: squash and wobble
        S.squashV -= Math.abs(S.liftV) * 1.4;
        S.jig = Math.min(1, S.jig + Math.abs(S.liftV) * 0.25);
        S.burst = Math.max(S.burst, Math.abs(S.liftV) * 0.22);
        S.liftV = 0;
        emit(0, 0.02 + FLOOR, 0.3, 10);
      }
    }
    S.jig *= Math.exp(-dt * 2.2);
    S.squash = THREE.MathUtils.clamp(S.squash, 0.55, 1.6);

    /* held: stretched toward the hand, then sprung back */
    if (S.grab && pointer && pressed) {
      const target = new THREE.Vector3(pointer.x - pressed.at.x, pointer.y - pressed.at.y, 0);
      if (target.length() > 0.55) target.setLength(0.55);
      S.grabDelta.lerp(target, 1 - Math.exp(-dt * 14));
      if (pressed.moved > 0.08) S.poke *= 0.9;
    } else {
      const kk = 90;
      S.grabV.addScaledVector(S.grabDelta, -kk * dt).multiplyScalar(Math.exp(-dt * 5));
      S.grabDelta.addScaledVector(S.grabV, dt);
    }
    S.poke *= Math.exp(-dt * 4);

    /* to the GPU */
    uSquash.value = reduced ? 1 : S.squash;
    uLift.value = S.lift;
    uJig.value = reduced ? 0 : S.jig;
    uLean.value.copy(S.lean);
    uBreath.value = 0.018 + S.face.breath * 0.006;
    uBreathRate.value = 1.6 * S.face.breath + 0.6;
    uEars.value = S.face.ears;
    uTremble.value = S.face.tremble;
    if (S.grab) uGrab.value.set(S.grab.local.x, S.grab.local.y, 0, 1);
    else uGrab.value.w = 1;
    if (!S.grab) uGrab.value.w = S.grabDelta.length() > 0.002 ? 1 : 0;
    uGrabDelta.value.copy(S.grabDelta);
    uPoke.value.set(S.pokeAt.x, S.pokeAt.y, 0, S.poke);
    uBurst.value = reduced ? 0 : S.burst;
    S.burst = 0;
    renderer.compute(update);
    renderer.compute(sparks);
    // sparkles while it is petted
    if (S.pet > 0.6 && Math.random() < dt * 6)
      emit((Math.random() - 0.5) * 0.9, S.lift + 0.2 + Math.random() * 0.4, 0.5, 3);

    /* the face follows the body: same squash, lean, hop and stretch as the grains around it */
    const sy = uSquash.value;
    const sxz = 1 / Math.sqrt(sy);
    const fy = S.faceY ?? 0;
    const hgt = fy - FLOOR;
    const gw = S.grab ? Math.exp(-(S.grab.local.x ** 2 + (S.grab.local.y - fy) ** 2) * 5) : 0.6;
    face.position.set(
      S.lean.x * hgt + S.grabDelta.x * gw,
      FLOOR + hgt * sy + S.lift + S.grabDelta.y * gw,
      S.faceZ * sxz + 0.02,
    );
    face.scale.set(sxz, sy, 1);
    face.rotation.set(-S.face.down * 0.25, S.look.x * 0.12, 0);
    uHead.value.set(face.position.x, face.position.y + 0.35, face.position.z);
    F.open.value = S.face.open;
    F.tilt.value = S.face.tilt;
    F.bottom.value = S.face.bottom;
    F.arc.value = S.face.arc;
    F.arcDir.value = M.arcDir;
    F.pupil.value = S.face.pupil;
    F.mouth.value = S.face.mouth;
    F.curve.value = S.face.curve;
    F.blush.value = blush;
    F.blink.value = S.face.arc > 0.5 ? 1 : blinkShape;
    F.look.value.set(
      THREE.MathUtils.clamp(S.look.x, -1, 1),
      THREE.MathUtils.clamp(S.look.y, -1, 1),
    );
    F.size.value = eyeSize;
    uSleep.value = mix1(uSleep.value, mood === "Asleep" ? 1 : 0, 1 - Math.exp(-dt * 2));

    if (audio.on) {
      const purr =
        Math.min(1, S.pet) * 0.35 +
        (mood === "Asleep" ? 0.08 * (0.5 + 0.5 * Math.sin(clock * 1.2)) : 0);
      audio.purrGain.gain.setTargetAtTime(purr, audio.ctx.currentTime, 0.15);
    }

    const text = `${N.toLocaleString("en-GB")} glowing grains\nfeeling ${mood.toLowerCase()}`;
    if (text !== shown) {
      shown = text;
      options.onReadout(text);
    }
    pipeline.render();
  }
  renderer.setAnimationLoop(frame);

  return {
    controls: [
      { type: "select", key: "form", label: "Form", options: Object.keys(FORMS), value: P.form },
      {
        type: "select",
        key: "palette",
        label: "Colour",
        options: Object.keys(PALETTES),
        value: P.palette,
      },
      { type: "select", key: "mood", label: "Mood", options: MOOD_NAMES, value: P.mood },
      { type: "select", key: "eyes", label: "Eyes", options: EYES, value: P.eyes },
      {
        type: "range",
        key: "eyeSize",
        label: "Eye size",
        min: 0.6,
        max: 1.6,
        step: 0.01,
        value: 1.12,
      },
      { type: "range", key: "glow", label: "Glow", min: 0, max: 2, step: 0.01, value: 0.8 },
      { type: "range", key: "fuzz", label: "Fuzz", min: 0, max: 1.5, step: 0.01, value: 0.35 },
      { type: "range", key: "soft", label: "Squish", min: 0, max: 1, step: 0.01, value: 0.5 },
      { type: "toggle", key: "cheeks", label: "Rosy cheeks", value: false },
      { type: "toggle", key: "fireflies", label: "Fireflies", value: true },
      { type: "toggle", key: "reflection", label: "Floor reflection", value: true },
      { type: "range", key: "grain", label: "Film grain", min: 0, max: 2, step: 0.01, value: 1 },
      { type: "action", key: "hop", label: "Hop" },
      { type: "action", key: "poof", label: "Poof" },
      { type: "action", key: "hello", label: "Say hello" },
    ],
    set(key, value) {
      if (key === "form") setForm(value);
      else if (key === "palette") setPalette(value);
      else if (key === "mood") {
        P.mood = value;
        fixedMood = value === "Follow me" ? null : value;
        S.idle = 0;
      } else if (key === "eyes") {
        P.eyes = value;
        applyEyes();
      } else if (key === "eyeSize") eyeSize = value;
      else if (key === "glow") uBloom.value = value;
      else if (key === "fuzz") uFuzz.value = value;
      else if (key === "soft") uSoft.value = value;
      else if (key === "cheeks") P.cheeks = value;
      else if (key === "fireflies") uMotes.value = value ? 1 : 0;
      else if (key === "reflection") uReflect.value = value ? 1 : 0;
      else if (key === "grain") uGrain.value = value;
      else if (key === "hop") hop(1);
      else if (key === "poof") {
        S.burst = 5.5;
        S.squashV -= 1;
        S.idle = 0;
        chirp(340, 0.16, 2.2);
      } else if (key === "hello") {
        S.excited = 1;
        S.idle = 0;
        if (S.mood === "Asleep") wake();
        hop(1.1);
        emit(0, 0.6, 0.4, 40);
        chirp(700, 0.1, 1.5);
        setTimeout(() => chirp(980, 0.12, 1.3), 140);
      }
    },
    setSound,
    dispose() {
      disposed = true;
      renderer.setAnimationLoop(null);
      canvas.removeEventListener("pointerdown", onDown);
      canvas.removeEventListener("pointermove", onMove);
      canvas.removeEventListener("pointerup", onUp);
      canvas.removeEventListener("pointercancel", onUp);
      canvas.removeEventListener("pointerleave", onLeave);
      canvas.removeEventListener("keydown", onKey);
      if (audio.ctx) audio.ctx.close();
      renderer.dispose();
    },
  };
}
