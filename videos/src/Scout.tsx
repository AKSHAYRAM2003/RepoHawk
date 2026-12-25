import { interpolate, useCurrentFrame } from "remotion";
import { Card, Cursor, Ghost, MONO, Swap, TRAVEL, Tick, at, mix, mixColor, newIn, oldOut, pressAt, ramp, rise, useTheme } from "./kit";

// A task is typed and started. Scout ticks off its plan, naming the file behind
// each step, then the same rows become the change plan: the file moves up to
// lead the row and the reason takes its place.

const TASK = "Add rate limiting to login";

const rows = [
  { step: "Find the login route", file: "app/auth/routes.py", why: "Refuse repeated failed logins" },
  { step: "See how extensions are set up", file: "app/__init__.py", why: "Set up the limiter at startup" },
  { step: "Find where settings live", file: "config.py", why: "Keep the limit in one setting" },
  { step: "Check what is installed", file: "requirements.txt", why: "Add Flask-Limiter" },
];

const notes = [
  { label: "Could break", text: "People who share one address" },
  { label: "Test to add", text: "A sixth failed login is refused" },
];

const TYPE = 12;
const CLICK = 66;
const PLAN = 74;
const TICK = [104, 126, 148, 170];
const BRIEF = 194;
const LEAVE = 356;

export const Scout = () => {
  const c = useTheme();
  const f = useCurrentFrame();

  const typed = Math.floor(interpolate(f, [TYPE, TYPE + 34], [0, TASK.length], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }));
  const out = (i: number) => 1 - ramp(f, LEAVE + i * 2, 14);
  const ready = ramp(f, TYPE + 20, 8);
  const busy = ramp(f, CLICK + 3, 12);
  const done = ramp(f, BRIEF + 30, 14);
  const head = ramp(f, PLAN, 14) * out(4);
  const travel = ramp(f, 38, 26, TRAVEL);
  const field = out(5);

  const filled = 1 - busy * field;

  return (
    <>
      <Card style={at(28, 28, 504, 76)}>
        <div style={{ ...at(22, 0, 340, 76), display: "flex", alignItems: "center", fontSize: 20, whiteSpace: "nowrap" }}>
          <span style={{ position: "absolute", color: c.quiet, opacity: typed ? oldOut(field) : 1 }}>Describe a task</span>
          <span style={{ opacity: newIn(field) }}>{TASK.slice(0, typed)}</span>
          <span style={{ width: 2, height: 24, marginLeft: 1, background: c.brand, opacity: f >= TYPE && f < CLICK && (typed < TASK.length || f % 30 < 15) ? 1 : 0 }} />
        </div>
        <div
          style={{
            ...at(364, 16, 124, 44),
            transform: `scale(${1 - 0.05 * pressAt(f, CLICK)})`,
            opacity: 0.45 + 0.55 * ready * field,
            borderRadius: 9999,
            display: "grid",
            placeItems: "center",
            fontSize: 17,
            background: mixColor(c.surface, c.brand, filled),
            color: mixColor(c.ink, c.onBrand, filled),
            boxShadow: `inset 0 0 0 1px ${mixColor(c.line, c.brand, filled)}`,
          }}
        >
          <Swap t={busy * field} align="center" from="Start Scout" to={<Swap t={done} align="center" from="Stop" to="Copy" />} />
        </div>
      </Card>

      <Card style={at(28, 120, 504, 296)}>
        <div style={{ ...at(22, 12, 460), display: "flex", justifyContent: "space-between", lineHeight: "32px", fontSize: 18, color: c.quiet, opacity: newIn(head) }}>
          <Swap t={ramp(f, BRIEF, 16)} from="Plan" to="Change plan" />
          <Swap t={ramp(f, BRIEF, 16)} from="Investigating" to="No files edited" align="end" />
        </div>
        <div style={{ ...at(22, 22), opacity: oldOut(head) }}>
          <Ghost width={64} height={11} />
        </div>
        {rows.map(({ step, file, why }, i) => {
          const y = 50 + i * 60;
          const here = ramp(f, PLAN + i * 3, 14) * out(3 - i);
          const ticked = ramp(f, TICK[i], 10);
          const turn = ramp(f, BRIEF + i * 4, 22, TRAVEL);
          return (
            <div key={file} style={at(0, y, 504, 60)}>
              <div style={{ ...at(22, 0), opacity: oldOut(here) }}>
                <Ghost width={22} height={22} style={at(0, 4)} />
                <Ghost width={[190, 236, 204, 178][i]} height={11} style={at(38, 12)} />
                <Ghost width={[150, 128, 92, 140][i]} height={9} style={at(38, 34)} />
              </div>
              <div style={{ opacity: newIn(here) }}>
                <div style={{ ...at(22, 5, 22, 22), borderRadius: 9999, boxShadow: `inset 0 0 0 1.5px ${c.line}`, background: mixColor(c.surface, c.brand, ticked), display: "grid", placeItems: "center" }}>
                  <Tick size={13} color={c.onBrand} t={ticked} width={1.75} />
                </div>
                <div style={{ ...at(60, 3), fontSize: 19, lineHeight: "26px", opacity: Math.max(0, 1 - turn * 4) }}>{step}</div>
                <div
                  style={{
                    ...at(60, mix(27, 3, turn)),
                    fontFamily: MONO,
                    fontSize: 16,
                    lineHeight: "26px",
                    transform: `scale(${mix(1, 18 / 16, turn)})`,
                    transformOrigin: "0 50%",
                    color: mixColor(c.quiet, c.ink, turn),
                    opacity: ramp(f, TICK[i] - 12, 10),
                  }}
                >
                  {file}
                </div>
                <div style={{ ...at(60, 27), fontSize: 17, lineHeight: "24px", color: c.body, opacity: Math.max(0, turn * 2.5 - 1.5) }}>{why}</div>
              </div>
            </div>
          );
        })}
      </Card>

      {notes.map(({ label, text }, i) => {
        const t = ramp(f, BRIEF + 34 + i * 8, 16) * out(1 - i);
        return (
          <div key={label} style={at(50, 430 + i * 34, 460, 28)}>
            <div style={{ opacity: oldOut(t) }}>
              <Ghost width={92} height={10} style={at(0, 9)} />
              <Ghost width={[214, 238][i]} height={10} style={at(122, 9)} />
            </div>
            <div style={{ ...rise(newIn(t), 8), fontSize: 18, lineHeight: "28px" }}>
              <span style={{ ...at(0, 0), color: c.quiet }}>{label}</span>
              <span style={at(122, 0)}>{text}</span>
            </div>
          </div>
        );
      })}

      <Cursor x={mix(330, 498, travel)} y={mix(190, 76, travel)} press={pressAt(f, CLICK)} opacity={ramp(f, 38, 8) * (1 - ramp(f, 100, 14))} />
    </>
  );
};
