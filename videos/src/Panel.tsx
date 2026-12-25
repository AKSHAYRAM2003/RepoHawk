import type { CSSProperties } from "react";
import { ArrowUp, ChevronRight, History, LayoutTemplate, MessageSquare, Plus, Sparkles, Square } from "lucide-react";
import { useCurrentFrame } from "remotion";
import { SANS, SERIF, TRAVEL, at, mix, mixColor, pressAt, ramp, rise, useApp } from "./kit";
import { Answer } from "./Answer";
import { ANSWERED, ASK, HOVER, Logo, PICK, QUESTION, SEND } from "./Walkthrough";

// The dashboard's right panel: its two tabs, and the QA Agent before and after a question.
// Follows PropertiesPanel.tsx and QAChatPanel.tsx in the app.

const questions = [
  "What is the main entry point?",
  "Explain the core services layer",
  QUESTION,
  "How does authentication work?",
  "What external APIs are integrated?",
  "Describe the overall tech stack",
];

export const Wordmark = ({ size, style }: { size: number; style?: CSSProperties }) => (
  <span style={{ display: "flex", alignItems: "center", gap: size * 0.2, fontFamily: SERIF, fontWeight: 800, fontSize: size, lineHeight: 1.2, letterSpacing: "-0.02em", ...style }}>
    <Logo size={size * 1.05} />
    RepoHawk
  </span>
);

export const Tabs = ({ width, size }: { width: number; size: number }) => {
  const c = useApp();
  const f = useCurrentFrame();
  const qa = ramp(f, ASK + 2, 14, TRAVEL);
  const tab = (width - 32) / 2;
  return (
    <div style={{ position: "relative", height: 56, boxSizing: "border-box", padding: "8px 12px", borderBottom: `1px solid ${c.sideLine}` }}>
      <div style={{ position: "relative", height: 39, borderRadius: 12, background: c.chip, fontSize: size, fontWeight: 600 }}>
        <div style={{ ...at(4 + qa * tab, 4, tab, 31), borderRadius: 8, background: c.tab, boxShadow: "0 1px 3px rgba(0,0,0,0.14)" }} />
        {[
          { name: "Properties", icon: LayoutTemplate, on: 1 - qa },
          { name: "QA Agent", icon: MessageSquare, on: qa },
        ].map(({ name, icon: Icon, on }, i) => (
          <span
            key={name}
            style={{
              ...at(4 + i * tab, 4, tab, 31),
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              gap: 8,
              color: mixColor(c.body, c.ink, on),
              transform: `scale(${1 - 0.03 * (i ? pressAt(f, ASK) : 0)})`,
            }}
          >
            <Icon size={size + 1} strokeWidth={1.8} />
            {name}
            {i === 0 && <span style={{ width: 6, height: 6, borderRadius: 9999, background: c.brand }} />}
          </span>
        ))}
      </div>
    </div>
  );
};

