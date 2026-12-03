// Films every Lab piece being used, as a seamless ten-second loop for social media:
// the pointer is drawn into the picture, the piece answers it, and the last 0.8 s dissolves
// back into the first so the clip repeats without a jump. No lettering is burnt in.
// Run with the dev server up: `node scripts/capture-loops.mjs [--only=h|v] [slug ...]`.
// Needs Chrome and ffmpeg on the PATH. Writes to LOOPS_OUT (default .cache/loops).
import { execFileSync } from "node:child_process";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { chromium } from "@playwright/test";

const BASE = process.env.BASE ?? "http://localhost:3100";
const OUT = path.resolve(process.env.LOOPS_OUT ?? ".cache/loops");
const TMP = path.resolve(".cache/loops-raw");
const WARM_MS = 7000;
const LOOP = 10;
const FADE = 0.8;
const FORMATS = {
  h: { width: 1920, height: 1080, tag: "16x9", dir: "horizontal" },
  v: { width: 1080, height: 1920, tag: "9x16", dir: "vertical" },
};

// What the hand does, as stops the pointer visits in order: [x, y, act], both from 0 to 1.
// act "c" clicks there, "d" presses and holds, "u" lets go; no act just passes through.
// A value above 1 is a position in pixels, for a control that sits at a fixed place.
const DRAG = [
  [0.35, 0.5, "d"],
  [0.65, 0.5],
  [0.6, 0.42],
  [0.4, 0.5, "u"],
];
const HANDS = {
  eremos: [
    [0.15, 0.5],
    [0.5, 0.62],
    [0.85, 0.5],
    [0.5, 0.6],
  ],
  silva: [
    [0.3, 0.4, "c"],
    [0.7, 0.55, "c"],
    [0.45, 0.72, "c"],
    [0.6, 0.3, "c"],
  ],
  formica: [
    [0.25, 0.3, "c"],
    [0.75, 0.65, "c"],
    [0.3, 0.75, "c"],
  ],
  ferrum: [
    [0.25, 0.55],
    [0.5, 0.5, "d"],
    [0.6, 0.45],
    [0.5, 0.55, "u"],
    [0.78, 0.55],
    [0.5, 0.6],
  ],
  fractura: [
    [0.5, 0.45, "c"],
    [0.7, 0.6],
    [0.5, 0.5, "c"],
    [0.4, 0.6],
  ],
  logusma: [
    [0.2, 0.5],
    [0.4, 0.45],
    [0.6, 0.55],
    [0.8, 0.5],
    [0.5, 0.6],
  ],
  prisma: [
    [0.3, 0.5, "d"],
    [0.7, 0.5],
    [0.4, 0.55],
    [0.6, 0.5, "u"],
  ],
  latrunculi: [
    [0.35, 0.5, "d"],
    [0.7, 0.5],
    [0.5, 0.5, "u"],
    [0.3, 0.4],
    [0.7, 0.4],
  ],
  punctum: [
    [0.5, 0.5],
    [0.45, 0.45],
    [0.3, 0.5, "d"],
    [0.7, 0.5, "u"],
    [0.55, 0.55],
  ],
  abyssus: [
    [0.3, 0.4],
    [0.7, 0.4],
    [0.7, 0.65],
    [0.3, 0.65],
  ],
  unda: [
    [0.3, 0.4, "c"],
    [0.7, 0.6, "c"],
    [0.25, 0.7, "d"],
    [0.5, 0.75],
    [0.75, 0.7, "u"],
  ],
  morphe: [
    [0.25, 0.35, "d"],
    [0.5, 0.3],
    [0.75, 0.4, "u"],
    [0.7, 0.65, "d"],
    [0.45, 0.7],
    [0.25, 0.6, "u"],
  ],
  physarum: [
    [0.25, 0.3, "c"],
    [0.75, 0.35, "c"],
    [0.5, 0.75, "c"],
    [0.3, 0.6, "d"],
    [0.6, 0.55, "u"],
  ],
  trias: [
    [0.3, 0.4, "c"],
    [0.7, 0.6],
    [0.6, 0.35, "c"],
    [0.4, 0.65],
  ],
  noctiluca: [
    [0.2, 0.35],
    [0.8, 0.35],
    [0.75, 0.7],
    [0.5, 0.5, "d"],
    [0.56, 0.44],
    [0.44, 0.5],
    [0.55, 0.52, "u"],
    [0.3, 0.7],
  ],
  textus: [
    [0.5, 0.5, "d"],
    [0.72, 0.42],
    [0.3, 0.55],
    [0.5, 0.5, "u"],
  ],
  matterism: [
    [0.7, 0.4],
    [130, 640, "d"],
    [205, 640],
    [130, 640, "u"],
    [182, 382, "c"],
    [0.62, 0.5],
    [0.7, 0.35],
    [76, 382, "c"],
  ],
  fumarium: [
    [0.35, 0.55, "d"],
    [0.65, 0.45],
    [0.4, 0.4],
    [0.6, 0.6, "u"],
  ],
  alveus: [
    [0.4, 0.45],
    [0.55, 0.5, "d"],
    [0.6, 0.55],
    [0.5, 0.6, "u"],
    [0.45, 0.5],
  ],
  heliopolis: DRAG,
  pluviale: DRAG,
  vector: DRAG,
  antennae: DRAG,
  horizon: [
    [0.5, 0.4, "d"],
    [0.6, 0.6],
    [0.4, 0.55],
    [0.5, 0.4, "u"],
  ],
  vesper: [
    [0.3, 0.3],
    [0.7, 0.25],
    [0.6, 0.45],
    [0.35, 0.4],
  ],
  "terra-infirma": DRAG,
  photokosmos: [
    [0.3, 0.45],
    [0.6, 0.4, "c"],
    [0.7, 0.6],
    [0.4, 0.6, "c"],
    [0.5, 0.5],
  ],
  montage: [
    [0.3, 0.5],
    [0.5, 0.45, "c"],
    [0.7, 0.5],
    [0.5, 0.55, "c"],
  ],
  "lex-chaotica": DRAG,
  nodus: [
    [0.3, 0.35],
    [0.7, 0.4],
    [0.65, 0.7],
    [0.35, 0.65],
  ],
  atramentum: [
    [0.35, 0.35, "c"],
    [0.3, 0.5, "d"],
    [0.6, 0.6],
    [0.7, 0.4, "u"],
    [0.6, 0.3, "c"],
  ],
};
// A control pressed part-way through, by its label: [share of the loop, label].
const PRESS = {};
// Set before filming, in the page: a control moved to a share of its range, then a button pressed.
const SETUP = { fractura: { range: ["Speed of time", 0.7], button: "A new plate" } };
function setup({ range, button }) {
  if (range) {
    const input =
      [...document.querySelectorAll("input[type=range]")].find((el) =>
        (el.closest("label")?.textContent ?? el.getAttribute("aria-label") ?? "").includes(
          range[0],
        ),
      ) ?? document.querySelector("input[type=range]");
    if (input) {
      const value = Number(input.min) + (Number(input.max) - Number(input.min)) * range[1];
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(
        input,
        String(value),
      );
      input.dispatchEvent(new Event("input", { bubbles: true }));
      input.dispatchEvent(new Event("change", { bubbles: true }));
    }
  }
  if (button)
    [...document.querySelectorAll("button")].find((b) => b.textContent.trim() === button)?.click();
}
const BEFORE = new Set(["photokosmos"]);
const SCREEN = new Set(["matterism"]);
const HOME = [0.5, 0.58];

