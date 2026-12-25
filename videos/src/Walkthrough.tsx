import { Binary, Cpu, GitBranch, Search, Workflow, type LucideIcon } from "lucide-react";
import { useCurrentFrame } from "remotion";
import { Card, TRAVEL, Tick, at, mix, mixColor, newIn, oldOut, pressAt, ramp, useApp } from "./kit";

// What the two sizes of the product walkthrough share: the beats, the logo, and
// the card that takes the address and then reports the analysis.

export const REACH = 10;
export const FOCUS = 34;
export const TYPE = 44;
export const ANALYZE = 114;
export const STEPS = 140;
export const STEP = 17;
export const CANVAS = 234;
export const CLICK = 322;
export const PANEL = 328;
export const OPEN = 374;
export const ASK = 442;
export const HOVER = 502;
export const PICK = 510;
export const SEND = 538;
export const ANSWER = 596;
export const ANSWERED = 656;
export const RESET = 758;

export const QUESTION = "What databases are used?";

const URL = "https://github.com/miguelgrinberg/microblog";

const steps: { label: string; desc: string; icon: LucideIcon }[] = [
  { label: "Cloning Repository", desc: "Downloading source files from GitHub", icon: GitBranch },
  { label: "AST File Parsing", desc: "Generating syntax trees and extracting functions", icon: Binary },
  { label: "Vector Embeddings", desc: "Indexing code blocks for AI semantic query", icon: Cpu },
  { label: "Generating Layout", desc: "Laying out services and class connections", icon: Workflow },
  { label: "Critique & Refinement", desc: "Verifying diagram clarity and details", icon: Search },
];

export const Logo = ({ size }: { size: number }) => {
  const { logo } = useApp();
  return (
    <svg width={size * 1.225} height={size} viewBox="0 0 49 40" style={{ display: "block", flex: "none" }}>
      <defs>
        <linearGradient id="logo" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor={logo[0]} />
          <stop offset="1" stopColor={logo[1]} />
        </linearGradient>
      </defs>
      <path
        fillRule="evenodd"
        clipRule="evenodd"
        fill="url(#logo)"
        d="M17 0C17.5523 0 18 0.447715 18 1V8.39648C18 8.61918 18.2693 8.7307 18.4268 8.57324L26.4141 0.585938C26.7891 0.210936 27.2978 7.97938e-05 27.8281 0H36.5859C36.8511 4.04019e-05 37.1055 0.105468 37.293 0.292969L40.293 3.29297C40.6834 3.68347 40.6834 4.31653 40.293 4.70703L36.4268 8.57324C36.2693 8.73073 36.3808 8.99997 36.6035 9H44.5859C44.8511 9.00004 45.1055 9.10547 45.293 9.29297L48.293 12.293C48.6834 12.6835 48.6834 13.3165 48.293 13.707L44.3535 17.6465C44.1583 17.8417 44.1583 18.1583 44.3535 18.3535L47.5859 21.5859C48.4914 22.4914 49 23.7195 49 25C49 26.2805 48.4913 27.5086 47.5859 28.4141L36.5859 39.4141C36.2109 39.7891 35.7022 39.9999 35.1719 40H32C31.4477 40 31 39.5523 31 39V31.6035C31 31.3808 30.7307 31.2693 30.5732 31.4268L22.5859 39.4141C22.2109 39.7891 21.7022 39.9999 21.1719 40H12.4141C12.1489 40 11.8945 39.8945 11.707 39.707L8.70703 36.707C8.31661 36.3165 8.31661 35.6835 8.70703 35.293L12.5732 31.4268C12.7307 31.2693 12.6192 31 12.3965 31H4.41406C4.1489 31 3.89453 30.8945 3.70703 30.707L0.707031 27.707C0.316606 27.3165 0.316607 26.6835 0.707031 26.293L4.64648 22.3535C4.8417 22.1583 4.8417 21.8417 4.64648 21.6465L1.41406 18.4141C0.508652 17.5086 0 16.2805 0 15C0 13.7195 0.508651 12.4914 1.41406 11.5859L12.4141 0.585938C12.7891 0.210936 13.2978 8.00463e-05 13.8281 0H17ZM20.0713 9C18.7452 9 17.4728 9.52716 16.5352 10.4648L5.85352 21.1465C5.53861 21.4615 5.76165 21.9999 6.20703 22H20.793C21.2383 22.0001 21.4613 22.5386 21.1465 22.8535L13.8535 30.1465C13.5386 30.4615 13.7616 30.9999 14.207 31H28.9287C30.2548 31 31.5272 30.4728 32.4648 29.5352L43.1465 18.8535C43.4417 18.5583 43.2642 18.0663 42.874 18.0059L42.793 18H28.207C27.7616 18 27.5386 17.4615 27.8535 17.1465L35.1465 9.85352C35.4614 9.53855 35.2384 9.00006 34.793 9H20.0713Z"
      />
    </svg>
  );
};

/** The dotted canvas behind everything. */
export const Dots = () => {
  const c = useApp();
  return <div style={{ position: "absolute", inset: 0, backgroundImage: `radial-gradient(${c.dots} 1.2px, transparent 1.4px)`, backgroundSize: "24px 24px" }} />;
};

