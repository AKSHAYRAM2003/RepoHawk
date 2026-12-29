import type { CSSProperties, ReactNode } from "react";
import { AbsoluteFill, Easing, Img, interpolate, interpolateColors, staticFile, useCurrentFrame } from "remotion";
import { Creature, Mark } from "./LaunchBoards";
import letters from "./letters/letters.json";
import { Cursor, SANS, TRAVEL, at, mix, ramp } from "./kit";

// The three agents, each shown working in the real app. Every product shot is a
// screenshot of the app (public/ui, 1600 x 900 at 2x). Times are seconds; the
// music is 120 beats a minute, so a beat is 0.5 and a bar is 2.

export const AGENTS_FPS = 60;
export const AGENTS_LENGTH = 48 * AGENTS_FPS;

type Agent = "scout" | "blind-spots" | "backpack";
const INK = "#0b1026";
const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;
const spring = Easing.bezier(0.2, 1.4, 0.35, 1);
const pop = (t: number, start: number, length = 0.55) => ramp(t, start, length, spring);
/** Bobs on the beat. */
const hop = (t: number, height = 14) => -Math.abs(Math.sin(t * Math.PI * 2)) * height;
const track = (t: number, stops: [number, ...number[]][], n: number) => {
  let i = 0;
  while (i < stops.length - 2 && t > stops[i + 1][0]) i++;
  return interpolate(t, [stops[i][0], stops[i + 1][0]], [stops[i][n], stops[i + 1][n]], { ...clamp, easing: TRAVEL });
};

// ── Words and light ──────────────────────────────────────────────────────

const Words = ({ t, from, to, style, size, ink = INK, tint, children }: { t: number; from: number; to: number; style?: CSSProperties; size: number; ink?: string; tint: string; children: string }) => {
  if (t < from || t >= to) return null;
  const leave = ramp(t, to - 0.16, 0.16, Easing.in(Easing.quad));
  return (
    <div style={{ display: "flex", gap: size * 0.25, fontSize: size, lineHeight: 1.12, letterSpacing: "-0.04em", whiteSpace: "nowrap", opacity: 1 - leave, ...style }}>
      {children.split(" ").map((word, i) => {
        const k = ramp(t, from + i * 0.08, 0.5);
        return (
          <span key={i} style={{ color: interpolateColors(ramp(t, from + 0.1 + i * 0.08, 0.7), [0, 1], [tint, ink]), opacity: Math.min(1, k * 1.5), transform: `translate(${(1 - k) * (40 + i * 24)}px, ${(1 - k) * 18}px)`, filter: k < 1 ? `blur(${(1 - k) * 12}px)` : undefined }}>
            {word}
          </span>
        );
      })}
    </div>
  );
};

const Night = ({ t, y }: { t: number; y: number }) => {
  const x = 50 + 9 * Math.sin(t * 0.9);
  return (
    <AbsoluteFill style={{ background: `radial-gradient(85% 62% at ${x}% ${y}%, #d9fff4 0%, #6fdcc6 26%, rgba(20,140,170,0.75) 52%, transparent 82%), radial-gradient(130% 120% at ${x}% ${y}%, #2f63e6 0%, #1c3cb4 42%, #0a1350 70%, transparent 96%), #03061a` }} />
  );
};

const agents: Record<Agent, { name: string; line: string; ground: string; tint: string; deep: string }> = {
  scout: { name: "Scout", line: "plans the change for you", ground: "#c4ecd4", tint: "#e9763a", deep: "#8fd6b0" },
  "blind-spots": { name: "Blind Spots", line: "finds the code you don’t know yet", ground: "#dccbfb", tint: "#8a45c9", deep: "#b897f0" },
  backpack: { name: "Backpack", line: "takes your code to any AI chat", ground: "#ffdd8a", tint: "#0f7f86", deep: "#f7bd3e" },
};

// ── The app window ───────────────────────────────────────────────────────

const VIEW = { left: 100, top: 196, width: 1720, height: 824 };
/** Left edge of the map in the app. */
const MAP = 716;
/** Where to centre the camera so the agent’s panel starts at the window’s left edge. */
const panel = (zoom: number) => 256 + VIEW.width / 2 / zoom;

type Shot = [time: number, name: string];
const current = (t: number, shots: Shot[]) => shots.filter(([time]) => t >= time).slice(-2);

