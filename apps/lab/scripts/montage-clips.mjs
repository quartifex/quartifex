// Cuts the raw piece recordings left by capture-clips.mjs into one fast montage per orientation,
// closing on an end card. Run after capture-clips: `node scripts/montage-clips.mjs`.
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";

const OUT = path.resolve(process.env.CLIPS_OUT ?? ".cache/clips");
const TMP = path.resolve(".cache/clips-raw");
const FONT = path.resolve(".cache/fonts");
const ORDER = [
  "photokosmos",
  "eremos",
  "unda",
  "noctiluca",
  "prisma",
  "abyssus",
  "morphe",
  "heliopolis",
  "fractura",
  "textus",
  "horizon",
  "physarum",
  "latrunculi",
  "fumarium",
  "terra-infirma",
  "trias",
  "matterism",
  "vesper",
  "ferrum",
  "alveus",
  "punctum",
  "pluviale",
  "formica",
  "montage",
  "logusma",
  "vector",
  "antennae",
  "silva",
  "lex-chaotica",
  "nodus",
  "atramentum",
];
const CUT = 0.75;
const CARD = 2.6;
const FORMATS = { h: [1920, 1080, "horizontal"], v: [1080, 1920, "vertical"] };
const font = (file) => path.join(FONT, file).replaceAll("\\", "/").replace(":", "\\:");

const ff = (args) =>
  execFileSync("ffmpeg", ["-y", "-loglevel", "error", ...args], { stdio: "inherit" });
const X264 = [
  "-c:v",
  "libx264",
  "-preset",
  "medium",
  "-threads",
  "1",
  "-pix_fmt",
  "yuv420p",
  "-an",
];

for (const [key, [W, H, dir]] of Object.entries(FORMATS)) {
  // One short cut per piece first: decoding thirty-one recordings in a single ffmpeg run crashes it.
  const parts = [];
  for (const slug of ORDER) {
    const file = [".webm", ".mkv"]
      .map((ext) => path.join(TMP, `${slug}-${key}${ext}`))
      .find(existsSync);
    if (!file) continue;
    const part = path.join(TMP, `cut-${slug}-${key}.mp4`);
    ff([
      "-ss",
      "3.5",
      "-t",
      String(CUT),
      "-i",
      file,
      "-vf",
      `scale=${W}:${H}:force_original_aspect_ratio=increase,crop=${W}:${H},fps=30,setsar=1`,
      ...X264,
      "-crf",
      "12",
      part,
    ]);
    parts.push(part);
  }
  const card = path.join(TMP, `cut-card-${key}.mp4`);
  ff([
    "-f",
    "lavfi",
    "-i",
    `color=c=0x0b0b0d:s=${W}x${H}:r=30:d=${CARD}`,
    "-vf",
    `drawtext=fontfile='${font("ClashDisplay-Semibold.ttf")}':text='Artifex':fontsize=${key === "h" ? 150 : 140}:fontcolor=white:x=(w-text_w)/2:y=(h-text_h)/2-50:alpha='min(1,t/0.5)',drawtext=fontfile='${font("ClashDisplay-Medium.ttf")}':text='LAB.QUARTIFEX.COM':fontsize=34:fontcolor=white@0.75:x=(w-text_w)/2:y=(h/2)+70:alpha='min(1,max(0,(t-0.3)/0.5))',setsar=1`,
    ...X264,
    "-crf",
    "12",
    card,
  ]);
  const body = parts.length * CUT;
  const list = path.join(TMP, `cut-list-${key}.txt`);
  writeFileSync(list, [...parts, card].map((p) => `file '${p.replaceAll("\\", "/")}'`).join("\n"));
  const tagY = key === "h" ? H - 110 : H - 450 - 90;
  const tagX = key === "h" ? "90" : "(w-text_w)/2";
  const dest = path.join(OUT, dir);
  mkdirSync(dest, { recursive: true });
  ff([
    "-f",
    "concat",
    "-safe",
    "0",
    "-i",
    list,
    "-vf",
    `drawtext=fontfile='${font("ClashDisplay-Medium.ttf")}':text='ARTIFEX  ·  LAB.QUARTIFEX.COM':fontsize=${key === "h" ? 26 : 30}:fontcolor=white@0.8:x=${tagX}:y=${tagY}:alpha='if(gt(t,${body}),0,min(1,max(0,(t-1.5)/0.8)))':shadowcolor=black@0.45:shadowy=3`,
    ...X264,
    "-crf",
    "18",
    "-maxrate",
    "14M",
    "-bufsize",
    "28M",
    "-movflags",
    "+faststart",
    path.join(dest, `_artifex-montage-${W}x${H}.mp4`),
  ]);
  console.log(`${dir}: ${parts.length} cuts, ${(body + CARD).toFixed(1)} s`);
}
