import { createContext, useContext, type CSSProperties, type ReactNode } from "react";
import { AbsoluteFill, Easing, interpolate, interpolateColors, staticFile } from "remotion";
import { FileCode2 } from "lucide-react";
import { loadFont } from "@remotion/fonts";

loadFont({ family: "FK Grotesk", url: staticFile("fk-grotesk.ttf") });
loadFont({ family: "Geist Mono", url: staticFile("geist-mono.woff2") });

loadFont({ family: "PP Editorial", url: staticFile("pp-editorial.ttf") });

export const SERIF = "PP Editorial";
export const SANS = "FK Grotesk";
export const MONO = "Geist Mono";

// ── Theme ────────────────────────────────────────────────────────────────

const light = {
  panel: "#f9f8f6",
  surface: "#ffffff",
  wash: "#f2ede5",
  ink: "#0a0a0a",
  body: "#545454",
  quiet: "#6f6f6f",
  line: "#d5d9e2",
  link: "#b9bdc8",
  ghost: "#e8e4dd",
  brand: "#4a50c5",
  onBrand: "#ffffff",
  green: "#00b08a",
  amber: "#f59e0b",
  red: "#f43f5e",
  shadow: "0 12px 32px -16px rgba(10,10,10,0.16)",
};

const dark: typeof light = {
  panel: "#1c1b1b",
  surface: "#232222",
  wash: "#2f2e2d",
  ink: "#f1efee",
  body: "#b5b3b2",
  quiet: "#8f8d8c",
  line: "#3d3c3b",
  link: "#5c5a59",
  ghost: "#323130",
  brand: "#bfc2ff",
  onBrand: "#151796",
  green: "#52ddb4",
  amber: "#f5b13d",
  red: "#fb7185",
  shadow: "0 12px 32px -16px rgba(0,0,0,0.5)",
};

// The product walkthrough shows the app itself, so its layers sit further apart.
const app = {
  light: {
    ...light,
    panel: "#f3f5fb",
    wash: "#e9ecf9",
    ink: "#14172a",
    body: "#4a5068",
    quiet: "#646a82",
    line: "#dbe0ee",
    link: "#9da6c4",
    ghost: "#dfe4f1",
    green: "#00806f",
    shadow: "0 1px 2px rgba(30,41,90,0.06), 0 14px 28px -14px rgba(30,41,90,0.22)",
    edge: "#c9d1e6",
    dots: "#d3daeb",
    logo: ["#3a57bb", "#00a195"],
    side: "#f5f5fc",
    bubble: "#ffffff",
    sideLine: "#c8cad8",
    chip: "#e7e8ef",
    tab: "#ffffff",
    composer: "#ededf8",
    field: "#e1e2ec",
    free: "#12875f",
    dimmed: 0.55,
  },
  dark: {
    ...dark,
    panel: "#12131a",
    surface: "#1d1f2a",
    wash: "#2b2f45",
    ink: "#f0f1f7",
    body: "#b7bbcc",
    quiet: "#969bb0",
    line: "#303446",
    link: "#626985",
    ghost: "#2a2d3b",
    green: "#5fd8bb",
    onBrand: "#14172a",
    shadow: "0 1px 2px rgba(0,0,0,0.3), 0 16px 32px -14px rgba(0,0,0,0.65)",
    edge: "#3d425a",
    dots: "#262937",
    logo: ["#b0c4f6", "#5fd8bb"],
    side: "#1d1f2a",
    bubble: "#262936",
    sideLine: "#3d425a",
    chip: "#282b39",
    tab: "#3a3e52",
    composer: "#222430",
    field: "#2b2e3d",
    free: "#34d399",
    dimmed: 0.62,
  },
};
const AppContext = createContext(app.light);
export const useApp = () => useContext(AppContext);

export type Mode = "light" | "dark";
export type Theme = typeof light;

const ThemeContext = createContext(light);
export const useTheme = () => useContext(ThemeContext);

export const Themed = ({ mode, inApp, children }: { mode: Mode; inApp?: boolean; children: ReactNode }) => {
  const c = inApp ? app[mode] : mode === "dark" ? dark : light;
  return (
    <ThemeContext.Provider value={c}>
      <AppContext.Provider value={app[mode]}>
        <AbsoluteFill style={{ background: c.panel, color: c.ink, fontFamily: SANS, fontSize: 17, lineHeight: 1.4 }}>{children}</AbsoluteFill>
      </AppContext.Provider>
    </ThemeContext.Provider>
  );
};