const Layer = ({ t, shots, clip }: { t: number; shots: Shot[]; clip?: string }) => (
  <>
    {current(t, shots).map(([time, name], i, both) =>
      i === 0 && both.length === 2 && t > time + 9 ? null : (
        <Img key={name} src={staticFile(`ui/${name}.jpg`)} style={{ ...at(0, 0, 1600, 900), clipPath: clip, opacity: i === both.length - 1 && both.length === 2 ? ramp(t, time, shots.length > 12 && name.includes("type") ? 0.001 : 0.14) : 1 }} />
      ),
    )}
  </>
);

/** camera: [time, x, y, zoom], the point of the app held at the centre of the window.
    cursor: [time, x, y], in the app's own pixels, so it stays on what it points at. */
const Window = ({ t, on, shots, map, camera, cursor, clicks }: { t: number; on: number; shots: Shot[]; map?: Shot[]; camera: [number, number, number, number][]; cursor: [number, number, number][]; clicks: number[] }) => {
  if (t < on) return null;
  const k = ramp(t, on, 0.7);
  const zoom = track(t, camera, 3);
  // Never show past the edge of the app.
  const inside = (want: number, size: number, full: number) => Math.min(full - size / zoom / 2, Math.max(size / zoom / 2, want));
  const x = inside(track(t, camera, 1), VIEW.width, 1600);
  const y = inside(track(t, camera, 2), VIEW.height, 900);
  const show = cursor.length ? ramp(t, cursor[0][0], 0.2) * (1 - ramp(t, cursor[cursor.length - 1][0], 0.2)) : 0;
  const click = clicks.find((c) => t >= c && t < c + 0.5);
  const since = click === undefined ? 1 : t - click;
  const ring = ramp(since, 0, 0.45, Easing.out(Easing.cubic));
  const px = cursor.length ? track(t, cursor, 1) : 0;
  const py = cursor.length ? track(t, cursor, 2) : 0;
  return (
    <div style={{ ...at(VIEW.left, VIEW.top, VIEW.width, VIEW.height), borderRadius: 30, overflow: "hidden", background: "#fff", boxShadow: "0 0 0 1px rgba(11,16,38,0.08), 0 50px 90px -40px rgba(11,16,38,0.45)", opacity: Math.min(1, k * 2), transform: `translateY(${(1 - k) * 260}px)` }}>
      <div style={{ ...at(0, 0, 1600, 900), transformOrigin: "0 0", transform: `translate(${VIEW.width / 2 - x * zoom}px, ${VIEW.height / 2 - y * zoom}px) scale(${zoom})` }}>
        <Layer t={t} shots={shots} />
        {map && <Layer t={t} shots={map} clip={`inset(0 0 0 ${MAP}px)`} />}
        {ring < 1 && <div style={{ ...at(px - 34 * ring, py - 34 * ring, 68 * ring, 68 * ring), borderRadius: 999, border: `${2.5 * (1 - ring) + 0.5}px solid #0a8f86`, boxSizing: "border-box", opacity: 1 - ring }} />}
        {show > 0 && (
          <div style={{ ...at(px, py), transform: `scale(${(2.1 / zoom) * (since < 0.14 ? 0.84 : 1)})`, transformOrigin: "0 0", opacity: show }}>
            <Cursor x={0} y={0} press={0} opacity={1} />
          </div>
        )}
      </div>
    </div>
  );
};

/** One agent: a title card, then the mascot steps up to the corner and the app rises. */
const Chapter = ({ agent, t, captions, children }: { agent: Agent; t: number; captions: [number, string][]; children: ReactNode }) => {
  const { name, line, ground, tint, deep } = agents[agent];
  const up = ramp(t, 2.15, 0.7, TRAVEL);
  const arrive = pop(t, 0.3, 0.6);
  const size = mix(440, 128, up);
  return (
    <AbsoluteFill style={{ background: `radial-gradient(90% 90% at 88% 108%, ${deep} 0%, transparent 70%), ${ground}` }}>
      <Creature name={agent} size={size} style={{ position: "absolute", left: mix(210, 104, up), top: mix(320, 40, up) + hop(t, mix(20, 7, up)), transform: `scale(${mix(0.3, 1, arrive)}) rotate(${(1 - arrive) * -24}deg)`, opacity: Math.min(1, arrive * 3) }} />
      <Words t={t} from={0.45} to={2.3} size={190} tint={tint} style={{ ...at(730, 372) }}>{name}</Words>
      <Words t={t} from={0.85} to={2.3} size={66} tint={tint} style={{ ...at(738, 604) }}>{line}</Words>
      {captions.map(([from, text], i) => (
        <Words key={text} t={t} from={from} to={captions[i + 1]?.[0] ?? 99} size={72} tint={tint} style={at(258, 66)}>{text}</Words>
      ))}
      {children}
    </AbsoluteFill>
  );
};

