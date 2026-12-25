import { useCurrentFrame } from "remotion";
import { Cursor, FileLink, Ghost, Link, MONO, OpenFile, Swap, TRAVEL, at, mix, mixColor, oldOut, pressAt, ramp, rise, route, useApp } from "./kit";
import { ANALYZE, CANVAS, CLICK, ASK, Dots, FOCUS, HOVER, Intake, OPEN, PANEL, PICK, REACH, RESET, SEND } from "./Walkthrough";
import { QaAgent, Tabs, Wordmark, pointerAt } from "./Panel";

// The phone version of Diagram.tsx: no sidebar, five boxes, larger type, the same
// beats. The panel is a sheet that comes up from below and the diagram closes up for it.

const BAR = 56;

const boxes = [
  { id: "app", x: 24, row: 0, w: 512, name: "App", sub: "app/__init__.py", code: true },
  { id: "auth", x: 24, row: 1, w: 154, name: "Auth" },
  { id: "main", x: 203, row: 1, w: 154, name: "Main" },
  { id: "database", x: 24, row: 2, w: 333, name: "Database", sub: "SQLite default" },
  { id: "redis", x: 382, row: 2, w: 154, name: "Redis" },
];

const links = [
  { x: 101, row: 0 },
  { x: 280, row: 0 },
  { x: 101, row: 1 },
  { x: 280, row: 1 },
];

// app/__init__.py, lines 42 to 44. Long lines are wrapped, as an editor would.
const source: [number, ...string[]][] = [
  [42, "        if app.config['ELASTICSEARCH_URL']", "          else None"],
  [43, "    app.redis = Redis.from_url(", "      app.config['REDIS_URL'])"],
  [44, "    app.task_queue = rq.Queue(", "      'microblog-tasks',"],
];