// ── Motion ───────────────────────────────────────────────────────────────

/** Things that move from one place to another. */
export const TRAVEL = Easing.bezier(0.45, 0, 0.1, 1);
/** Things that arrive from nowhere. */
export const ARRIVE = Easing.bezier(0.25, 0.8, 0.25, 1);

/** 0 to 1, starting at `start` and lasting `length` frames. */
export const ramp = (frame: number, start: number, length: number, easing = ARRIVE) =>
  interpolate(frame, [start, start + length], [0, 1], {
    easing,
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

/** Two things trading places at `t`: the old one is nearly gone before the new one shows, so they never smudge. */
export const oldOut = (t: number) => Math.max(0, 1 - t / 0.6);
export const newIn = (t: number) => Math.max(0, (t - 0.4) / 0.6);

export const mix = (from: number, to: number, t: number) => from + (to - from) * t;
export const mixColor = (from: string, to: string, t: number) => interpolateColors(t, [0, 1], [from, to]);

/** Fades and lifts something into place. */
export const rise = (t: number, distance = 10): CSSProperties => ({
  opacity: t,
  transform: `translateY(${(1 - t) * distance}px)`,
});

export const at = (left: number, top: number, width?: number, height?: number): CSSProperties => ({
  position: "absolute",
  left,
  top,
  width,
  height,
});

// ── Parts ────────────────────────────────────────────────────────────────

export const Card = ({ style, children }: { style: CSSProperties; children?: ReactNode }) => {
  const c = useTheme();
  return (
    <div
      style={{
        background: c.surface,
        borderRadius: 16,
        boxShadow: `inset 0 0 0 1px ${c.line}, ${c.shadow}`,
        overflow: "hidden",
        ...style,
      }}
    >
      {children}
    </div>
  );
};

/** The quiet shape that stands in for text that has not arrived. */
export const Ghost = ({ width, height = 10, style }: { width: number; height?: number; style?: CSSProperties }) => (
  <div style={{ ...style, width, height, borderRadius: 9999, background: useTheme().ghost }} />
);

/** Two lines that swap in place: the old one leaves upward as the new one arrives. */
export const Swap = ({ t, from, to, align = "start" }: { t: number; from: ReactNode; to: ReactNode; align?: "start" | "center" | "end" }) => (
  <span style={{ display: "grid", justifyItems: align, whiteSpace: "nowrap" }}>
    <span style={{ gridArea: "1 / 1", ...rise(oldOut(t), -6) }}>{from}</span>
    <span style={{ gridArea: "1 / 1", ...rise(newIn(t), 6) }}>{to}</span>
  </span>
);

export const Tick = ({ size = 18, color, t = 1, width = 2 }: { size?: number; color: string; t?: number; width?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" style={{ display: "block", flex: "none", overflow: "visible" }}>
    {t > 0 && (
      <path d="M4 12.5 9.5 18 20 6.5" stroke={color} strokeWidth={(width * 24) / size} strokeLinecap="round" strokeLinejoin="round" pathLength={1} strokeDasharray="1 1" strokeDashoffset={1 - t} />
    )}
  </svg>
);

/** Right-angled route with softened corners. */
export const route = (points: [number, number][], radius = 12) =>
  points
    .map(([x, y], i) => {
      if (i === 0) return `M${x} ${y}`;
      const next = points[i + 1];
      if (!next) return `L${x} ${y}`;
      const [px, py] = points[i - 1];
      const back = Math.hypot(x - px, y - py);
      const on = Math.hypot(next[0] - x, next[1] - y);
      const r = Math.min(radius, back / 2, on / 2);
      return `L${x + ((px - x) / back) * r} ${y + ((py - y) / back) * r} Q${x} ${y} ${x + ((next[0] - x) / on) * r} ${y + ((next[1] - y) / on) * r}`;
    })
    .join(" ");

/** A link that draws itself from its first point to its last and ends on a dot. */
export const Link = ({ points, t, color, width = 1.5, opacity = 1 }: { points: [number, number][]; t: number; color: string; width?: number; opacity?: number }) => {
  if (t <= 0) return null;
  const [x, y] = points[points.length - 1];
  return (
    <g opacity={opacity}>
      <path d={route(points)} fill="none" stroke={color} strokeWidth={width} pathLength={1} strokeDasharray="1 1" strokeDashoffset={1 - t} />
      <circle cx={x} cy={y} r={(2 + width) * ramp(t, 0.85, 0.15)} fill={color} />
    </g>
  );
};

/**
 * The macOS pointer, from the Stageshow kit (MIT, Copyright (c) 2026 Benji Taylor,
 * https://github.com/benjitaylor/skills). x and y are the tip.
 */
export const Cursor = ({ x, y, press, opacity }: { x: number; y: number; press: number; opacity: number }) => (
  <div style={{ ...at(x, y), opacity, transform: `scale(${1.5 * (1 - 0.1 * press)})`, transformOrigin: "0 0" }}>
    <svg width="24" height="24" viewBox="0 0 32 32" fill="none" style={{ display: "block", marginLeft: -7.5, marginTop: -5.25, filter: "drop-shadow(0 1px 2px rgba(0,0,0,0.3))" }}>
      <g transform="translate(10 7)">
        <path d="m6.148 18.473 1.863-1.003 1.615-.839-2.568-4.816h4.332l-11.379-11.408v16.015l3.316-3.221z" fill="#fff" />
        <path d="m6.431 17 1.765-.941-2.775-5.202h3.604l-8.025-8.043v11.188l2.53-2.442z" fill="#000" />
      </g>
    </svg>
  </div>
);

/** The name of a file that opens when it is clicked. */
export const FileLink = ({ size, style }: { size: number; style: CSSProperties }) => {
  const c = useTheme();
  return (
    <span style={{ display: "flex", alignItems: "center", gap: 10, fontFamily: MONO, fontSize: size, lineHeight: "26px", color: c.brand, whiteSpace: "nowrap", ...style }}>
      <FileCode2 size={size + 3} strokeWidth={1.5} style={{ flex: "none" }} />
      <span style={{ textDecoration: "underline", textDecorationThickness: 1.5, textUnderlineOffset: 5 }}>app/__init__.py</span>
    </span>
  );
};

/** A source file opened in its own window. Each line is its number, then one or more wrapped rows. */
export const OpenFile = ({ lines, marked, size, row, found, style }: { lines: [number, ...string[]][]; marked: number; size: number; row: number; found: number; style: CSSProperties }) => {
  const c = useTheme();
  return (
    <Card style={{ fontFamily: MONO, ...style }}>
      <div
        style={{
          height: 45,
          display: "flex",
          alignItems: "center",
          gap: 10,
          padding: "0 20px",
          fontSize: 16,
          borderBottom: `1px solid ${c.line}`,
          background: c.panel,
          margin: "1px 1px 0",
          borderRadius: "15px 15px 0 0",
        }}
      >
        <FileCode2 size={18} strokeWidth={1.5} color={c.quiet} />
        app/__init__.py
      </div>
      <div style={{ paddingTop: 10, fontSize: size, lineHeight: `${row}px`, whiteSpace: "pre" }}>
        {lines.map(([number, ...rows]) => {
          const on = number === marked ? found : 0;
          return (
            <div key={number} style={{ position: "relative", height: row * rows.length }}>
              <div style={{ position: "absolute", inset: "0 1px", background: c.wash, opacity: on }} />
              <div style={{ ...at(1, 0, 3), bottom: 0, background: c.brand, opacity: on }} />
              <span style={{ ...at(20, 0), color: mixColor(c.quiet, c.brand, on) }}>{number}</span>
              <span style={{ ...at(54, 0), color: number === marked ? c.ink : c.body }}>{rows.join("\n")}</span>
            </div>
          );
        })}
      </div>
    </Card>
  );
};

/** The part of a line of code that proves the point. */
export const Proof = ({ t, children }: { t: number; children: ReactNode }) => {
  const c = useTheme();
  return (
    <span style={{ position: "relative", color: mixColor(c.ink, c.brand, t) }}>
      {children}
      <span style={{ position: "absolute", left: 0, bottom: -3, height: 2, width: `${t * 100}%`, background: c.brand }} />
    </span>
  );
};

/** 0, then 1 while the button is down, then 0. */
export const pressAt = (frame: number, start: number) => ramp(frame, start, 3) * (1 - ramp(frame, start + 4, 7));