/** Turns the stops into keyframes [t, x, y, down] over one loop, starting and ending at HOME. */
function keyframes(stops, W, H) {
  const home = [W * HOME[0], H * HOME[1]];
  const frames = [[0, ...home, 0]];
  let down = 0;
  stops.forEach(([sx, sy, act], i) => {
    const x = sx > 1 ? sx : W * sx;
    const y = sy > 1 ? sy : H * sy;
    const t = 0.1 + (0.8 * i) / Math.max(1, stops.length - 1);
    if (act === "c") frames.push([t, x, y, 1], [t + 0.02, x, y, 0]);
    else {
      if (act === "d") down = 1;
      if (act === "u") down = 0;
      frames.push([t, x, y, down]);
    }
  });
  frames.push([1, ...home, 0]);
  return frames;
}

function sample(frames, u) {
  let k = 0;
  while (k < frames.length - 2 && frames[k + 1][0] <= u) k++;
  const [t0, x0, y0, down] = frames[k];
  const [t1, x1, y1] = frames[k + 1];
  const f = Math.min(1, Math.max(0, (u - t0) / Math.max(1e-6, t1 - t0)));
  const e = f * f * (3 - 2 * f);
  return { x: x0 + (x1 - x0) * e, y: y0 + (y1 - y0) * e, down };
}