export const DiagramCompact = () => {
  const c = useApp();
  const f = useCurrentFrame();

  const away = 1 - ramp(f, RESET, 10);
  const canvas = ramp(f, CANVAS, 10) * away;
  const inRepo = ramp(f, ANALYZE + 10, 14) * (1 - ramp(f, RESET + 4, 12));
  const picked = ramp(f, CLICK + 2, 12);
  const sheet = ramp(f, PANEL, 22, TRAVEL);
  const file = ramp(f, OPEN + 6, 26, TRAVEL);
  const qa = ramp(f, ASK + 2, 22, TRAVEL);
  const dim = mix(1, c.dimmed, picked);

  // Three layouts: the diagram alone, with the details below it, with the file open.
  const fit = (alone: number, details: number, opened: number) => mix(mix(alone, details, sheet), opened, file);
  const H = fit(88, 62, 46);
  const top = (row: number) => fit(96 + row * 150, 72 + row * 82, 70 + row * 62);
  const between = (x: number, from: number, to: number): [number, number][] => [
    [x, top(from) + H],
    [x, top(to)],
  ];

  const later = f > CANVAS;
  const pointer = later
    ? pointerAt(
        f,
        [300, 500],
        [
          [CLICK - 32, 28, 492, 448],
          [OPEN - 26, 22, 250, 474],
          [OPEN + 10, 22, 500, 500],
          [ASK - 26, 22, 440, 288],
          [HOVER - 22, 22, 440, 300],
          [PICK + 6, 20, 516, 470],
        ],
      )
    : pointerAt(
        f,
        [440, 500],
        [
          [REACH, 22, 430, 300],
          [ANALYZE - 24, 20, 330, 378],
        ],
      );
  const seen = later ? ramp(f, CLICK - 32, 8) * (1 - ramp(f, SEND + 10, 10)) : ramp(f, REACH, 8) * (1 - ramp(f, ANALYZE + 14, 10));

  return (
    <>
      <Dots />

      {canvas > 0 && qa < 1 && (
        <div style={{ position: "absolute", inset: 0, opacity: canvas }}>
          <svg width={560} height={520} style={at(0, 0)}>
            {[...links.map(({ x, row }) => between(x, row, row + 1)), between(459, 0, 2)].map((points, i) => (
              <path key={i} d={route(points)} stroke={c.ghost} strokeWidth={2} />
            ))}
            {links.map(({ x, row }, i) => (
              <Link key={i} points={between(x, row, row + 1)} color={c.link} width={2} t={ramp(f, CANVAS + 24 + i * 8, 18, TRAVEL)} opacity={dim} />
            ))}
            <Link points={between(459, 0, 2)} color={mixColor(c.link, c.brand, picked)} width={2 + picked} t={ramp(f, CANVAS + 50, 20, TRAVEL)} />
          </svg>

          {boxes.map(({ id, x, row, w, name, sub, code }, i) => {
            const inT = ramp(f, CANVAS + 4 + i * 8, 16);
            const chosen = id === "redis" ? picked : 0;
            return (
              <div key={id} style={{ ...at(x, top(row), w, H), borderRadius: 12, background: c.panel }}>
                <div style={{ opacity: id === "redis" || id === "app" ? 1 : dim }}>
                  <div style={{ ...at(0, 0, w, H), borderRadius: 12, background: c.panel, boxShadow: `inset 0 0 0 1px ${c.line}` }}>
                    <Ghost width={76} height={12} style={{ ...at(20, H / 2 - 6), opacity: oldOut(inT) }} />
                  </div>
                  <div
                    style={{
                      ...at(0, 0, w, H),
                      ...rise(inT),
                      boxSizing: "border-box",
                      padding: "0 20px",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      borderRadius: 12,
                      background: c.surface,
                      boxShadow: `inset 0 0 0 ${1 + chosen}px ${mixColor(c.edge, c.brand, chosen)}, ${c.shadow}`,
                    }}
                  >
                    <span style={{ fontSize: 23, letterSpacing: "-0.01em" }}>{name}</span>
                    <span style={{ fontSize: code ? 17 : 18, color: c.quiet, fontFamily: code ? MONO : undefined }}>{sub}</span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <Intake x={280} y={(520 + BAR) / 2} width={512} compact />

      <div
        style={{
          ...at(0, 0, 560, BAR),
          boxSizing: "border-box",
          padding: "0 24px",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          background: c.surface,
          borderBottom: `1px solid ${c.line}`,
        }}
      >
        <Wordmark size={26} />
        <span style={{ fontSize: 18, color: c.quiet }}>
          <Swap t={inRepo} from="New Repo" to="microblog" align="end" />
        </span>
      </div>

      {sheet > 0 && f < RESET + 14 && (
        <div
          style={{
            ...at(0, mix(fit(540, 318, 254), 0, qa) + 540 * ramp(f, RESET, 14, TRAVEL), 560, 520),
            borderRadius: `${16 * (1 - qa)}px ${16 * (1 - qa)}px 0 0`,
            background: c.side,
            boxShadow: `0 0 0 1px ${c.sideLine}, 0 -16px 32px -16px rgba(20,24,60,0.25)`,
          }}
        >
          <Tabs width={560} size={18} />
          <div style={{ ...at(24, 70, 512), opacity: 1 - ramp(f, OPEN + 24, 8) }}>
            <div style={{ fontSize: 27, lineHeight: "36px", letterSpacing: "-0.02em" }}>App uses Redis</div>
            <FileLink size={18} style={{ marginTop: 8, height: 62, padding: "0 20px", borderRadius: 12, background: c.wash, transform: `scale(${1 - 0.015 * pressAt(f, OPEN)})` }} />
          </div>
          <OpenFile
            lines={source}
            marked={43}
            size={17}
            row={28}
            found={ramp(f, OPEN + 28, 14)}
            style={{ ...at(24, mix(290, 68, file), 512, 260), opacity: 1 - ramp(f, ASK + 2, 6), boxShadow: `inset 0 0 0 1px ${c.edge}, ${c.shadow}` }}
          />
          {f > ASK && (
            <div style={at(0, 56)}>
              <QaAgent width={560} height={464} compact />
            </div>
          )}
        </div>
      )}

      <Cursor {...pointer} press={Math.max(...[FOCUS, ANALYZE, CLICK, OPEN, ASK, PICK, SEND].map((at) => pressAt(f, at)))} opacity={seen} />
    </>
  );
};
