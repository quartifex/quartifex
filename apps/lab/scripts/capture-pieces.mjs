// Captures a poster still and a short loop of every Lab piece for the gallery at /lab.
// Run with the dev server up: `node scripts/capture-pieces.mjs [slug ...]`.
// Needs Chrome and ffmpeg on the PATH. Writes public/pieces/media/<slug>.jpg and .mp4,
// which git ignores; host that folder and set NEXT_PUBLIC_LAB_MEDIA to its URL to deploy them.
import { execFileSync } from "node:child_process";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { chromium } from "@playwright/test";

const BASE = process.env.BASE ?? "http://localhost:3100";
const OUT = path.resolve("public/pieces/media");
const TMP = path.resolve(".cache/pieces-media");
const WARM_MS = Number(process.env.WARM_MS ?? 7000);
const CLIP_MS = Number(process.env.CLIP_MS ?? 6000);
const VIEW = { width: 1600, height: 1000 };

const ALL = [
  "eremos",
  "silva",
  "formica",
  "ferrum",
  "fractura",
  "logusma",
  "prisma",
  "latrunculi",
  "punctum",
  "abyssus",
  "unda",
  "morphe",
  "physarum",
  "trias",
  "noctiluca",
  "textus",
  "matterism",
  "fumarium",
  "alveus",
  "heliopolis",
  "pluviale",
  "vector",
  "antennae",
  "horizon",
  "vesper",
  "terra-infirma",
  "photokosmos",
  "montage",
  "lex-chaotica",
  "nodus",
  "atramentum",
];

// A nudge for pieces that start still or wait for a click.
const BEFORE = {
  fractura: async (page) => {
    await page.waitForTimeout(2500);
    await page.mouse.click(VIEW.width * 0.52, VIEW.height * 0.5);
  },
  photokosmos: async (page) => {
    await page.waitForTimeout(2500);
    await page.mouse.click(VIEW.width * 0.5, VIEW.height * 0.45);
  },
};

// Pieces the pointer would disturb are filmed untouched.
const STILL_POINTER = new Set(["textus"]);

// Pieces drawn as pages rather than on one canvas are filmed from the screen.
const SCREEN = new Set(["matterism"]);

const slugs = process.argv.slice(2).length ? process.argv.slice(2) : ALL;
mkdirSync(OUT, { recursive: true });
mkdirSync(TMP, { recursive: true });

const browser = await chromium.launch({
  channel: "chrome",
  headless: true,
  args: ["--enable-unsafe-webgpu", "--ignore-gpu-blocklist", "--enable-gpu-rasterization"],
});

function encode(input, slug, cropTop = 0) {
  const mp4 = path.join(OUT, `${slug}.mp4`);
  const jpg = path.join(OUT, `${slug}.jpg`);
  // 16:10 at 1280 wide, faststart so it plays while it loads, no audio.
  const vf = `crop=in_w:in_h-${cropTop}:0:${cropTop},scale=1280:800:force_original_aspect_ratio=increase,crop=1280:800,fps=30`;
  execFileSync("ffmpeg", [
    "-y",
    "-loglevel",
    "error",
    "-ss",
    "0.3",
    "-i",
    input,
    "-vf",
    vf,
    "-c:v",
    "libx264",
    "-preset",
    "veryfast",
    "-crf",
    "24",
    "-maxrate",
    "2.5M",
    "-bufsize",
    "5M",
    "-pix_fmt",
    "yuv420p",
    "-movflags",
    "+faststart",
    "-an",
    mp4,
  ]);
  execFileSync("ffmpeg", [
    "-y",
    "-loglevel",
    "error",
    "-ss",
    "2",
    "-i",
    mp4,
    "-frames:v",
    "1",
    "-q:v",
    "3",
    jpg,
  ]);
}

for (const slug of slugs) {
  const started = Date.now();
  try {
    if (SCREEN.has(slug)) {
      // Screenshots as fast as they come, then stitched at the rate they were taken.
      const context = await browser.newContext({ viewport: VIEW, deviceScaleFactor: 1 });
      const page = await context.newPage();
      await page.goto(`${BASE}/pieces/${slug}`, { waitUntil: "load" });
      await page.waitForTimeout(WARM_MS);
      const dir = path.join(TMP, slug);
      rmSync(dir, { recursive: true, force: true });
      mkdirSync(dir, { recursive: true });
      const t0 = Date.now();
      let n = 0;
      while (Date.now() - t0 < CLIP_MS) {
        const shot = await page.screenshot({ type: "jpeg", quality: 92 });
        writeFileSync(path.join(dir, `${String(n++).padStart(4, "0")}.jpg`), shot);
      }
      const fps = n / ((Date.now() - t0) / 1000);
      await context.close();
      const file = path.join(TMP, `${slug}.mkv`);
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
        "-crf",
        "16",
        "-pix_fmt",
        "yuv420p",
        file,
      ]);
      encode(file, slug);
    } else {
      const context = await browser.newContext({ viewport: VIEW, deviceScaleFactor: 1 });
      const page = await context.newPage();
      await page.goto(`${BASE}/pieces/${slug}`, { waitUntil: "load" });
      await BEFORE[slug]?.(page);
      await page.waitForTimeout(WARM_MS);
      // Drift the pointer slowly across the piece while it records, as a visitor would.
      const drift = (async () => {
        if (STILL_POINTER.has(slug)) return;
        const steps = Math.round(CLIP_MS / 50);
        for (let i = 0; i < steps; i++) {
          const t = i / steps;
          await page.mouse.move(
            VIEW.width * (0.38 + 0.24 * Math.sin(t * Math.PI * 2)),
            VIEW.height * (0.45 + 0.12 * Math.sin(t * Math.PI * 4)),
          );
          await page.waitForTimeout(50);
        }
      })();
      const data = await page.evaluate(async (ms) => {
        const canvas = document.querySelector("canvas");
        if (!canvas) throw new Error("no canvas");
        const stream = canvas.captureStream(30);
        const type = MediaRecorder.isTypeSupported("video/webm;codecs=vp9")
          ? "video/webm;codecs=vp9"
          : "video/webm";
        const recorder = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: 16e6 });
        const chunks = [];
        recorder.ondataavailable = (e) => chunks.push(e.data);
        const stopped = new Promise((resolve) => {
          recorder.onstop = resolve;
        });
        recorder.start(250);
        await new Promise((resolve) => setTimeout(resolve, ms));
        recorder.stop();
        await stopped;
        const blob = new Blob(chunks, { type: "video/webm" });
        return await new Promise((resolve) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result).split(",")[1]);
          reader.readAsDataURL(blob);
        });
      }, CLIP_MS);
      await drift;
      await context.close();
      const file = path.join(TMP, `${slug}.webm`);
      writeFileSync(file, Buffer.from(data, "base64"));
      encode(file, slug);
    }
    console.log(`${slug}: done in ${((Date.now() - started) / 1000).toFixed(1)} s`);
  } catch (error) {
    console.log(`${slug}: FAILED ${error.message}`);
  }
}

await browser.close();