/** In the page: follow the pointer, so it can be drawn into the recording. */
function track() {
  const s = { x: innerWidth / 2, y: innerHeight * 0.58, down: false, rings: [] };
  window.__hand = s;
  addEventListener(
    "pointermove",
    (e) => {
      s.x = e.clientX;
      s.y = e.clientY;
    },
    true,
  );
  addEventListener(
    "pointerdown",
    (e) => {
      s.down = true;
      s.rings.push([e.clientX, e.clientY, performance.now()]);
    },
    true,
  );
  addEventListener(
    "pointerup",
    () => {
      s.down = false;
    },
    true,
  );
  window.__drawHand = (g, w, h) => {
    const k = (Math.min(w, h) / 1080) * 2;
    const now = performance.now();
    s.rings = s.rings.filter((r) => now - r[2] < 600);
    for (const [x, y, t0] of s.rings) {
      const a = (now - t0) / 600;
      g.beginPath();
      g.arc(x, y, (8 + 34 * a) * k, 0, Math.PI * 2);
      g.lineWidth = 2.4 * k;
      g.strokeStyle = `rgba(255,255,255,${0.85 * (1 - a)})`;
      g.shadowColor = "rgba(0,0,0,0.5)";
      g.shadowBlur = 4 * k;
      g.stroke();
    }
    g.save();
    g.translate(s.x, s.y);
    g.scale(k * (s.down ? 0.86 : 1), k * (s.down ? 0.86 : 1));
    g.beginPath();
    for (const [i, [x, y]] of [
      [0, 0],
      [0, 17],
      [4.5, 13],
      [7.6, 20],
      [10.2, 18.9],
      [7.1, 12],
      [12.6, 12],
    ].entries()) {
      if (i) g.lineTo(x, y);
      else g.moveTo(x, y);
    }
    g.closePath();
    g.shadowColor = "rgba(0,0,0,0.45)";
    g.shadowBlur = 5;
    g.shadowOffsetY = 1.5;
    g.fillStyle = "#fff";
    g.fill();
    g.shadowColor = "transparent";
    g.lineWidth = 1.3;
    g.strokeStyle = "#111";
    g.stroke();
    g.restore();
  };
}

/** In the page: record the piece's canvas with the pointer drawn over it. */
async function record(ms) {
  const piece = [...document.querySelectorAll("canvas")].sort(
    (a, b) => b.width * b.height - a.width * a.height,
  )[0];
  if (!piece) throw new Error("no canvas");
  const film = document.createElement("canvas");
  film.width = innerWidth;
  film.height = innerHeight;
  const g = film.getContext("2d");
  let rolling = true;
  const frame = () => {
    if (!rolling) return;
    const r = piece.getBoundingClientRect();
    g.shadowColor = "transparent";
    g.fillStyle = "#000";
    g.fillRect(0, 0, film.width, film.height);
    g.drawImage(piece, r.left, r.top, r.width, r.height);
    window.__drawHand(g, film.width, film.height);
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
  const type = MediaRecorder.isTypeSupported("video/webm;codecs=vp9")
    ? "video/webm;codecs=vp9"
    : "video/webm";
  const recorder = new MediaRecorder(film.captureStream(30), {
    mimeType: type,
    videoBitsPerSecond: 40e6,
  });
  const chunks = [];
  recorder.ondataavailable = (e) => chunks.push(e.data);
  const stopped = new Promise((resolve) => {
    recorder.onstop = resolve;
  });
  recorder.start(250);
  await new Promise((resolve) => setTimeout(resolve, ms));
  recorder.stop();
  rolling = false;
  await stopped;
  const blob = new Blob(chunks, { type: "video/webm" });
  return await new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(",")[1]);
    reader.readAsDataURL(blob);
  });
}