// ── The chapters ─────────────────────────────────────────────────────────

const TASK = 26;
const RUN = 16;
const two = (n: number) => String(n).padStart(2, "0");
const typing: Shot[] = Array.from({ length: TASK + 1 }, (_, i) => [i ? 3.55 + i * 0.05 : 0, `scout-type-${two(i)}`]);
const working: Shot[] = Array.from({ length: RUN + 1 }, (_, i) => [5.62 + i * 0.13, `scout-run-${two(i)}`]);

const Scout = ({ t }: { t: number }) => (
  <Chapter agent="scout" t={t} captions={[[2.6, "Describe the task"], [5.7, "Scout reads the code"], [8, "You get the files to change"], [10.3, "Plus what could break, and tests to add"]]}>
    <Window
      t={t}
      on={2.3}
      shots={[...typing, ...working, [8, "scout-done-0"], [10.25, "scout-done-1"]]}
      camera={[[2.3, 800, 383, 1.075], [2.9, 800, 383, 1.075], [3.5, panel(2.1), 205, 2.1], [5.6, panel(2.1), 225, 2.1], [6.3, panel(1.9), 600, 1.9], [7.9, panel(1.9), 630, 1.9], [8.7, panel(1.28), 560, 1.28], [10.1, panel(1.3), 565, 1.3], [10.8, panel(2), 420, 2], [13, panel(2.04), 440, 2.04]]}
      cursor={[[4.75, 760, 420], [5.35, 505, 308], [5.9, 512, 314]]}
      clicks={[5.5]}
    />
  </Chapter>
);

const Spots = ({ t }: { t: number }) => (
  <Chapter agent="blind-spots" t={t} captions={[[2.6, "See what matters"], [6, "Answer one question"], [10, "Two right answers turn a file green"]]}>
    <Window
      t={t}
      on={2.3}
      shots={[[0, "spots-0"], [3.62, "spots-red"], [5.9, "spots-ask"], [8.05, "spots-ok"]]}
      map={[[0, "spots-0"], [3.62, "spots-red"], [5.9, "spots-ask"], [10.5, "spots-ok"]]}
      camera={[[2.3, 800, 383, 1.075], [3.6, 800, 383, 1.075], [4.4, 1134, 450, 2.06], [5.7, 1134, 450, 2.1], [6.4, panel(2.1), 330, 2.1], [9.7, panel(2.14), 340, 2.14], [10.4, 1134, 450, 2.06], [13, 1134, 450, 2.14]]}
      cursor={[[2.7, 640, 420], [3.35, 345, 188], [3.9, 350, 196], [6.7, 640, 520], [7.7, SPOT[0], SPOT[1]], [8.5, SPOT[0] + 6, SPOT[1] + 8]]}
      clicks={[3.5, 8]}
    />
  </Chapter>
);
/** The right answer's button. */
const SPOT = [470, 366];

const Pack = ({ t }: { t: number }) => (
  <Chapter agent="backpack" t={t} captions={[[2.6, "Choose a size"], [5.6, "Your repository, packed into one text"], [8.5, "Copy it into ChatGPT, Claude or Gemini"]]}>
    <Window
      t={t}
      on={2.3}
      shots={[[0, "pack-0"], [5.05, "pack-busy"], [5.6, "pack-done"], [9.05, "pack-copied"]]}
      camera={[[2.3, 800, 383, 1.075], [2.9, 800, 383, 1.075], [3.6, panel(2), 230, 2], [5.3, panel(2), 240, 2], [6.1, panel(1.7), 520, 1.7], [7.9, panel(1.74), 530, 1.74], [8.5, panel(2.05), 480, 2.05], [12, panel(2.1), 480, 2.1]]}
      cursor={[[3.2, 820, 420], [3.95, 520, 188], [4.3, 520, 188], [4.85, 308, 325], [5.5, 312, 330], [8.2, 420, 560], [8.8, 335, 474], [10.2, 338, 480]]}
      clicks={[4.1, 5, 9]}
    />
  </Chapter>
);

// ── Opening and ending ───────────────────────────────────────────────────

const trio: Agent[] = ["scout", "blind-spots", "backpack"];

