// Resham: a length of silk, solved thread by thread on the GPU.
// The cloth is a 160 × 160 grid of points (25,600). Each point is held to its neighbours by
// stretch, shear and bend constraints, solved by position-based dynamics (Müller and others 2007)
// in Jacobi form with constraint averaging (Macklin and others 2014), in small substeps each frame.
// Wind pushes on the cloth through its own normals, so it billows; the pointer grabs and pulls it,
// or cuts it. Shading is silk's: a sheen at grazing angles, shot colour that turns from one thread
// to the other with the angle you see it at, and printed or woven Indian patterns. WebGPU only.

import {
  abs,
  atan,
  clamp,
  cos,
  cross,
  Discard,
  dot,
  Fn,
  faceDirection,
  float,
  floor,
  fog,
  fract,
  If,
  instancedArray,
  instanceIndex,
  int,
  length,
  max,
  min,
  mix,
  normalize,
  positionViewDirection,
  pow,
  rangeFogFactor,
  screenUV,
  sin,
  smoothstep,
  step,
  transformNormalToView,
  uniform,
  uv,
  varying,
  vec2,
  vec3,
  vec4,
  vertexIndex,
} from "three/tsl";
import * as THREE from "three/webgpu";

const W = 160;
const H = 160;
const N = W * H;
const SIZE = 2.4;
const L = SIZE / (W - 1);
const SUB = 16;

const FABRICS = {
  Silk: {
    bend: 0.08,
    lift: 1.0,
    weight: 1.0,
    rough: 0.46,
    sheen: 0.7,
    sheenRough: 0.28,
    opacity: 1,
    drag: 0.35,
  },
  Chiffon: {
    bend: 0.01,
    lift: 2.3,
    weight: 0.5,
    rough: 0.5,
    sheen: 0.8,
    sheenRough: 0.35,
    opacity: 0.62,
    drag: 0.9,
  },
  Cotton: {
    bend: 0.3,
    lift: 0.75,
    weight: 1.25,
    rough: 0.88,
    sheen: 0.25,
    sheenRough: 0.6,
    opacity: 1,
    drag: 0.3,
  },
  Velvet: {
    bend: 0.45,
    lift: 0.55,
    weight: 1.6,
    rough: 0.92,
    sheen: 1.0,
    sheenRough: 0.45,
    opacity: 1,
    drag: 0.25,
  },
};
// warp and weft: shot silk is woven from two colours, so it turns from one to the other with the angle
const COLOURS = {
  "Rani pink": [
    [0.72, 0.02, 0.22],
    [0.95, 0.3, 0.04],
  ],
  Peacock: [
    [0.0, 0.3, 0.42],
    [0.12, 0.5, 0.06],
  ],
  Saffron: [
    [0.95, 0.36, 0.02],
    [0.8, 0.08, 0.04],
  ],
  Indigo: [
    [0.05, 0.07, 0.38],
    [0.32, 0.04, 0.38],
  ],
  Emerald: [
    [0.02, 0.33, 0.13],
    [0.0, 0.22, 0.34],
  ],
};
const PATTERNS = ["Plain", "Bandhani", "Leheriya", "Ikat", "Banarasi"];
const HANGS = ["By two corners", "As a curtain", "As a flag", "Over a sphere"];