/** In the page, for a piece made of ordinary elements: a pointer drawn as an element. */
function domHand() {
  const el = document.createElement("div");
  el.style.cssText =
    "position:fixed;left:0;top:0;z-index:2147483647;pointer-events:none;width:31px;height:48px;transform-origin:0 0";
  el.innerHTML =
    '<svg viewBox="-2 -2 18 26" width="31" height="48"><path d="M0 0V17L4.5 13L7.6 20L10.2 18.9L7.1 12H12.6Z" fill="#fff" stroke="#111" stroke-width="1.3" stroke-linejoin="round"/></svg>';
  document.body.append(el);
  let down = false;
  const place = (e) => {
    el.style.transform = `translate(${e.clientX}px,${e.clientY}px) scale(${down ? 0.86 : 1})`;
  };
  addEventListener("pointermove", place, true);
  addEventListener(
    "pointerdown",
    (e) => {
      down = true;
      place(e);
    },
    true,
  );
  addEventListener(
    "pointerup",
    (e) => {
      down = false;
      place(e);
    },
    true,
  );
}

function encode(input, slug, view) {
  const dir = path.join(OUT, view.dir);
  mkdirSync(dir, { recursive: true });
  const { width: W, height: H } = view;
  const end = LOOP + FADE;
  const vf = [
    `[0:v]fps=30,scale=${W}:${H}:force_original_aspect_ratio=increase,crop=${W}:${H},setsar=1,split=3[a][b][c]`,
    `[a]trim=${FADE}:${LOOP},setpts=PTS-STARTPTS[main]`,
    `[b]trim=${LOOP}:${end},setpts=PTS-STARTPTS[tail]`,
    `[c]trim=0:${FADE},setpts=PTS-STARTPTS[head]`,
    `[tail][head]blend=all_expr='A*(1-T/${FADE})+B*(T/${FADE})':shortest=1[seam]`,
    "[main][seam]concat=n=2:v=1:a=0[out]",
  ].join(";");
  execFileSync("ffmpeg", [
    "-y",
    "-loglevel",
    "error",
    "-i",
    input,
    "-filter_complex",
    vf,
    "-map",
    "[out]",
    "-c:v",
    "libx264",
    "-preset",
    "fast",
    "-threads",
    "1",
    "-crf",
    "18",
    "-maxrate",
    "14M",
    "-bufsize",
    "28M",
    "-pix_fmt",
    "yuv420p",
    "-movflags",
    "+faststart",
    "-an",
    path.join(dir, `${slug}-${view.tag}.mp4`),
  ]);
}

const args = process.argv.slice(2);
const only = args.find((a) => a.startsWith("--only="))?.slice(7);
const slugs = args.filter((a) => !a.startsWith("--"));
const todo = slugs.length ? slugs : Object.keys(HANDS);
mkdirSync(TMP, { recursive: true });

const browser = await chromium.launch({
  channel: "chrome",
  headless: true,
  args: ["--enable-unsafe-webgpu", "--ignore-gpu-blocklist", "--enable-gpu-rasterization"],
});

