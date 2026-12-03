// Films every Lab piece for social media: a horizontal 1920x1080 and a vertical 1080x1920 clip,
// each about ten seconds, opening straight on the motion with the name fading in after 1.5 s.
// Run with the dev server up: `node scripts/capture-clips.mjs [--only=h|v] [--reencode] [slug ...]`.
// --reencode redoes the lettering from the recordings already on disk, without filming again.
// Needs Chrome and ffmpeg on the PATH and the two ClashDisplay .ttf files in .cache/fonts.
// Writes to CLIPS_OUT (default .cache/clips), which git ignores.
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { chromium } from "@playwright/test";

const BASE = process.env.BASE ?? "http://localhost:3100";
const OUT = path.resolve(process.env.CLIPS_OUT ?? ".cache/clips");
const TMP = path.resolve(".cache/clips-raw");
const FONT = path.resolve(".cache/fonts");
const WARM_MS = 7000;
const CLIP_MS = 10500;

const PIECES = {
  eremos: "Eremos",
  silva: "Silva",
  formica: "Formica",
  ferrum: "Ferrum",
  fractura: "Fractura",
  logusma: "Logusma",
  prisma: "Prisma",
  latrunculi: "Latrunculi",
  punctum: "Punctum",
  abyssus: "Abyssus",
  unda: "Unda",
  morphe: "Morphe",
  physarum: "Physarum",
  trias: "Trias",
  noctiluca: "Noctiluca",
  textus: "Textus",
  matterism: "Matterism",
  fumarium: "Fumarium",
  alveus: "Alveus",
  heliopolis: "Heliopolis",
  pluviale: "Pluviale",
  vector: "Vector",
  antennae: "Antennae",
  horizon: "Horizon",
  vesper: "Vesper",
  "terra-infirma": "Terra Infirma",
  photokosmos: "Photokosmos",
  montage: "Montage",
  "lex-chaotica": "Lex Chaotica",
  nodus: "Nodus",
  atramentum: "Atramentum",
};
// What the hand does while the camera rolls.
const CLICKS = new Set([
  "unda",
  "physarum",
  "silva",
  "trias",
  "formica",
  "noctiluca",
  "atramentum",
  "nodus",
]);
const DRAGS = new Set(["punctum", "prisma", "morphe", "terra-infirma", "fumarium", "antennae"]);
const STILL = new Set(["textus", "logusma", "abyssus"]);
const SCREEN = new Set(["matterism"]);
// Pale pieces take dark lettering.
const PALE = new Set(["atramentum", "matterism", "prisma"]);
const FORMATS = { h: { width: 1920, height: 1080 }, v: { width: 1080, height: 1920 } };

const args = process.argv.slice(2);
const reencode = args.includes("--reencode");
const only = args.find((a) => a.startsWith("--only="))?.slice(7);
const slugs = args.filter((a) => !a.startsWith("--"));
const todo = slugs.length ? slugs : Object.keys(PIECES);
mkdirSync(TMP, { recursive: true });

const font = (file) => path.join(FONT, file).replaceAll("\\", "/").replace(":", "\\:");
function encode(input, slug, key, view) {
  const dir = path.join(OUT, key === "h" ? "horizontal" : "vertical");
  mkdirSync(dir, { recursive: true });
  const out = path.join(dir, `${slug}-${key === "h" ? "1920x1080" : "1080x1920"}.mp4`);
  const { width: W, height: H } = view;
  // Reels and Shorts cover the top 220 px and bottom 450 px, so vertical text sits above that.
  const nameSize = key === "h" ? 76 : 84;
  const nameY = key === "h" ? H - 190 : H - 450 - 190;
  const subY = nameY + nameSize + 18;
  const x = key === "h" ? "90" : "(w-text_w)/2";
  const fade = "if(lt(t,1.5),0,if(lt(t,2.3),(t-1.5)/0.8,if(gt(t,9.4),max(0,(10-t)/0.6),1)))";
  const text = (t, file, size, y, alpha) =>
    `drawtext=fontfile='${font(file)}':text='${t}':fontsize=${size}:fontcolor=${PALE.has(slug) ? "0x16161a" : "white"}:x=${x}:y=${y}:alpha='${alpha}*${fade}':shadowcolor=${PALE.has(slug) ? "white@0.5" : "black@0.45"}:shadowx=0:shadowy=3`;
  const vf = [
    `scale=${W}:${H}:force_original_aspect_ratio=increase`,
    `crop=${W}:${H}`,
    "fps=30",
    text(PIECES[slug], "ClashDisplay-Semibold.ttf", nameSize, nameY, 1),
    text(
      "ARTIFEX  ·  LAB.QUARTIFEX.COM",
      "ClashDisplay-Medium.ttf",
      key === "h" ? 24 : 28,
      subY,
      0.72,
    ),
  ].join(",");
  execFileSync("ffmpeg", [
    "-y",
    "-loglevel",
    "error",
    "-ss",
    "0.3",
    "-t",
    "10",
    "-i",
    input,
    "-vf",
    vf,
    "-c:v",
    "libx264",
    "-preset",
    "medium",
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
    out,
  ]);
}