/** The address form. When Run RepoHawk is pressed it grows into the list of steps. x and y are its centre. */
export const Intake = ({ x, y, width, compact }: { x: number; y: number; width: number; compact?: boolean }) => {
  const c = useApp();
  const f = useCurrentFrame();

  const swap = ramp(f, ANALYZE + 10, 22, TRAVEL);
  const back = ramp(f, RESET + 6, 14);
  const gone = ramp(f, CANVAS - 8, 12);
  const row = compact ? 52 : 62;
  const pad = compact ? 24 : 32;
  const inner = width - pad * 2;
  const closed = compact ? 270 : 286;
  const height = back > 0 ? closed : mix(closed, (compact ? 104 : 124) + row * 5, swap);
  const show = back > 0 ? back : 1 - gone;
  const form = back > 0 ? 1 : oldOut(swap);
  const progress = steps.reduce((sum, _, i) => sum + ramp(f, STEPS + i * STEP, STEP - 3, TRAVEL) / 5, 0);
  const typed = f < RESET ? URL.slice(0, Math.max(0, Math.floor((f - TYPE) * 0.9))) : "";
  const focus = back > 0 ? 0 : ramp(f, FOCUS + 2, 8);
  const ready = f < RESET ? ramp(f, TYPE + 6, 12) : 0;
  const button = `linear-gradient(100deg, ${c.logo[0]}, ${c.logo[1]})`;

  if (show <= 0) return null;
  return (
    <Card
      style={{
        ...at(x - width / 2, y - height / 2, width, height),
        borderRadius: 16,
        boxShadow: `inset 0 0 0 1px ${c.edge}, ${c.shadow}`,
        opacity: show,
        transform: `scale(${back > 0 ? 1 : 1 - 0.03 * gone})`,
      }}
    >
      <div style={{ ...at(pad, pad - 4, inner), opacity: form }}>
        <div style={{ fontSize: 28, lineHeight: "36px", letterSpacing: "-0.025em" }}>Analyze Codebase</div>
        <div style={{ marginTop: 26, fontSize: compact ? 18 : 16, lineHeight: "24px", color: c.body }}>GitHub Repository URL</div>
        <div
          style={{
            marginTop: 8,
            height: 56,
            boxSizing: "border-box",
            padding: "0 18px",
            display: "flex",
            alignItems: "center",
            borderRadius: 12,
            background: c.panel,
            boxShadow: `inset 0 0 0 ${1 + focus}px ${mixColor(c.edge, c.brand, focus)}`,
            fontSize: compact ? 19 : 18,
            whiteSpace: "nowrap",
            color: typed ? c.ink : c.quiet,
          }}
        >
          {typed || (focus < 0.5 && "https://github.com/organization/project")}
          {focus >= 0.5 && <span style={{ width: 2, height: 24, marginLeft: 1, background: c.brand, opacity: f > ANALYZE || (f > TYPE && f < TYPE + 48) || f % 30 < 18 ? 1 : 0 }} />}
        </div>
        <div
          style={{
            position: "relative",
            marginTop: 20,
            height: 56,
            borderRadius: 9999,
            overflow: "hidden",
            background: c.wash,
            transform: `scale(${1 - 0.02 * pressAt(f, ANALYZE)})`,
            fontSize: 19,
            lineHeight: "56px",
            textAlign: "center",
            color: mixColor(c.quiet, c.onBrand, ready),
          }}
        >
          <div style={{ position: "absolute", inset: 0, background: button, opacity: ready }} />
          <span style={{ position: "relative" }}>Run RepoHawk</span>
        </div>
      </div>

      {back === 0 && swap > 0.4 && (
        <div style={{ ...at(pad, pad - 4, inner), opacity: newIn(swap) }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
            <span style={{ fontSize: compact ? 25 : 28, lineHeight: "36px", letterSpacing: "-0.025em" }}>Mapping Architecture</span>
            <span style={{ fontSize: 18, color: c.quiet }}>microblog</span>
          </div>
          <div style={{ marginTop: 14, height: 6, borderRadius: 9999, background: c.wash, overflow: "hidden" }}>
            <div style={{ height: 6, width: `${progress * 100}%`, borderRadius: 9999, background: button }} />
          </div>
          <div style={{ marginTop: compact ? 10 : 18 }}>
            {steps.map(({ label, desc, icon: Icon }, i) => {
              const on = ramp(f, STEPS + i * STEP - 4, 8);
              const done = ramp(f, STEPS + (i + 1) * STEP - 5, 9);
              return (
                <div key={label} style={{ height: row, display: "flex", alignItems: "center", gap: 16, opacity: mix(0.5, 1, on) }}>
                  <span
                    style={{
                      position: "relative",
                      flex: "none",
                      width: 40,
                      height: 40,
                      borderRadius: 12,
                      background: mixColor(mixColor(c.wash, c.brand, on), c.wash, done),
                    }}
                  >
                    <Icon size={19} strokeWidth={1.6} color={mixColor(c.quiet, c.onBrand, on)} style={{ ...at(10.5, 10.5), opacity: oldOut(done) }} />
                    <span style={at(10, 10)}>
                      <Tick size={20} color={c.green} t={done} width={2.2} />
                    </span>
                  </span>
                  <span style={{ flex: 1 }}>
                    <span style={{ display: "block", fontSize: compact ? 20 : 18, lineHeight: "24px" }}>{label}</span>
                    {!compact && <span style={{ display: "block", fontSize: 15, lineHeight: "20px", color: c.quiet }}>{desc}</span>}
                  </span>
                  <span style={{ fontSize: compact ? 17 : 15, color: c.brand, opacity: on * (1 - done) }}>In progress</span>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </Card>
  );
};