export const QaAgent = ({ width, height, compact }: { width: number; height: number; compact?: boolean }) => {
  const c = useApp();
  const f = useCurrentFrame();
  const pad = compact ? 24 : 12;
  const text = compact ? 17 : 15;
  const arrive = (delay: number) => rise(ramp(f, ASK + 8 + delay, 14), 8);
  const empty = 1 - ramp(f, SEND + 1, 5);
  const written = f >= PICK + 3 && f < SEND + 2;
  const busy = f >= SEND + 2 && f < ANSWERED;
  const logo = compact ? 40 : 58;
  const heading = compact ? 74 : 106;
  const chips = compact ? 154 : 214;
  const chip = compact ? 33 : 38;
  const gap = compact ? 4 : 7;

  return (
    <div style={{ position: "relative", width, height, overflow: "hidden", color: c.body, fontSize: text }}>
      <div style={{ ...at(compact ? pad : 24, compact ? 6 : 9, width - (compact ? pad * 2 : 38), 30), ...arrive(0), display: "flex", alignItems: "center", gap: 16 }}>
        <span
          style={{
            display: "flex",
            alignItems: "center",
            gap: 7,
            height: 28,
            padding: "0 12px",
            marginRight: "auto",
            borderRadius: 9999,
            fontSize: text - 1,
            fontWeight: 600,
            color: c.free,
            background: mixColor(c.side, "#10b981", 0.12),
            boxShadow: `inset 0 0 0 1px ${mixColor(c.side, "#10b981", 0.35)}`,
          }}
        >
          <Sparkles size={text} strokeWidth={1.8} />
          Unlimited Free Chat
        </span>
        <Plus size={21} strokeWidth={1.8} />
        <History size={20} strokeWidth={1.8} />
      </div>

      {empty > 0 && (
        <div style={{ opacity: empty }}>
          <div style={{ ...at(0, logo, width), ...arrive(3), display: "flex", justifyContent: "center" }}>
            <Wordmark size={compact ? 27 : 30} style={{ color: c.ink }} />
          </div>
          <div style={{ ...at(0, heading, width), ...arrive(6), textAlign: "center" }}>
            <div style={{ fontSize: text + 2, lineHeight: "26px", fontWeight: 600, color: c.ink }}>Ask about the codebase</div>
            <div style={{ width: compact ? 440 : 280, margin: "2px auto 0", lineHeight: "22px" }}>RepoHawk searches the indexed source code and gives you grounded, cited answers.</div>
          </div>

          {questions.map((question, i) => {
            const over = i === 2 ? ramp(f, HOVER, 8) : 0;
            return (
              <div
                key={question}
                style={{
                  ...at(pad + 2, chips + i * (chip + gap), width - pad * 2 - 4, chip),
                  ...arrive(14 + i * 5),
                  scale: String(1 - 0.02 * (i === 2 ? pressAt(f, PICK) : 0)),
                  boxSizing: "border-box",
                  padding: "0 14px",
                  display: "flex",
                  alignItems: "center",
                  gap: 10,
                  borderRadius: 12,
                  whiteSpace: "nowrap",
                  background: mixColor(c.chip, mixColor(c.side, c.brand, 0.14), over),
                  boxShadow: `inset 0 0 0 1px ${mixColor(c.sideLine, c.brand, over * 0.6)}`,
                  color: mixColor(c.body, c.brand, over),
                }}
              >
                <ChevronRight size={15} strokeWidth={2} color={c.brand} style={{ flex: "none" }} />
                {question}
              </div>
            );
          })}
        </div>
      )}

      {f > SEND && (
        <div style={at(pad, compact ? 40 : 48, width - pad * 2)}>
          <Answer text={text} compact={compact} />
        </div>
      )}

      <div style={{ ...at(0, height - (compact ? 82 : 130), width, 130), background: c.composer, borderTop: `1px solid ${c.sideLine}`, opacity: ramp(f, ASK + 8, 10) }}>
        <div style={{ ...at(pad, compact ? 7 : 12, width - pad * 2, compact ? 44 : 78), borderRadius: 12, background: c.field, boxShadow: `inset 0 0 0 1px ${c.sideLine}` }}>
          <span style={{ ...at(14, compact ? 11 : 10), lineHeight: "22px", color: written ? c.ink : c.quiet }}>{written ? QUESTION : "Ask about the architecture…"}</span>
          <span
            style={{
              position: "absolute",
              right: 8,
              bottom: 8,
              width: 28,
              height: 28,
              borderRadius: 8,
              display: "grid",
              placeItems: "center",
              background: busy ? "#e11d48" : written ? c.brand : c.chip,
              color: busy ? "#ffffff" : written ? c.onBrand : c.body,
              transform: `scale(${1 - 0.08 * pressAt(f, SEND)})`,
            }}
          >
            {busy ? <Square size={11} fill="currentColor" /> : <ArrowUp size={16} strokeWidth={2.2} />}
          </span>
        </div>
        <div style={{ ...at(0, compact ? 54 : 99, width), fontFamily: SANS, fontSize: text - (compact ? 0 : 1), lineHeight: "20px", textAlign: "center", whiteSpace: "nowrap" }}>
          ↵ send · ⇧↵ new line · click pills to highlight canvas
        </div>
      </div>
    </div>
  );
};

/** Where the pointer is after a list of moves, each [first frame, frames, x, y]. */
export const pointerAt = (f: number, from: [number, number], moves: [number, number, number, number][]) =>
  moves.reduce(
    (p, [start, length, x, y]) => {
      const t = ramp(f, start, length, TRAVEL);
      return { x: mix(p.x, x, t), y: mix(p.y, y, t) };
    },
    { x: from[0], y: from[1] },
  );
