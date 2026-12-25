// Renders the landing page videos and posters into frontend/public/videos.
//   npm run render                every video
//   npm run render -- chat        one video, both themes
//   npm run render -- chat --sheet <folder>   stills across the timeline, no video
import { execFileSync } from "node:child_process";
import { mkdirSync, rmSync, statSync } from "node:fs";
import path from "node:path";
import { bundle } from "@remotion/bundler";
import { openBrowser, renderMedia, renderStill, selectComposition } from "@remotion/renderer";

// poster: the frame that tells the story alone.
const videos = {
  diagram: { scale: 1.6, poster: 750, posterQuality: 72, crf: 22 },
  "diagram-compact": { scale: 2, poster: 750, posterQuality: 80, crf: 20 },
  chat: { scale: 2, poster: 290, crf: 20 },
  scout: { scale: 2, poster: 300, crf: 20 },
  "blind-spots": { scale: 2, poster: 240, crf: 20 },
};

const args = process.argv.slice(2);
const sheetAt = args.indexOf("--sheet");
const sheet = sheetAt >= 0 ? args.splice(sheetAt, 2)[1] : null;
const names = args.length ? args : Object.keys(videos);

const here = import.meta.dirname;
const out = path.join(here, "../frontend/public/videos");
mkdirSync(sheet ?? out, { recursive: true });

const serveUrl = await bundle({ entryPoint: path.join(here, "src/index.ts") });
const browser = await openBrowser("chrome");

for (const name of names) {
  const { scale, poster, posterQuality = 88, crf } = videos[name];
  for (const theme of ["light", "dark"]) {
    const inputProps = { theme };
    const composition = await selectComposition({ serveUrl, id: name, inputProps, puppeteerInstance: browser });
    const still = (frame, output) =>
      renderStill({ composition, serveUrl, inputProps, frame, output, scale: sheet ? 1 : scale, puppeteerInstance: browser });

    if (sheet) {
      for (let i = 0; i < 12; i++) {
        await still(Math.round((i / 11) * (composition.durationInFrames - 1)), path.join(sheet, `${name}-${theme}-${String(i).padStart(2, "0")}.png`));
      }
      continue;
    }

    const file = path.join(out, `${name}-${theme}`);
    await still(poster, `${file}.png`);
    execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-i", `${file}.png`, "-quality", String(posterQuality), `${file}.webp`]);
    rmSync(`${file}.png`);
    await renderMedia({
      composition,
      serveUrl,
      inputProps,
      codec: "h264",
      crf,
      scale,
      pixelFormat: "yuv420p",
      colorSpace: "bt709",
      imageFormat: "png",
      x264Preset: "slow",
      muted: true,
      concurrency: 2,
      outputLocation: `${file}.mp4`,
      puppeteerInstance: browser,
    });
    const kb = (ext) => Math.round(statSync(`${file}.${ext}`).size / 1024);
    console.log(`${name}-${theme}: mp4 ${kb("mp4")} KB, poster ${kb("webp")} KB`);
  }
}

await browser.close({ silent: true });
