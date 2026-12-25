import { useCurrentFrame } from "remotion";
import { Card, Cursor, MONO, Proof, Swap, TRAVEL, Tick, at, mix, mixColor, pressAt, ramp, rise, useTheme } from "./kit";

// One question about a box you only partly understand. The right answer moves
// up, the line that proves it opens below, and the box turns green.

const options = ["0", "None", "100", "It raises an error"];
const RIGHT = 2;

const HOVER = 62;
const CLICK = 72;
const MOVE = 84;
const PROOF = 92;
const GREEN = 136;
const LEAVE = 266;

export const BlindSpots = () => {
  const c = useTheme();
  const f = useCurrentFrame();

  const back = ramp(f, LEAVE, 16, TRAVEL);
  const chosen = ramp(f, CLICK + 2, 8) * (1 - back);
  const moved = ramp(f, MOVE, 22, TRAVEL) * (1 - ramp(f, LEAVE + 3, 18, TRAVEL));
  const green = ramp(f, GREEN, 14) * (1 - back);
  const travel = ramp(f, 34, 30, TRAVEL);

  const boxes = [
    { name: "Auth", color: c.green, label: "Understood" },
    { name: "App", color: mixColor(c.amber, c.green, green), label: <Swap t={green} from="Partly understood" to="Understood" /> },
    { name: "Main", color: c.red, label: "Not shown yet" },
  ];

  return (
    <>
      <svg width={560} height={520} style={at(0, 0)}>
        <path d="M182 71H203M357 71H378" stroke={c.link} strokeWidth={2} />
      </svg>
      {boxes.map(({ name, color, label }, i) => (
        <div key={name} style={{ ...at(28 + i * 175, 28, 154, 86), borderRadius: 8, background: c.surface, boxShadow: `inset 0 0 0 1.5px ${color}` }}>
          <div style={{ ...at(0, 0, 154, 86), borderRadius: 8, background: color, opacity: 0.1 }} />
          <div style={{ ...at(16, 13), fontSize: 21, lineHeight: "30px" }}>{name}</div>
          <div style={{ position: "absolute", right: 16, top: 23, width: 10, height: 10, borderRadius: 9999, background: color }} />
          <div style={{ ...at(16, 45), fontSize: 15, lineHeight: "26px", color: c.body, letterSpacing: "-0.01em", whiteSpace: "nowrap" }}>{label}</div>
        </div>
      ))}

      <Card style={at(28, 132, 504, 360)}>
        <div style={{ ...at(22, 18), fontFamily: MONO, fontSize: 16, lineHeight: "24px", color: c.quiet }}>app/models.py</div>
        <div style={{ ...at(22, 48, 460), fontSize: 21, lineHeight: "28px", letterSpacing: "-0.01em" }}>
          A background job cannot be found in Redis. What does get_progress() return?
        </div>

        {options.map((option, i) => {
          const right = i === RIGHT;
          const hover = right ? ramp(f, HOVER, 5) * (1 - chosen) * (1 - back) * (1 - ramp(f, CLICK + 8, 1)) : 0;
          return (
            <div
              key={option}
              style={{
                ...at(22, right ? mix(122 + i * 54, 122, moved) : 122 + i * 54, 460, 46),
                zIndex: right ? 1 : 0,
                opacity: right ? 1 : 1 - ramp(moved, 0, 0.5, (t) => t),
                boxSizing: "border-box",
                padding: "0 18px",
                borderRadius: 9999,
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                fontSize: 19,
                background: mixColor(mixColor(c.surface, c.wash, hover), c.brand, right ? chosen : 0),
                color: mixColor(c.ink, c.onBrand, right ? chosen : 0),
                boxShadow: `inset 0 0 0 1px ${mixColor(c.line, c.brand, right ? chosen : 0)}`,
                transform: `scale(${right ? 1 - 0.015 * pressAt(f, CLICK) : 1})`,
              }}
            >
              {option}
              {right && (
                <span style={{ display: "flex", alignItems: "center", gap: 8, opacity: chosen }}>
                  Correct
                  <Tick size={18} color={c.onBrand} t={ramp(f, CLICK + 6, 12)} />
                </span>
              )}
            </div>
          );
        })}

        <div style={{ opacity: 1 - ramp(f, LEAVE, 8) }}>
          <div style={{ ...at(22, 184, 460, 108), ...rise(ramp(f, PROOF, 18), 14), borderRadius: 12, background: c.wash, boxSizing: "border-box", padding: "12px 18px", fontFamily: MONO, whiteSpace: "pre" }}>
            <div style={{ fontSize: 16, lineHeight: "26px", color: c.body }}>Line 356</div>
            <div style={{ fontSize: 17, lineHeight: "28px" }}>
              {"return job.meta.get('progress', 0)\n    if job is not None "}
              <Proof t={ramp(f, PROOF + 18, 16)}>else 100</Proof>
            </div>
          </div>
          <div style={{ ...at(22, 308, 460), ...rise(ramp(f, GREEN, 16), 8), fontSize: 18, lineHeight: "28px", color: c.body }}>
            Two right answers, so this file turns green.
          </div>
        </div>
      </Card>

      <Cursor x={mix(470, 300, travel)} y={mix(470, 378, travel)} press={pressAt(f, CLICK)} opacity={ramp(f, 34, 8) * (1 - ramp(f, 80, 10))} />
    </>
  );
};