for (const slug of todo) {
  for (const [key, view] of Object.entries(FORMATS)) {
    if (only && only !== key) continue;
    const started = Date.now();
    try {
      const context = await browser.newContext({
        viewport: { width: view.width, height: view.height },
        deviceScaleFactor: 1,
      });
      const page = await context.newPage();
      await page.goto(`${BASE}/pieces/${slug}`, { waitUntil: "load" });
      const { width: W, height: H } = view;
      const frames = keyframes(HANDS[slug], W, H);
      const total = (LOOP + FADE + 0.4) * 1000;
      await page.mouse.move(W * HOME[0], H * HOME[1]);
      if (BEFORE.has(slug)) {
        await page.waitForTimeout(WARM_MS - 1500);
        await page.mouse.click(W * 0.52, H * 0.5);
        await page.waitForTimeout(1500);
      } else await page.waitForTimeout(WARM_MS);
      if (SETUP[slug]) {
        await page.evaluate(setup, SETUP[slug]);
        await page.waitForTimeout(1200);
      }
      if (SCREEN.has(slug)) {
        // Such a piece may live in a frame of its own, so the pointer is drawn in every frame.
        const docs = page.frames();
        for (const frame of docs.length > 1 ? docs.slice(1) : docs) {
          await frame.evaluate(domHand).catch(() => {});
          await frame
            .addStyleTag({ content: "nextjs-portal{display:none!important}" })
            .catch(() => {});
        }
        // The first screenshots come out before the page has painted in full.
        for (let i = 0; i < 12; i++) await page.screenshot({ type: "jpeg", quality: 50 });
      } else await page.evaluate(track);
      await page.mouse.move(W * HOME[0] + 1, H * HOME[1]);

      const shots = [];
      let t0 = Date.now();
      const hand = async () => {
        let held = false;
        let pressed = false;
        t0 = Date.now();
        while (Date.now() - t0 < total) {
          const secs = (Date.now() - t0) / 1000;
          const u = (secs % LOOP) / LOOP;
          // The repeat of the opening only retraces the path, with nothing pressed.
          const p = sample(frames, u);
          const down = secs < LOOP && p.down === 1;
          await page.mouse.move(p.x, p.y);
          if (down !== held) {
            if (down) await page.mouse.down();
            else await page.mouse.up();
            held = down;
          }
          const press = PRESS[slug];
          if (press && !pressed && secs < LOOP && u >= press[0]) {
            pressed = true;
            await page.evaluate((label) => {
              [...document.querySelectorAll("button")]
                .find((b) => b.textContent.trim() === label)
                ?.click();
            }, press[1]);
          }
          if (SCREEN.has(slug))
            shots.push([Date.now() - t0, await page.screenshot({ type: "jpeg", quality: 92 })]);
          else await page.waitForTimeout(22);
        }
        if (held) await page.mouse.up();
      };

      let file;
      if (SCREEN.has(slug)) {
        await hand();
        const dir = path.join(TMP, `${slug}-${key}`);
        rmSync(dir, { recursive: true, force: true });
        mkdirSync(dir, { recursive: true });
        for (const [i, [, shot]] of shots.entries())
          writeFileSync(path.join(dir, `${String(i).padStart(4, "0")}.jpg`), shot);
        const fps = shots.length / (shots[shots.length - 1][0] / 1000);
        file = path.join(TMP, `${slug}-${key}.mkv`);
        execFileSync("ffmpeg", [
          "-y",
          "-loglevel",
          "error",
          "-framerate",
          fps.toFixed(3),
          "-i",
          path.join(dir, "%04d.jpg"),
          "-c:v",
          "libx264",
          "-threads",
          "1",
          "-crf",
          "14",
          "-pix_fmt",
          "yuv420p",
          file,
        ]);
      } else {
        const [data] = await Promise.all([page.evaluate(record, total), hand()]);
        file = path.join(TMP, `${slug}-${key}.webm`);
        writeFileSync(file, Buffer.from(data, "base64"));
      }
      await context.close();
      encode(file, slug, view);
      console.log(`${slug} ${key}: done in ${((Date.now() - started) / 1000).toFixed(1)} s`);
    } catch (error) {
      console.log(`${slug} ${key}: FAILED ${String(error.message).slice(0, 300)}`);
    }
  }
}
await browser.close();
