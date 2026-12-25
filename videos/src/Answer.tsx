import { Fragment } from "react";
import { Bot } from "lucide-react";
import { useCurrentFrame } from "remotion";
import { MONO, mix, mixColor, ramp, rise, useApp } from "./kit";
import { ANSWER, ANSWERED, QUESTION, SEND } from "./Walkthrough";

// The chat after a question is sent: the question, what the agent looked at, and the
// answer as it streams in. Follows MessageBubble in QAChatPanel.tsx.

const steps = ["Searched the code for “database”", "Read config.py", "Read app/__init__.py", "Read requirements.txt"];

// True for microblog at a975ef6. *bold*, `code`.
const answer = [
  "One SQL database, plus Redis and Elasticsearch:",
  "- *SQLite* by default, in `app.db` `config.py:13`",
  "- *PostgreSQL* if `DATABASE_URL` points to it `config.py:11` `requirements.txt:37`",
  "- *Redis* for the task queue `app/__init__.py:43`",
  "- *Elasticsearch* for optional search `app/__init__.py:41`",
];
const lines = answer.map((line) => ({
  bullet: line.startsWith("- "),
  parts: line
    .replace("- ", "")
    .split(/(\*[^*]+\*|`[^`]+`)/)
    .filter(Boolean),
}));
const sizeOf = (parts: string[]) => parts.join("").length;
const total = lines.reduce((sum, { parts }) => sum + sizeOf(parts), 0);

export const Answer = ({ text, compact }: { text: number; compact?: boolean }) => {
  const c = useApp();
  const f = useCurrentFrame();
  const shown = Math.round(total * ramp(f, ANSWER, ANSWERED - ANSWER, (t) => t));
  const row = compact ? 25 : 23;
  let start = 0;

  return (
    <div style={{ fontSize: text, lineHeight: `${row}px`, color: c.body }}>
      <div style={{ ...rise(ramp(f, SEND + 4, 8), 8), display: "flex", justifyContent: "flex-end" }}>
        <span
          style={{
            padding: compact ? "4px 14px" : "7px 14px",
            borderRadius: "13px 13px 4px 13px",
            color: c.ink,
            background: mixColor(c.side, c.brand, 0.2),
            boxShadow: `inset 0 0 0 1px ${mixColor(c.side, c.brand, 0.36)}`,
          }}
        >
          {QUESTION}
        </span>
      </div>

      <div style={{ ...rise(ramp(f, SEND + 10, 8), 8), marginTop: compact ? 0 : 6 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8, fontSize: text - (compact ? 0 : 1), fontWeight: 600 }}>
          <span
            style={{
              width: 24,
              height: 24,
              borderRadius: 8,
              display: "grid",
              placeItems: "center",
              background: mixColor(c.side, c.brand, 0.18),
              boxShadow: `inset 0 0 0 1px ${mixColor(c.side, c.brand, 0.32)}`,
            }}
          >
            <Bot size={15} strokeWidth={1.8} color={c.brand} />
          </span>
          RepoHawk
        </div>
        <div style={{ marginTop: compact ? 4 : 6, padding: compact ? "6px 14px" : "10px 14px", borderRadius: "4px 13px 13px 13px", background: c.bubble, boxShadow: `inset 0 0 0 1px ${c.line}` }}>
          <div style={{ fontSize: text - (compact ? 0 : 1), lineHeight: "21px", color: c.quiet }}>
            {steps.map(
              (step, i) =>
                f >= SEND + 14 + i * 11 && (
                  <div key={step} style={{ opacity: ramp(f, SEND + 14 + i * 11, 6) }}>
                    {step}
                  </div>
                ),
            )}
          </div>
          {f < ANSWER && (
            <div style={{ display: "flex", gap: 5, height: row, alignItems: "center" }}>
              {[0, 1, 2].map((i) => (
                <span key={i} style={{ width: 7, height: 7, borderRadius: 9999, background: c.brand, opacity: mix(0.3, 1, (1 + Math.sin(f / 4 - i)) / 2) }} />
              ))}
            </div>
          )}
          {lines.map(({ bullet, parts }, i) => {
            const from = start;
            start += sizeOf(parts);
            if (f < ANSWER || shown <= from) return null;
            let left = shown - from;
            return (
              <div key={i} style={{ position: "relative", marginTop: compact ? 3 : 6, paddingLeft: bullet ? 18 : 0 }}>
                {bullet && <span style={{ position: "absolute", left: 0, color: c.brand }}>▸</span>}
                {parts.map((part, k) => {
                  const mark = part[0] === "*" || part[0] === "`" ? part[0] : "";
                  const word = mark ? part.slice(1, -1) : part;
                  const visible = Math.max(0, Math.min(word.length, left));
                  left -= part.length;
                  if (mark === "`")
                    return (
                      <span
                        key={k}
                        style={{
                          padding: "1px 5px",
                          borderRadius: 4,
                          fontFamily: MONO,
                          fontSize: text - (compact ? 0 : 1),
                          color: c.brand,
                          background: mixColor(c.bubble, c.brand, 0.13),
                          whiteSpace: "nowrap",
                          opacity: visible ? 1 : 0,
                        }}
                      >
                        {word}
                      </span>
                    );
                  return (
                    <Fragment key={k}>
                      <span style={mark ? { color: c.ink, fontWeight: 600 } : undefined}>{word.slice(0, visible)}</span>
                      <span style={{ opacity: 0 }}>{word.slice(visible)}</span>
                    </Fragment>
                  );
                })}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