const browser = await chromium.launch({
  channel: "chrome",
  headless: true,
  args: ["--enable-unsafe-webgpu", "--ignore-gpu-blocklist", "--enable-gpu-rasterization"],
});

for (const slug of todo) {
  for (const [key, view] of Object.entries(FORMATS)) {
    if (only && only !== key) continue;
    const started = Date.now();
    const raw = [".webm", ".mkv"]
      .map((ext) => path.join(TMP, `${slug}-${key}${ext}`))
      .find(existsSync);
    if (reencode && raw) {
      encode(raw, slug, key, view);
      console.log(`${slug} ${key}: re-encoded`);
      continue;
    }
    try {
      const context = await browser.newContext({ viewport: view, deviceScaleFactor: 1 });
      const page = await context.newPage();
      await page.goto(`${BASE}/pieces/${slug}`, { waitUntil: "load" });
      const { width: W, height: H } = view;
      let file;
      if (SCREEN.has(slug)) {
        await page.waitForTimeout(WARM_MS);
        const dir = path.join(TMP, `${slug}-${key}`);
        rmSync(dir, { recursive: true, force: true });
        mkdirSync(dir, { recursive: true });
        const t0 = Date.now();
        let n = 0;
        while (Date.now() - t0 < CLIP_MS) {
          await page.mouse.move(
            W * (0.5 + 0.3 * Math.sin(n / 9)),
            H * (0.5 + 0.2 * Math.cos(n / 13)),
          );
          writeFileSync(
            path.join(dir, `${String(n++).padStart(4, "0")}.jpg`),
            await page.screenshot({ type: "jpeg", quality: 92 }),
          );
        }
        const fps = n / ((Date.now() - t0) / 1000);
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
          "-crf",
          "14",
          "-pix_fmt",
          "yuv420p",
          file,
        ]);
      } else {
        if (slug === "photokosmos" || slug === "fractura") {
          await page.waitForTimeout(WARM_MS - 1500);
          await page.mouse.click(W * 0.52, H * 0.5);
          await page.waitForTimeout(slug === "fractura" ? 300 : 1500);
        } else await page.waitForTimeout(WARM_MS);
        const hand = (async () => {
          if (STILL.has(slug)) return;
          const steps = Math.round(CLIP_MS / 40);
          for (let i = 0; i < steps; i++) {
            const t = i / steps;
            const px = W * (0.5 + 0.2 * Math.sin(t * Math.PI * 2));
            const py = H * (0.47 + 0.1 * Math.sin(t * Math.PI * 4));
            if (DRAGS.has(slug) && i === Math.round(steps * 0.2)) await page.mouse.down();
            if (DRAGS.has(slug) && i === Math.round(steps * 0.75)) await page.mouse.up();
            await page.mouse.move(px, py);
            if (
              CLICKS.has(slug) &&
              (i === Math.round(steps * 0.18) ||
                i === Math.round(steps * 0.5) ||
                i === Math.round(steps * 0.78))
            ) {
              await page.mouse.down();
              await page.mouse.up();
            }
            await page.waitForTimeout(40);
          }
          if (DRAGS.has(slug)) await page.mouse.up();
        })();
        const data = await page.evaluate(async (ms) => {
          const canvas = document.querySelector("canvas");
          if (!canvas) throw new Error("no canvas");
          const stream = canvas.captureStream(30);
          const type = MediaRecorder.isTypeSupported("video/webm;codecs=vp9")
            ? "video/webm;codecs=vp9"
            : "video/webm";
          const recorder = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: 40e6 });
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
        await hand;
        file = path.join(TMP, `${slug}-${key}.webm`);
        writeFileSync(file, Buffer.from(data, "base64"));
      }
      await context.close();
      encode(file, slug, key, view);
      console.log(`${slug} ${key}: done in ${((Date.now() - started) / 1000).toFixed(1)} s`);
    } catch (error) {
      console.log(`${slug} ${key}: FAILED ${String(error.message).slice(0, 200)}`);
    }
  }
}
await browser.close();