export async function createResham(canvas, options) {
  if (!("gpu" in navigator)) throw new Error("webgpu-unavailable");
  const renderer = new THREE.WebGPURenderer({ canvas, antialias: true });
  await renderer.init();
  if (!renderer.backend.isWebGPUBackend) {
    renderer.dispose();
    throw new Error("webgpu-unavailable");
  }
  const reduced = options.reducedMotion;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.25;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const P = {
    hang: HANGS[0],
    fabric: "Silk",
    pattern: "Banarasi",
    colour: "Rani pink",
    hand: "Pull",
    turn: !reduced,
    tear: false,
  };

  /* ---------- the cloth's state, on the GPU ---------- */
  const pos = instancedArray(N, "vec4"); // xyz, w: 1 free, 0 pinned
  const tmp = instancedArray(N, "vec4");
  const prev = instancedArray(N, "vec4");
  const nrm = instancedArray(N, "vec4");
  const linkA = instancedArray(N, "vec4"); // threads owned by this point: right, down, down-right, down-left (1 whole, 0 cut)
  const linkB = instancedArray(N, "vec4"); // bend threads: two right, two down
  const grab = instancedArray(N, "vec4"); // where a held point was taken from, and how firmly it is held
  const quad = instancedArray(N, "float"); // 1 where the square to this point's lower right is whole
  // long-range tethers (Kim, Chentanez and Müller 2012): each point's nearest pin, and how much cloth lies between
  const tetherData = new Float32Array(N * 2);
  const tether = instancedArray(tetherData, "vec2");
  // how many threads away each point is from a pin, along whole threads; a piece cut free drifts away to infinity
  const hopData = new Float32Array(N);
  const hopA = instancedArray(new Float32Array(N), "float");
  const hopB = instancedArray(new Float32Array(N), "float");

  const uDt = uniform(1 / 600);
  const uTime = uniform(0);
  const uGrav = uniform(9.8);
  const uWind = uniform(new THREE.Vector4(0.35, 0.05, 0.94, 0.35)); // direction, strength
  const uLift = uniform(1);
  const uSkin = uniform(0.06);
  const uFlutter = uniform(0);
  const uFly = uniform(1); // how much of its weight the cloth feels: a flag in wind is borne up by it
  const uDrag = uniform(0.35);
  const uBend = uniform(0.08);
  const uSphere = uniform(new THREE.Vector4(0, 0.05, 0, 0)); // centre, radius (0: none)
  const uFloor = uniform(-1.25);
  const uScene = uniform(0);
  const uGrabDelta = uniform(new THREE.Vector3());
  const uVP = uniform(new THREE.Matrix4());
  const uAspect = uniform(1);
  const uPtr = uniform(new THREE.Vector4(0, 0, 0, 0)); // previous and current pointer, in device coordinates
  const uCut = uniform(0); // cut radius, 0: not cutting
  const uTear = uniform(0);

  const xy = () => {
    const i = int(instanceIndex);
    return [i.mod(W), i.div(W)];
  };
  const at = (x, y) =>
    clamp(y, 0, H - 1)
      .mul(W)
      .add(clamp(x, 0, W - 1));
  const inside = (x, y) =>
    x.greaterThanEqual(0).and(x.lessThan(W)).and(y.greaterThanEqual(0)).and(y.lessThan(H));
  const hash = (p) => fract(sin(dot(p, vec2(127.1, 311.7))).mul(43758.5453));

  /* ---------- lay the cloth out for each way of hanging it ---------- */
  const init = Fn(() => {
    const [x, y] = xy();
    const u = float(x).div(W - 1);
    const v = float(y).div(H - 1);
    const jitter = hash(vec2(float(x), float(y)))
      .sub(0.5)
      .mul(0.004);
    const p = vec3(u.mul(SIZE).sub(SIZE / 2), float(1.45).sub(v.mul(SIZE)), jitter).toVar();
    const w = float(1).toVar();
    // by two corners
    If(uScene.equal(0), () => {
      If(y.equal(0).and(x.equal(0).or(x.equal(W - 1))), () => w.assign(0));
    });
    // a curtain: rings along the top, pulled a little together so it falls in pleats
    If(uScene.equal(1), () => {
      p.x.assign(p.x.mul(0.82));
      If(
        y.equal(0).and(
          x
            .mod(10)
            .equal(0)
            .or(x.equal(W - 1)),
        ),
        () => w.assign(0),
      );
    });
    // a flag: held along one edge, spread out to the side
    If(uScene.equal(2), () => {
      p.assign(vec3(u.mul(SIZE).sub(1.3), float(1.4).sub(v.mul(SIZE)), jitter));
      If(x.equal(0), () => w.assign(0));
    });
    // over a sphere: flat, high above it, let fall
    If(uScene.equal(3), () => {
      p.assign(vec3(u.mul(SIZE).sub(SIZE / 2), float(1.4).add(jitter), v.mul(SIZE).sub(SIZE / 2)));
    });
    pos.element(instanceIndex).assign(vec4(p, w));
    prev.element(instanceIndex).assign(vec4(p, w));
    tmp.element(instanceIndex).assign(vec4(p, w));
    linkA.element(instanceIndex).assign(vec4(1));
    linkB.element(instanceIndex).assign(vec4(1));
    nrm.element(instanceIndex).assign(vec4(0, 0, 1, 0));
  })().compute(N);
  // in a second pass, as a pass may use at most eight buffers
  const init2 = Fn(() => {
    grab.element(instanceIndex).assign(vec4(0));
    quad.element(instanceIndex).assign(1);
  })().compute(N);

  /* ---------- move: gravity, and wind pressing on each bit of cloth through its normal ---------- */
  const predict = Fn(() => {
    const i = instanceIndex;
    const p = pos.element(i);
    const q = prev.element(i);
    If(p.w.greaterThan(0), () => {
      const v = p.xyz.sub(q.xyz).div(uDt.mul(1.0)).toVar();
      // gusts move across the cloth, so it ripples instead of swelling all at once
      const t = uTime;
      const gust = sin(t.mul(0.9).add(p.x.mul(1.1)).add(p.y.mul(0.7)))
        .mul(0.5)
        .add(0.5)
        .mul(
          sin(t.mul(1.7).sub(p.y.mul(2.1)).add(p.z))
            .mul(0.35)
            .add(0.65),
        );
      const wind = uWind.xyz.mul(uWind.w.mul(7).mul(gust.mul(0.8).add(0.35)));
      const n = nrm.element(i).xyz;
      const rel = wind.sub(v);
      // pressure through the normal billows it; drag along the surface streams it out, as a flag is held out
      // a flag flies on ripples that run down its length
      const flutter = n.mul(sin(t.mul(7).sub(p.x.mul(5)).add(p.y.mul(1.3))).mul(uFlutter));
      const force = n
        .mul(dot(n, rel))
        .mul(uLift.mul(2.2))
        .add(rel.mul(uSkin))
        .add(flutter)
        .sub(vec3(0, uGrav.mul(uFly), 0));
      v.addAssign(force.mul(uDt));
      v.mulAssign(float(1).sub(uDrag.mul(uDt)));
      prev.element(i).assign(p);
      pos.element(i).assign(vec4(p.xyz.add(v.mul(uDt)), p.w));
    }).Else(() => {
      prev.element(i).assign(p);
    });
  })().compute(N);

  /* ---------- hold the threads to their length: twelve neighbours, each pulled to rest ---------- */
  const SQ2 = Math.SQRT2;
  const LINKS = [
    [1, 0, 1, 0, [0, 0], "A", "x"],
    [-1, 0, 1, 0, [-1, 0], "A", "x"],
    [0, 1, 1, 0, [0, 0], "A", "y"],
    [0, -1, 1, 0, [0, -1], "A", "y"],
    [1, 1, SQ2, 1, [0, 0], "A", "z"],
    [-1, -1, SQ2, 1, [-1, -1], "A", "z"],
    [-1, 1, SQ2, 1, [0, 0], "A", "w"],
    [1, -1, SQ2, 1, [1, -1], "A", "w"],
    [2, 0, 2, 2, [0, 0], "B", "x"],
    [-2, 0, 2, 2, [-2, 0], "B", "x"],
    [0, 2, 2, 2, [0, 0], "B", "y"],
    [0, -2, 2, 2, [0, -2], "B", "y"],
  ];
  const solve = (src, dst) =>
    Fn(() => {
      const [x, y] = xy();
      const i = instanceIndex;
      const pi = src.element(i);
      const corr = vec3(0).toVar();
      const cnt = float(0).toVar();
      for (const [dx, dy, rest, kind, own, buf, c] of LINKS) {
        const jx = x.add(dx);
        const jy = y.add(dy);
        If(inside(jx, jy), () => {
          const owner = at(x.add(own[0]), y.add(own[1]));
          const whole = (buf === "A" ? linkA : linkB).element(owner)[c];
          If(whole.greaterThan(0.5), () => {
            const pj = src.element(at(jx, jy));
            const d = pi.xyz.sub(pj.xyz);
            const len = max(length(d), 1e-6);
            const k = kind === 0 ? float(1) : kind === 1 ? float(0.5) : uBend;
            const wsum = pi.w.add(pj.w);
            If(wsum.greaterThan(0), () => {
              const share = pi.w.div(wsum);
              corr.addAssign(
                d
                  .div(len)
                  .mul(len.sub(rest * L))
                  .mul(share)
                  .mul(k)
                  .negate(),
              );
              cnt.addAssign(k);
            });
          });
        });
      }
      // corrections averaged by stiffness, so soft bend threads do not dilute the stiff ones
      const np = pi.xyz.add(corr.mul(float(1.5).div(max(cnt, 1)))).toVar();
      If(pi.w.equal(0), () => np.assign(pi.xyz));
      // a held point follows the hand
      const g = grab.element(i);
      If(g.w.greaterThan(0), () => np.assign(mix(np, g.xyz.add(uGrabDelta), g.w)));
      dst.element(i).assign(vec4(np, pi.w));
    })().compute(N);
  const solveA = solve(pos, tmp);
  const solveB = solve(tmp, pos);

  /* ---------- the sphere and the floor push back; friction keeps cloth from sliding off ---------- */
  const collide = Fn(() => {
    const i = instanceIndex;
    const p = pos.element(i);
    const q = prev.element(i);
    const np = p.xyz.toVar();
    // no point may hang farther from its pin than the cloth between them allows
    const te = tether.element(i);
    // a point whose route to the pin along whole threads is far longer than the cloth allows has been cut free
    If(te.y.greaterThan(0).and(hopA.element(i).lessThan(te.y.div(L).mul(1.5).add(24))), () => {
      const a = pos.element(int(te.x));
      If(a.w.equal(0), () => {
        const d = np.sub(a.xyz);
        const len = length(d);
        const lim = te.y.mul(1.02);
        If(len.greaterThan(lim), () => np.assign(a.xyz.add(d.div(len).mul(lim))));
      });
    });
    If(uSphere.w.greaterThan(0), () => {
      const d = np.sub(uSphere.xyz);
      const len = length(d);
      const r = uSphere.w.add(0.012);
      If(len.lessThan(r), () => {
        const out = uSphere.xyz.add(d.div(max(len, 1e-6)).mul(r));
        // friction: keep most of the step the cloth would have taken along the surface
        np.assign(mix(out, q.xyz.add(out.sub(q.xyz).mul(0.4)), 0.5));
      });
    });
    If(np.y.lessThan(uFloor.add(0.006)), () => {
      np.y.assign(uFloor.add(0.006));
      np.xz.assign(mix(np.xz, q.xz, 0.7));
    });
    If(p.w.greaterThan(0), () => pos.element(i).assign(vec4(np, p.w)));
  })().compute(N);

  /* ---------- once a frame: normals, cuts and tears, and which squares are still whole ---------- */
  const normals = Fn(() => {
    const [x, y] = xy();
    const dxv = pos.element(at(x.add(1), y)).xyz.sub(pos.element(at(x.sub(1), y)).xyz);
    const dyv = pos.element(at(x, y.add(1))).xyz.sub(pos.element(at(x, y.sub(1))).xyz);
    const n = normalize(cross(dyv, dxv));
    nrm.element(instanceIndex).assign(vec4(n, 0));
  })().compute(N);

  const toScreen = (p) => {
    const c = uVP.mul(vec4(p, 1));
    return c.xy.div(c.w).mul(vec2(uAspect, 1));
  };
  const segDist = (p, a, b) => {
    const ab = b.sub(a);
    const t = clamp(dot(p.sub(a), ab).div(max(dot(ab, ab), 1e-8)), 0, 1);
    return length(p.sub(a.add(ab.mul(t))));
  };
  const cut = Fn(() => {
    const [x, y] = xy();
    const i = instanceIndex;
    const pi = pos.element(i).xyz;
    const a = uPtr.xy.mul(vec2(uAspect, 1));
    const b = uPtr.zw.mul(vec2(uAspect, 1));
    const la = linkA.element(i).toVar();
    // the blade cuts every thread whose middle it passes over; a hard pull snaps threads too
    const test = (dx, dy, rest, comp) => {
      const jx = x.add(dx);
      const jy = y.add(dy);
      If(inside(jx, jy), () => {
        const pj = pos.element(at(jx, jy)).xyz;
        const mid = pi.add(pj).mul(0.5);
        If(uCut.greaterThan(0).and(segDist(toScreen(mid), a, b).lessThan(uCut)), () =>
          la[comp].assign(0),
        );
        If(uTear.greaterThan(0).and(length(pi.sub(pj)).greaterThan(rest * L * 1.9)), () =>
          la[comp].assign(0),
        );
      });
    };
    test(1, 0, 1, "x");
    test(0, 1, 1, "y");
    linkA.element(i).assign(la);
  })().compute(N);

  const squares = Fn(() => {
    const [x, y] = xy();
    const i = instanceIndex;
    // a square is whole while all four of its sides are
    const q = (a, b) => {
      const ok = a
        .greaterThanEqual(0)
        .and(a.lessThan(W - 1))
        .and(b.greaterThanEqual(0))
        .and(b.lessThan(H - 1));
      const s = linkA
        .element(at(a, b))
        .x.mul(linkA.element(at(a, b)).y)
        .mul(linkA.element(at(a, b.add(1))).x)
        .mul(linkA.element(at(a.add(1), b)).y);
      return ok.select(s, float(0));
    };
    const here = q(x, y);
    const left = q(x.sub(1), y);
    const la = linkA.element(i);
    // the diagonals of a broken square go with it, and so do bend threads across a cut
    const z = la.z.mul(here);
    const w = la.w.mul(left);
    linkA.element(i).assign(vec4(la.x, la.y, z, w));
    const lb = linkB.element(i);
    const r2 = lb.x.mul(la.x).mul(linkA.element(at(x.add(1), y)).x);
    const d2 = lb.y.mul(la.y).mul(linkA.element(at(x, y.add(1))).y);
    linkB.element(i).assign(vec4(r2, d2, 1, 1));
    quad.element(i).assign(here);
  })().compute(N);

  const hops = (src, dst) =>
    Fn(() => {
      const [x, y] = xy();
      const i = instanceIndex;
      const best = float(1e5).toVar();
      const near = (dx, dy, owner, comp) => {
        If(inside(x.add(dx), y.add(dy)).and(linkA.element(owner)[comp].greaterThan(0.5)), () => {
          best.assign(min(best, src.element(at(x.add(dx), y.add(dy)))));
        });
      };
      near(1, 0, at(x, y), "x");
      near(-1, 0, at(x.sub(1), y), "x");
      near(0, 1, at(x, y), "y");
      near(0, -1, at(x, y.sub(1)), "y");
      const pinned = pos.element(i).w.equal(0);
      dst.element(i).assign(pinned.select(float(0), min(best.add(1), float(1e5))));
    })().compute(N);
  const hopsAB = hops(hopA, hopB);
  const hopsBA = hops(hopB, hopA);

  /* ---------- taking hold: points near the pointer on screen are held, the nearest most firmly ---------- */
  const uGrabR = uniform(0.11);
  const take = Fn(() => {
    const i = instanceIndex;
    const p = pos.element(i);
    const s = toScreen(p.xyz);
    const d = length(s.sub(uPtr.zw.mul(vec2(uAspect, 1))));
    const k = smoothstep(uGrabR, uGrabR.mul(0.25), d);
    grab.element(i).assign(vec4(p.xyz, k));
  })().compute(N);
  const letGo = Fn(() => {
    const g = grab.element(instanceIndex);
    const p = pos.element(instanceIndex);
    // a pinned point that was moved stays where it was put
    If(g.w.greaterThan(0.5).and(p.w.equal(0)), () => prev.element(instanceIndex).assign(p));
    grab.element(instanceIndex).assign(vec4(0));
  })().compute(N);
  const unpin = Fn(() => {
    const p = pos.element(instanceIndex);
    pos.element(instanceIndex).assign(vec4(p.xyz, 1));
  })().compute(N);

  /* ---------- the cloth as a surface ---------- */
  const uWarp = uniform(new THREE.Color(...COLOURS["Rani pink"][0]));
  const uWeft = uniform(new THREE.Color(...COLOURS["Rani pink"][1]));
  const uShot = uniform(1);
  const uPattern = uniform(4);
  const uRough = uniform(0.34);

  const geometry = new THREE.PlaneGeometry(1, 1, W - 1, H - 1);
  const material = new THREE.MeshPhysicalNodeMaterial({ side: THREE.DoubleSide });
  material.positionNode = pos.element(vertexIndex).xyz;
  const nLocal = varying(nrm.element(vertexIndex).xyz, "vClothNormal");
  const nView = transformNormalToView(normalize(nLocal)).mul(faceDirection);
  material.normalNode = nView;

  const gold = vec3(1.0, 0.68, 0.26);
  const cream = vec3(0.92, 0.86, 0.74);
  const t = uv();
  // a torn square is simply gone: it is drawn fully transparent and the alpha test drops it
  const qx = clamp(floor(t.x.mul(W - 1)), 0, W - 2);
  const qy = clamp(
    floor(
      float(1)
        .sub(t.y)
        .mul(H - 1),
    ),
    0,
    H - 2,
  );
  const alive = quad.element(int(qy).mul(W).add(int(qx)));
  // shot silk: the warp is seen face on, the weft at a grazing angle
  const facing = abs(dot(normalize(nView), positionViewDirection));
  const base = mix(uWeft, uWarp, mix(float(1), pow(facing, 0.8), uShot));
  // Bandhani: tied dots in rings, the colour reserved where the thread was bound
  const bandhani = (() => {
    const g = t.mul(42);
    const row = floor(g.y);
    const cell = fract(vec2(g.x.add(row.mod(2).mul(0.5)), g.y)).sub(0.5);
    const dot1 = smoothstep(0.22, 0.13, length(cell));
    const m = t.mul(7);
    const md = abs(fract(m.x).sub(0.5)).add(abs(fract(m.y).sub(0.5)));
    const ring = clamp(
      smoothstep(0.07, 0.02, abs(md.sub(0.33))).add(smoothstep(0.1, 0.05, md)),
      0,
      1,
    );
    return mix(base, cream, dot1.mul(ring));
  })();
  // Leheriya: waves dyed on the diagonal, in three colours
  const leheriya = (() => {
    const s = fract(
      t.x
        .add(t.y)
        .mul(16)
        .add(sin(t.y.mul(28)).mul(0.08)),
    );
    const a = smoothstep(0.3, 0.34, s).mul(smoothstep(0.66, 0.62, s));
    const b = smoothstep(0.7, 0.74, s).mul(smoothstep(0.96, 0.92, s));
    return mix(mix(base, cream, a.mul(0.85)), uWeft.mul(0.55), b);
  })();
  // Ikat: bands whose edges blur, because the thread was dyed before it was woven
  const ikat = (() => {
    const yy = t.y.mul(9).add(abs(fract(t.x.mul(4)).sub(0.5)).mul(1.4));
    const feather = hash(vec2(floor(t.x.mul(260)), floor(t.y.mul(9)))).mul(0.16);
    const s = fract(yy);
    const band = smoothstep(0.3, 0.34, s.add(feather)).mul(smoothstep(0.72, 0.68, s.sub(feather)));
    const line = smoothstep(0.035, 0.0, abs(s.sub(0.5)));
    return mix(mix(base, cream, band), vec3(0.03, 0.02, 0.02), line.mul(band));
  })();
  // Banarasi: a gold border and small flowers (butis) woven in zari
  const zariMask = (() => {
    const e = min(min(t.x, float(1).sub(t.x)), min(t.y, float(1).sub(t.y)));
    const border = smoothstep(0.075, 0.07, e).mul(step(0.012, e));
    const stripes = smoothstep(0.4, 0.5, abs(sin(e.mul(380))));
    const edgeLine = smoothstep(0.004, 0.0, abs(e.sub(0.09)));
    const g = t.mul(10);
    const row = floor(g.y);
    const cell = fract(vec2(g.x.add(row.mod(2).mul(0.5)), g.y)).sub(0.5);
    const r = length(cell);
    const ang = atan(cell.y, cell.x);
    const petal = float(0.15).add(cos(ang.mul(6)).mul(0.05));
    const flower = smoothstep(petal, petal.sub(0.02), r).mul(step(0.1, e));
    const heart = smoothstep(0.045, 0.03, r);
    return clamp(border.mul(stripes.mul(0.6).add(0.4)).add(edgeLine).add(flower.sub(heart)), 0, 1);
  })();
  const pick = (k, a, b) => uPattern.equal(k).select(a, b);
  const zari = pick(4, zariMask, float(0));
  const dyed = pick(1, bandhani, pick(2, leheriya, pick(3, ikat, base)));
  // a fine weave, so light catches the threads
  const weave = float(1).add(
    sin(t.x.mul(W * 6))
      .mul(sin(t.y.mul(H * 6)))
      .mul(0.04),
  );
  material.colorNode = mix(dyed.mul(weave), gold, zari);
  material.metalnessNode = zari.mul(0.9);
  material.roughnessNode = mix(uRough, float(0.3), zari);
  const uOpacity = uniform(1);
  material.opacityNode = alive.mul(uOpacity);
  material.alphaTest = 0.02;
  material.specularIntensity = 0.55;
  material.sheen = 0.7;
  material.sheenRoughness = 0.28;
  material.sheenColor = new THREE.Color(1, 1, 1);
  const cloth = new THREE.Mesh(geometry, material);
  cloth.frustumCulled = false;
  cloth.castShadow = true;
  cloth.receiveShadow = true;

  /* ---------- the room: a dark studio, a warm key light, a floor, and a sphere when there is one ---------- */
  const scene = new THREE.Scene();
  scene.backgroundNode = mix(
    vec3(0.012, 0.01, 0.012),
    vec3(0.05, 0.038, 0.034),
    smoothstep(0.0, 1.0, screenUV.y.oneMinus()),
  );
  // the floor fades into the dark, so the room has no edge
  scene.fogNode = fog(vec3(0.03, 0.024, 0.022), rangeFogFactor(7, 16));
  scene.add(cloth);
  const floorMat = new THREE.MeshStandardNodeMaterial({ color: 0x2a211d, roughness: 0.95 });
  const floorMesh = new THREE.Mesh(new THREE.CircleGeometry(40, 96), floorMat);
  floorMesh.rotation.x = -Math.PI / 2;
  floorMesh.position.y = -1.25;
  floorMesh.receiveShadow = true;
  scene.add(floorMesh);
  const ball = new THREE.Mesh(
    new THREE.SphereGeometry(0.62, 64, 32),
    new THREE.MeshStandardNodeMaterial({ color: 0x2a2320, roughness: 0.5, metalness: 0.1 }),
  );
  ball.castShadow = true;
  ball.receiveShadow = true;
  ball.position.set(0, 0.05, 0);
  ball.visible = false;
  scene.add(ball);
  // a flag needs its pole
  const pole = new THREE.Mesh(
    new THREE.CylinderGeometry(0.025, 0.025, 2.9, 16),
    new THREE.MeshStandardNodeMaterial({ color: 0x8a7a68, roughness: 0.35, metalness: 0.6 }),
  );
  pole.position.set(-1.32, 0.2, 0);
  pole.castShadow = true;
  pole.visible = false;
  scene.add(pole);

  const key = new THREE.SpotLight(0xffe6cc, 170, 20, 0.55, 0.7, 1.6);
  key.position.set(-3.2, 4.6, 3.4);
  key.target.position.set(0, 0, 0);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  key.shadow.bias = -0.0004;
  key.shadow.normalBias = 0.02;
  scene.add(key, key.target);
  const rim = new THREE.DirectionalLight(0xc8d4ff, 1.2);
  rim.position.set(3, 2.5, -4);
  scene.add(rim);
  const fill = new THREE.HemisphereLight(0xfff1e6, 0x120c0a, 0.35);
  scene.add(fill);

  const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 60);
  const target = new THREE.Vector3(0, 0.15, 0);
  let yaw = 0.18;
  let pitch = 0.1;
  let dist = 7.4;
  let distTo = 7.4;

  /* ---------- pointer: pull or cut with the left button; turn with the right, or Shift; scroll to come closer ---------- */
  let drag = null;
  let pointer = null;
  let lastNdc = null;
  let grabAnchor = null;
  let handSpeed = 0;
  const ndcOf = (e) => {
    const r = canvas.getBoundingClientRect();
    return new THREE.Vector2(
      ((e.clientX - r.left) / r.width) * 2 - 1,
      -((e.clientY - r.top) / r.height) * 2 + 1,
    );
  };
  const plane = new THREE.Plane();
  const raycaster = new THREE.Raycaster();
  const onPlane = (ndc) => {
    raycaster.setFromCamera(ndc, camera);
    const hit = new THREE.Vector3();
    return raycaster.ray.intersectPlane(plane, hit) ? hit : null;
  };
  function onDown(e) {
    canvas.focus();
    canvas.setPointerCapture(e.pointerId);
    const turn = e.button === 2 || e.shiftKey;
    drag = { turn, x: e.clientX, y: e.clientY };
    pointer = ndcOf(e);
    lastNdc = pointer.clone();
    if (!turn && P.hand === "Pull") {
      plane.setFromNormalAndCoplanarPoint(
        camera.getWorldDirection(new THREE.Vector3()).negate(),
        target,
      );
      grabAnchor = onPlane(pointer);
      uPtr.value.set(pointer.x, pointer.y, pointer.x, pointer.y);
      uGrabDelta.value.set(0, 0, 0);
      renderer.compute(take);
    }
  }
  function onMove(e) {
    if (!drag) return;
    const n = ndcOf(e);
    if (drag.turn) {
      yaw -= (e.clientX - drag.x) * 0.006;
      pitch = THREE.MathUtils.clamp(pitch + (e.clientY - drag.y) * 0.004, -0.15, 1.1);
      drag.x = e.clientX;
      drag.y = e.clientY;
      return;
    }
    handSpeed = Math.min(1, handSpeed + n.distanceTo(pointer) * 6);
    pointer = n;
  }
  function onUp() {
    if (drag && !drag.turn && P.hand === "Pull") renderer.compute(letGo);
    drag = null;
    grabAnchor = null;
    uCut.value = 0;
  }
  const onWheel = (e) => {
    e.preventDefault();
    distTo = THREE.MathUtils.clamp(distTo * Math.exp(e.deltaY * 0.001), 3.2, 14);
  };
  const onKey = (e) => {
    if (e.key === "ArrowLeft") yaw += 0.1;
    else if (e.key === "ArrowRight") yaw -= 0.1;
    else if (e.key === "ArrowUp") pitch = Math.min(1.1, pitch + 0.06);
    else if (e.key === "ArrowDown") pitch = Math.max(-0.15, pitch - 0.06);
    else if (e.key === "+" || e.key === "=") distTo = Math.max(3.2, distTo * 0.9);
    else if (e.key === "-") distTo = Math.min(14, distTo * 1.1);
    else return;
    e.preventDefault();
  };
  const onContext = (e) => e.preventDefault();
  canvas.addEventListener("pointerdown", onDown);
  canvas.addEventListener("pointermove", onMove);
  canvas.addEventListener("pointerup", onUp);
  canvas.addEventListener("pointercancel", onUp);
  canvas.addEventListener("wheel", onWheel, { passive: false });
  canvas.addEventListener("keydown", onKey);
  canvas.addEventListener("contextmenu", onContext);

  /* ---------- sound: the hush of cloth moving, louder in wind and when handled ---------- */
  const audio = { ctx: null, out: null, band: null, on: false };
  function setSound(on) {
    if (on && !audio.ctx) {
      const C = new AudioContext();
      const b = C.createBuffer(1, C.sampleRate * 3, C.sampleRate);
      const data = b.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
      const src = C.createBufferSource();
      src.buffer = b;
      src.loop = true;
      const band = C.createBiquadFilter();
      band.type = "bandpass";
      band.frequency.value = 2400;
      band.Q.value = 0.6;
      const out = C.createGain();
      out.gain.value = 0;
      src.connect(band).connect(out).connect(C.destination);
      src.start();
      Object.assign(audio, { ctx: C, out, band });
    }
    if (!audio.ctx) return;
    audio.on = on;
    audio.ctx.resume();
    if (!on) audio.out.gain.setTargetAtTime(0, audio.ctx.currentTime, 0.3);
  }

  /* ---------- settings ---------- */
  let windStrength = 0.35;
  let weight = 1;
  function applyFabric() {
    const f = FABRICS[P.fabric];
    uBend.value = f.bend;
    uLift.value = f.lift;
    uDrag.value = f.drag;
    uGrav.value = 9.8 * f.weight * weight;
    uRough.value = f.rough;
    material.sheen = f.sheen;
    material.sheenRoughness = f.sheenRough;
    material.transparent = f.opacity < 1;
    uOpacity.value = f.opacity;
    material.needsUpdate = true;
  }
  function applyColour() {
    const [a, b] = COLOURS[P.colour];
    uWarp.value.setRGB(...a);
    uWeft.value.setRGB(...b);
  }
  function applyWind() {
    const flag = P.hang === "As a flag";
    const d = flag ? new THREE.Vector3(1, 0.05, 0.25) : new THREE.Vector3(0.35, 0.05, 0.94);
    d.normalize();
    uWind.value.set(d.x, d.y, d.z, flag ? Math.max(windStrength, 0.25) * 1.4 : windStrength);
    uSkin.value = flag ? 3.2 : 0.06;
    uFlutter.value = flag ? 2.5 + windStrength * 6 : 0;
    uFly.value = flag ? 1 - Math.min(windStrength, 1) * 0.55 : 1;
  }
  // the pins of each way of hanging, as grid points
  function pinsOf(scene) {
    const pins = [];
    if (scene === 0) pins.push([0, 0], [W - 1, 0]);
    if (scene === 1) for (let x = 0; x < W; x++) if (x % 10 === 0 || x === W - 1) pins.push([x, 0]);
    if (scene === 2) for (let y = 0; y < H; y++) pins.push([0, y]);
    return pins;
  }
  function buildTethers(scene) {
    const pins = pinsOf(scene);
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        let best = -1;
        let bd = Infinity;
        for (const [px, py] of pins) {
          const d = Math.hypot(px - x, py - y);
          if (d < bd) {
            bd = d;
            best = py * W + px;
          }
        }
        const i = y * W + x;
        tetherData[i * 2] = best;
        tetherData[i * 2 + 1] = best < 0 || bd === 0 ? 0 : bd * L;
        // threads to the nearest pin, counted along the grid, where the cloth is whole
        let hop = pins.length ? Infinity : 1e5;
        for (const [px, py] of pins) hop = Math.min(hop, Math.abs(px - x) + Math.abs(py - y));
        hopData[i] = hop;
      }
    tether.value.needsUpdate = true;
    hopA.value.array.set(hopData);
    hopB.value.array.set(hopData);
    hopA.value.needsUpdate = true;
    hopB.value.needsUpdate = true;
  }
  function hang(name) {
    P.hang = name;
    uScene.value = HANGS.indexOf(name);
    buildTethers(uScene.value);
    const sphere = name === "Over a sphere";
    ball.visible = sphere;
    pole.visible = name === "As a flag";
    uSphere.value.set(0, 0.05, 0, sphere ? 0.62 : 0);
    applyWind();
    renderer.compute(init);
    renderer.compute(init2);
    cutAny = false;
    // settle for a moment before it is seen, so it does not start as a flat sheet
    for (let s = 0; s < (sphere ? 0 : 90); s++) substep(1 / 600);
  }

  /* ---------- one substep and one frame ---------- */
  function substep(dt) {
    uDt.value = dt;
    renderer.compute(predict);
    renderer.compute(solveA);
    renderer.compute(solveB);
    renderer.compute(collide);
  }

  let disposed = false;
  let cutAny = false;
  let shown = "";
  let last = performance.now();
  let clock = 0;
  applyFabric();
  applyColour();
  hang(P.hang);
  renderer.compute(normals);

  function frame(now) {
    if (disposed) return;
    const dt = Math.min((now - last) / 1000, 1 / 30);
    last = now;
    clock += dt;
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    if (w < 2 || h < 2) return;
    if (
      canvas.width !== Math.floor(w * Math.min(devicePixelRatio, 2)) ||
      canvas.height !== Math.floor(h * Math.min(devicePixelRatio, 2))
    ) {
      renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    }
    if (P.turn && !drag) yaw += dt * 0.05;
    dist += (distTo - dist) * (1 - Math.exp(-dt * 4));
    camera.position.set(
      target.x + Math.sin(yaw) * Math.cos(pitch) * dist,
      target.y + Math.sin(pitch) * dist,
      target.z + Math.cos(yaw) * Math.cos(pitch) * dist,
    );
    camera.lookAt(target);
    camera.updateMatrixWorld();
    uVP.value.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    uAspect.value = camera.aspect;
    uTime.value = clock;

    // the hand: a held patch follows the pointer across a plane facing the camera; a blade cuts along its path
    if (drag && !drag.turn && pointer) {
      if (P.hand === "Pull" && grabAnchor) {
        const hit = onPlane(pointer);
        if (hit) uGrabDelta.value.copy(hit.sub(grabAnchor));
      } else if (P.hand === "Cut") {
        uPtr.value.set(lastNdc.x, lastNdc.y, pointer.x, pointer.y);
        uCut.value = 0.012;
        lastNdc = pointer.clone();
      }
    }
    uTear.value = P.tear ? 1 : 0;

    // once anything is cut, keep finding which pieces still hang from a pin
    if (cutAny)
      for (let k = 0; k < 12; k++) {
        renderer.compute(hopsAB);
        renderer.compute(hopsBA);
      }
    const sub = reduced ? SUB / 2 : SUB;
    for (let s = 0; s < sub; s++) substep(dt / sub);
    renderer.compute(normals);
    if (uCut.value > 0 || P.tear) {
      renderer.compute(cut);
      renderer.compute(squares);
      cutAny = true;
      if (P.hand === "Cut") uPtr.value.set(pointer.x, pointer.y, pointer.x, pointer.y);
    }

    handSpeed *= Math.exp(-dt * 3);
    if (audio.on) {
      const level = 0.004 + windStrength * 0.02 + handSpeed * 0.05;
      audio.out.gain.setTargetAtTime(level, audio.ctx.currentTime, 0.2);
      audio.band.frequency.setTargetAtTime(1800 + handSpeed * 2400, audio.ctx.currentTime, 0.2);
    }

    const text = `${W} × ${H} points woven, ${N.toLocaleString("en-GB")}\n12 threads each, held ${sub * 2} times a frame`;
    if (text !== shown) {
      shown = text;
      options.onReadout(text);
    }
    renderer.render(scene, camera);
  }
  renderer.setAnimationLoop(frame);

  return {
    controls: [
      { type: "select", key: "hang", label: "Hang it", options: HANGS, value: P.hang },
      {
        type: "select",
        key: "fabric",
        label: "Fabric",
        options: Object.keys(FABRICS),
        value: P.fabric,
      },
      { type: "select", key: "pattern", label: "Pattern", options: PATTERNS, value: P.pattern },
      {
        type: "select",
        key: "colour",
        label: "Colour",
        options: Object.keys(COLOURS),
        value: P.colour,
      },
      { type: "toggle", key: "shot", label: "Shot silk", value: true },
      {
        type: "range",
        key: "wind",
        label: "Wind",
        min: 0,
        max: 1,
        step: 0.01,
        value: windStrength,
      },
      { type: "range", key: "weight", label: "Weight", min: 0.3, max: 2, step: 0.01, value: 1 },
      { type: "select", key: "hand", label: "Your hand", options: ["Pull", "Cut"], value: P.hand },
      { type: "toggle", key: "tear", label: "Tears when pulled hard", value: false },
      { type: "toggle", key: "turn", label: "Turn slowly", value: P.turn },
      { type: "action", key: "fall", label: "Let it fall" },
      { type: "action", key: "again", label: "Hang it again" },
    ],
    set(key, value) {
      if (key === "hang") hang(value);
      else if (key === "fabric") {
        P.fabric = value;
        applyFabric();
      } else if (key === "pattern") uPattern.value = PATTERNS.indexOf(value);
      else if (key === "colour") {
        P.colour = value;
        applyColour();
      } else if (key === "shot") uShot.value = value ? 1 : 0;
      else if (key === "wind") {
        windStrength = value;
        applyWind();
      } else if (key === "weight") {
        weight = value;
        applyFabric();
      } else if (key === "fall") renderer.compute(unpin);
      else if (key === "again") hang(P.hang);
      else if (key in P) P[key] = value;
    },
    setSound,
    dispose() {
      disposed = true;
      renderer.setAnimationLoop(null);
      canvas.removeEventListener("pointerdown", onDown);
      canvas.removeEventListener("pointermove", onMove);
      canvas.removeEventListener("pointerup", onUp);
      canvas.removeEventListener("pointercancel", onUp);
      canvas.removeEventListener("wheel", onWheel);
      canvas.removeEventListener("keydown", onKey);
      canvas.removeEventListener("contextmenu", onContext);
      if (audio.ctx) audio.ctx.close();
      geometry.dispose();
      material.dispose();
      renderer.dispose();
    },
  };
}