/** Three tiles in a row; `on` is when each one lands. */
const Trio = ({ t, on, top, words, size = 420 }: { t: number; on: (i: number) => number; top: number; words: string[]; size?: number }) => (
  <>
    {trio.map((agent, i) => {
      const k = pop(t, on(i));
      const { ground, deep } = agents[agent];
      return (
        <div key={agent} style={{ ...at(960 - size * 1.5 - 60 + i * (size + 60), top, size), opacity: Math.min(1, k * 2.5), transform: `translateY(${(1 - k) * 180}px) scale(${mix(0.6, 1, k)})` }}>
          <div style={{ height: size, borderRadius: size * 0.2, display: "grid", placeItems: "center", background: `radial-gradient(90% 90% at 80% 105%, ${deep}, transparent 75%), ${ground}` }}>
            <Creature name={agent} size={size * 0.76} style={{ transform: `translateY(${hop(t + i * 0.17, 12)}px)` }} />
          </div>
          <div style={{ marginTop: 26, textAlign: "center", fontSize: 50, letterSpacing: "-0.03em", color: "#fff", whiteSpace: "nowrap" }}>{words[i]}</div>
        </div>
      );
    })}
  </>
);

const centred = (top: number): CSSProperties => ({ ...at(0, top, 1920), justifyContent: "center" });

const Opening = ({ t }: { t: number }) => (
  <>
    <Night t={t} y={mix(135, 118, ramp(t, 0, 6, Easing.linear))} />
    <Words t={t} from={0.15} to={2} size={150} ink="#fff" tint="#7fb2ff" style={centred(450)}>New to a codebase?</Words>
    <Words t={t} from={2} to={6.8} size={104} ink="#fff" tint="#7fb2ff" style={centred(130)}>Three agents can help</Words>
    <Trio t={t} on={(i) => 2.5 + i * 0.5} top={360} words={trio.map((a) => agents[a].name)} />
  </>
);

const Logo = ({ t, on }: { t: number; on: number }) => {
  const [left, top, k] = [448, 289, 1000 / 1983];
  const mark = pop(t, on, 0.6);
  const size = 328 * k;
  return (
    <>
      <Mark size={size} fill="#fff" style={{ ...at(left + 345 * k - size * 0.6125, top + 385 * k - size / 2), opacity: Math.min(1, mark * 2), transform: `scale(${mark})` }} />
      {letters.map(([x, y, w, h], i) => {
        const go = ramp(t, on + 0.2 + i * 0.05, 0.45);
        return <Img key={i} src={require(`./letters/${i}.png`) as string} style={{ ...at(left + x * k + (1 - go) * 70, top + y * k, w * k, h * k), opacity: go }} />;
      })}
    </>
  );
};

const Ending = ({ t }: { t: number }) => {
  const line = ramp(t, 4.9, 0.5);
  return (
    <>
      <Night t={t} y={mix(150, 116, ramp(t, 0, 5, TRAVEL))} />
      {t < 4.1 && (
        <div style={{ position: "absolute", inset: 0, opacity: 1 - ramp(t, 3.75, 0.3), transform: `scale(${mix(1, 0.82, ramp(t, 3.75, 0.35, Easing.in(Easing.quad)))})` }}>
          <Trio t={t} on={(i) => 0.5 + i * 0.5} top={250} words={["Plan the change", "Know the code", "Take it anywhere"]} size={440} />
        </div>
      )}
      <Logo t={t} on={4} />
      <div style={{ ...at(0, 628, 1920), textAlign: "center", fontSize: 58, letterSpacing: "-0.025em", color: "#fff", opacity: line, transform: `translateY(${(1 - line) * 20}px)` }}>repohawk.app</div>
    </>
  );
};

// ── The film ─────────────────────────────────────────────────────────────

const scenes: { start: number; from: [number, number]; Scene: (p: { t: number }) => ReactNode }[] = [
  { start: 0, from: [960, 540], Scene: Opening },
  { start: 6, from: [480, 570], Scene: Scout },
  { start: 18.5, from: [168, 104], Scene: Spots },
  { start: 30.5, from: [168, 104], Scene: Pack },
  { start: 41, from: [168, 104], Scene: Ending },
];

/** Each scene opens as a circle out of the last mascot's place. */
export const AgentsFilm = () => {
  const now = useCurrentFrame() / AGENTS_FPS;
  return (
    <AbsoluteFill style={{ background: "#03061a", color: INK, fontFamily: SANS, overflow: "hidden", lineHeight: 1.3 }}>
      {scenes.map(({ start, from: [x, y], Scene }, i) => {
        const t = now - start;
        const next = scenes[i + 1]?.start ?? 999;
        if (t < 0 || now > next + 0.7) return null;
        const r = ramp(t, 0, 0.7, Easing.inOut(Easing.quad)) * 2250;
        return (
          <AbsoluteFill key={start} style={{ clipPath: i && r < 2250 ? `circle(${r}px at ${x}px ${y}px)` : undefined }}>
            <Scene t={t} />
          </AbsoluteFill>
        );
      })}
    </AbsoluteFill>
  );
};
