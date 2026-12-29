// Renders the agents film into film/.
//   node agents.mjs                         the film, with sound
//   node agents.mjs --stills <seconds>...   half-size stills to check
// The music is made by agents-music.py; the effects in film/previous/sfx/ are laid on top here.
import { execFileSync } from "node:child_process";
import { mkdirSync } from "node:fs";
import path from "node:path";
import { bundle } from "@remotion/bundler";
import { openBrowser, renderMedia, renderStill, selectComposition } from "@remotion/renderer";

const here = import.meta.dirname;
const out = path.join(here, "film");
mkdirSync(path.join(out, "agents-stills"), { recursive: true });
const args = process.argv.slice(2);
const ffmpeg = (...a) => execFileSync("ffmpeg", ["-y", "-loglevel", "error", ...a], { stdio: "inherit" });

/** Where each effect's hit sits in its file. */
const lead = { click: 0.009, tick: 0.018, lock: 0.025, whoosh: 0.373, shine: 0.2 };
const cues = [
  ...[6, 18.5, 30.5, 41].map((s) => ["whoosh", s + 0.3, -9]),
  ...[2.5, 3, 3.5, 6.35, 18.85, 30.85, 41.5, 42, 42.5].map((s) => ["lock", s, -8]),
  ...Array.from({ length: 26 }, (_, i) => ["tick", 9.6 + i * 0.05, -9 - (i % 3)]),
  ...Array.from({ length: 16 }, (_, i) => ["tick", 11.75 + i * 0.13, -14]),
  ...[11.5, 22, 26.5, 34.6, 35.5, 39.5].map((s) => ["click", s, 1]),
  ["shine", 29.05, -8],
  ["shine", 45.1, -6],
];

const sound = (file) => {
  const names = Object.keys(lead);
  const chain = [
    ...names.map((name, n) => `[${n + 1}:a]aresample=48000,aformat=channel_layouts=stereo,asplit=${cues.filter(([c]) => c === name).length}${cues.map(([c], i) => (c === name ? `[s${i}]` : "")).join("")}`),
    ...cues.map(([name, time, gain], i) => `[s${i}]volume=${gain}dB,adelay=${Math.round((time - lead[name]) * 1000)}:all=1[d${i}]`),
    `[0:a]${cues.map((_, i) => `[d${i}]`).join("")}amix=inputs=${cues.length + 1}:normalize=0:duration=first,loudnorm=I=-16:TP=-1.5:LRA=11,aresample=48000[out]`,
  ].join(";");
  ffmpeg("-i", path.join(out, "agents-music.wav"), ...names.flatMap((n) => ["-i", path.join(out, "previous/sfx", `${n}.wav`)]), "-filter_complex", chain, "-map", "[out]", "-t", "48", file);
};

const serveUrl = await bundle({ entryPoint: path.join(here, "src/index.ts") });
const puppeteerInstance = await openBrowser("chrome");
const composition = await selectComposition({ serveUrl, id: "agents-film", puppeteerInstance });
if (args[0] === "--stills") {
  for (const s of args.slice(1)) {
    await renderStill({ composition, serveUrl, puppeteerInstance, scale: 0.5, frame: Math.round(Number(s) * 60), output: path.join(out, "agents-stills", `${String(Math.round(Number(s) * 100)).padStart(5, "0")}.png`) });
  }
} else {
  const picture = path.join(out, "agents-picture.mp4");
  const wav = path.join(out, "agents-mix.wav");
  sound(wav);
  await renderMedia({ composition, serveUrl, puppeteerInstance, codec: "h264", crf: 17, pixelFormat: "yuv420p", colorSpace: "bt709", muted: true, concurrency: 4, imageFormat: "jpeg", jpegQuality: 95, outputLocation: picture });
  ffmpeg("-i", picture, "-i", wav, "-map", "0:v", "-map", "1:a", "-c:v", "copy", "-c:a", "aac", "-b:a", "256k", "-movflags", "+faststart", path.join(out, "repohawk-agents.mp4"));
}
await puppeteerInstance.close({ silent: true });
