import { useCurrentFrame } from "remotion";
import {
  Activity,
  ChevronDown,
  Compass,
  Database,
  Eye,
  FileCode2,
  FileText,
  Folder,
  FolderGit2,
  ListTodo,
  Mail,
  Map,
  PackageCheck,
  PanelRightClose,
  Plus,
  Search,
  TerminalSquare,
  Workflow,
  type LucideIcon,
} from "lucide-react";
import { Cursor, FileLink, Ghost, Link, MONO, OpenFile, Swap, TRAVEL, at, mix, mixColor, oldOut, pressAt, ramp, rise, route, useApp } from "./kit";
import { ANALYZE, CANVAS, CLICK, ASK, Dots, FOCUS, HOVER, Intake, OPEN, PANEL, PICK, REACH, RESET, SEND } from "./Walkthrough";
import { QaAgent, Tabs, Wordmark, pointerAt } from "./Panel";

// The product from start to finish: an address goes in, the analysis runs, the
// diagram is drawn, a link leads to the line of code behind it, and the QA Agent
// answers a question.

const SIDE = 216;
const BAR = 56;

const menu: { title: string; items: { name: string; icon: LucideIcon; sub?: boolean; needsRepo?: boolean }[] }[] = [
  {
    title: "Overview",
    items: [
      { name: "My Repositories", icon: FolderGit2 },
      { name: "Dashboard", icon: FolderGit2, sub: true },
      { name: "New Repo", icon: Plus, sub: true },
      { name: "Global Search", icon: Search },
    ],
  },
  {
    title: "Analysis Context",
    items: [
      { name: "Architecture Canvas", icon: Map, needsRepo: true },
      { name: "Source Files", icon: FileCode2, needsRepo: true },
      { name: "Dependencies", icon: PackageCheck, needsRepo: true },
      { name: "Pipeline Logs", icon: TerminalSquare, needsRepo: true },
    ],
  },
  {
    title: "AI Tools",
    items: [
      { name: "Scout a Task", icon: Compass, needsRepo: true },
      { name: "Blind Spots", icon: Eye, needsRepo: true },
      { name: "Generate README", icon: FileText, needsRepo: true },
    ],
  },
  { title: "System & AI", items: [{ name: "Observability", icon: Activity }] },
];

const W = 168;
const H = 76;
const SHEET = 368;

type Box = { x: "app" | "parts" | "data"; mid: number; name: string; sub: string; icon: LucideIcon; code?: boolean };

// In the order they land.
const boxes: Record<string, Box> = {
  app: { x: "app", mid: 124, name: "App", sub: "__init__.py", icon: Folder, code: true },
  errors: { x: "parts", mid: 124, name: "Errors", sub: "app/errors", icon: Folder, code: true },
  auth: { x: "parts", mid: 286, name: "Auth", sub: "app/auth", icon: Folder, code: true },
  main: { x: "parts", mid: 448, name: "Main", sub: "app/main", icon: Folder, code: true },
  api: { x: "parts", mid: 610, name: "Api", sub: "app/api", icon: Folder, code: true },
  database: { x: "data", mid: 367, name: "Database", sub: "SQLite default", icon: Database },
  redis: { x: "app", mid: 286, name: "Redis", sub: "Task queue", icon: ListTodo },
  email: { x: "app", mid: 448, name: "Email", sub: "SMTP server", icon: Mail },
  search: { x: "app", mid: 610, name: "Elasticsearch", sub: "Post search", icon: Search },
};

type Points = [number, number][];

/** The columns, and the links between them. They close up as the panel opens. */
const layout = (open: number) => {
  const col = { app: mix(322, 246, open), parts: mix(624, 446, open), data: mix(926, 646, open) };
  const out = col.app + W;
  const fork = (out + col.parts) / 2;
  const join = (col.parts + W + col.data) / 2;
  const side = col.app - mix(24, 14, open);
  const toPart = (y: number): Points => [
    [out, 124],
    [fork, 124],
    [fork, y],
    [col.parts, y],
  ];
  const toData = (y: number): Points => [
    [col.parts + W, y],
    [join, y],
    [join, 367],
    [col.data, 367],
  ];
  const toStore = (y: number): Points => [
    [col.app, 124],
    [side, 124],
    [side, y],
    [col.app, y],
  ];
  const links: Points[] = [
    [
      [out, 124],
      [col.parts, 124],
    ],
    ...[286, 448, 610].map(toPart),
    [
      [out, 124],
      [fork, 124],
      [fork, 367],
      [col.data, 367],
    ],
    ...[286, 448, 610].map(toData),
    toStore(448),
    toStore(610),
  ];
  const redisLink: Points = [
    [col.app + W / 2, 162],
    [col.app + W / 2, 248],
  ];
  return { col, links, redisLink };
};

// app/__init__.py, lines 40 to 44. Long lines are wrapped, as an editor would.
const source: [number, ...string[]][] = [
  [40, "    babel.init_app(app, locale_selector=get_locale)"],
  [41, "    app.elasticsearch = Elasticsearch(", "      [app.config['ELASTICSEARCH_URL']]) \\"],
  [42, "        if app.config['ELASTICSEARCH_URL'] else None"],
  [43, "    app.redis = Redis.from_url(app.config['REDIS_URL'])"],
  [44, "    app.task_queue = rq.Queue('microblog-tasks',", "      connection=app.redis)"],
];

export const Diagram = () => {
  const c = useApp();
  const f = useCurrentFrame();

  const away = 1 - ramp(f, RESET, 10);
  const canvas = ramp(f, CANVAS, 10) * away;
  const inRepo = ramp(f, ANALYZE + 10, 14) * (1 - ramp(f, RESET + 4, 12));
  const picked = ramp(f, CLICK + 2, 12);
  const panel = ramp(f, PANEL, 20) * (1 - ramp(f, RESET, 12, TRAVEL));
  const { col, links, redisLink } = layout(ramp(f, PANEL, 20, TRAVEL));
  const shut = 1 - ramp(f, ASK + 2, 7);
  const file = ramp(f, OPEN + 6, 22);
  const dim = mix(1, c.dimmed, picked);
  const covered = ramp(f, OPEN + 14, 8) * (1 - ramp(f, ASK + 8, 8));

  const later = f > CANVAS;
  const pointer = later
    ? pointerAt(
        f,
        [640, 610],
        [
          [CLICK - 32, 28, 392, 302],
          [OPEN - 26, 22, 1010, 360],
          [ASK - 26, 22, 1118, 30],
          [HOVER - 22, 22, 1092, 384],
          [PICK + 6, 20, 1170, 622],
        ],
      )
    : pointerAt(
        f,
        [960, 610],
        [
          [REACH, 22, 860, 380],
          [ANALYZE - 24, 20, 744, 458],
        ],
      );
  const seen = later ? ramp(f, CLICK - 32, 8) * (1 - ramp(f, SEND + 10, 10)) : ramp(f, REACH, 8) * (1 - ramp(f, ANALYZE + 14, 10));

  return (
    <>
      <Dots />

      {canvas > 0 && (
        <div style={{ position: "absolute", inset: 0, opacity: canvas }}>
          <svg width={1200} height={680} style={at(0, 0)}>
            {[...links, redisLink].map((points, i) => (
              <path key={i} d={route(points)} fill="none" stroke={c.ghost} strokeWidth={1.5} />
            ))}
            {links.map((points, i) => (
              <Link key={i} points={points} color={c.link} width={1.75} t={ramp(f, CANVAS + 20 + i * 4, 26, TRAVEL)} opacity={dim} />
            ))}
            <Link points={redisLink} color={mixColor(c.link, c.brand, picked)} width={1.75 + picked} t={ramp(f, CANVAS + 52, 20, TRAVEL)} />
          </svg>

          {Object.entries(boxes).map(([id, { x, mid, name, sub, icon: Icon, code }], order) => {
            const inT = ramp(f, CANVAS + 4 + order * 5, 16);
            const chosen = id === "redis" ? picked : 0;
            const tint = code ? c.brand : c.green;
            return (
              <div key={id} style={{ ...at(col[x], mid - H / 2, W, H), borderRadius: 12, background: c.panel, opacity: mid > 418 ? 1 - covered : 1 }}>
                <div style={{ opacity: id === "redis" || id === "app" ? 1 : dim }}>
                  <div style={{ ...at(0, 0, W, H), borderRadius: 12, background: c.panel, boxShadow: `inset 0 0 0 1px ${c.line}` }}>
                    <Ghost width={34} height={34} style={{ ...at(10, 21), opacity: oldOut(inT) }} />
                    <Ghost width={84} style={{ ...at(54, 33), opacity: oldOut(inT) }} />
                  </div>
                  <div
                    style={{
                      ...at(0, 0, W, H),
                      ...rise(inT, 12),
                      borderRadius: 12,
                      background: c.surface,
                      boxShadow: `inset 0 0 0 ${1 + chosen}px ${mixColor(c.edge, c.brand, chosen)}, ${c.shadow}`,
                    }}
                  >
                    <span style={{ ...at(10, 21, 34, 34), borderRadius: 8, background: mixColor(c.surface, tint, 0.13) }}>
                      <Icon size={18} strokeWidth={1.6} color={tint} style={at(8, 8)} />
                    </span>
                    <span style={{ ...at(52, 14), fontSize: 18, lineHeight: "24px", letterSpacing: "-0.01em" }}>{name}</span>
                    <span style={{ ...at(52, 39), fontSize: code ? 14 : 15, lineHeight: "22px", color: c.quiet, fontFamily: code ? MONO : undefined, whiteSpace: "nowrap" }}>{sub}</span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <Intake x={(1200 + SIDE) / 2} y={(680 + BAR) / 2} width={560} />

      <OpenFile
        lines={source}
        marked={43}
        size={15}
        row={26}
        found={ramp(f, OPEN + 24, 14)}
        style={{
          ...at(232, 418, 584, 244),
          boxShadow: `inset 0 0 0 1px ${c.edge}, ${c.shadow}`,
          opacity: ramp(f, OPEN + 6, 7) * shut,
          transform: `translate(${mix(56, 0, file)}px, ${mix(20, 0, file)}px) scale(${mix(0.95, 1, file)})`,
          transformOrigin: "100% 30%",
        }}
      />

      <div
        style={{
          ...at(SIDE, 0, 1200 - SIDE, BAR),
          boxSizing: "border-box",
          padding: "0 24px",
          display: "flex",
          alignItems: "center",
          gap: 16,
          background: c.surface,
          borderBottom: `1px solid ${c.line}`,
        }}
      >
        <span style={{ display: "flex", alignItems: "center", gap: 12, fontSize: 18 }}>
          <Workflow size={20} strokeWidth={1.6} color={c.green} />
          <Swap t={inRepo} from="New Repo" to="microblog" />
        </span>
        <span style={{ fontSize: 16, color: c.quiet, opacity: ramp(f, CANVAS + 74, 12) * away }}>9 components, 11 relationships</span>
      </div>

      <div
        style={{
          ...at(1200 - SHEET, 0, SHEET, 680),
          background: c.side,
          boxShadow: `-1px 0 0 ${c.sideLine}, -16px 0 32px -20px rgba(20,24,60,0.22)`,
          transform: `translateX(${(1 - panel) * (SHEET + 40)}px)`,
        }}
      >
        <Tabs width={SHEET} size={15} />
        <span
          style={{
            ...at(-14, 64, 28, 28),
            borderRadius: 9999,
            display: "grid",
            placeItems: "center",
            background: c.side,
            boxShadow: `inset 0 0 0 1px ${c.sideLine}, 0 2px 6px rgba(0,0,0,0.1)`,
            color: c.body,
          }}
        >
          <PanelRightClose size={15} strokeWidth={1.8} />
        </span>
        <div style={{ ...at(24, BAR + 20, SHEET - 48), opacity: 1 - ramp(f, ASK + 2, 6) }}>
          <div style={{ height: 72, display: "flex", alignItems: "center", gap: 14, padding: "0 14px", borderRadius: 12, boxShadow: `inset 0 0 0 1px ${c.edge}` }}>
            <span style={{ width: 42, height: 42, borderRadius: 12, background: mixColor(c.surface, c.green, 0.13), display: "grid", placeItems: "center" }}>
              <ListTodo size={22} strokeWidth={1.6} color={c.green} />
            </span>
            <span>
              <span style={{ display: "block", fontSize: 21, lineHeight: "26px", letterSpacing: "-0.01em" }}>Redis</span>
              <span style={{ display: "block", fontSize: 15, lineHeight: "20px", color: c.quiet }}>Task queue</span>
            </span>
          </div>
          <div style={{ marginTop: 24, fontSize: 15, color: c.quiet }}>Layer</div>
          <div style={{ marginTop: 2, fontSize: 17 }}>Data Storage</div>
          <div style={{ height: 1, margin: "22px 0", background: c.line }} />
          <div style={{ fontSize: 15, color: c.quiet }}>Connections</div>
          <div style={{ marginTop: 6, fontSize: 22, lineHeight: "30px", letterSpacing: "-0.02em" }}>App uses Redis</div>
          <FileLink size={16} style={{ marginTop: 10, height: 44, padding: "0 12px", borderRadius: 8, background: c.wash, transform: `scale(${1 - 0.02 * pressAt(f, OPEN)})` }} />
        </div>
        {f > ASK && (
          <div style={at(0, BAR)}>
            <QaAgent width={SHEET} height={680 - BAR} />
          </div>
        )}
      </div>

      <div style={{ ...at(0, 0, SIDE, 680), boxSizing: "border-box", background: c.surface, borderRight: `1px solid ${c.line}` }}>
        <div
          style={{
            height: BAR,
            boxSizing: "border-box",
            display: "flex",
            alignItems: "center",
            gap: 10,
            padding: "0 20px",
            borderBottom: `1px solid ${c.line}`,
            fontSize: 21,
            letterSpacing: "-0.02em",
          }}
        >
          <Wordmark size={25} />
        </div>
        {menu.map(({ title, items }) => (
          <div key={title} style={{ padding: "14px 10px 0" }}>
            <div style={{ padding: "0 10px", fontSize: 14, lineHeight: "24px", color: c.quiet }}>{title}</div>
            {items.map(({ name, icon: Icon, sub, needsRepo }) => {
              const active = name === "New Repo" ? 1 - inRepo : name === "Architecture Canvas" ? inRepo : 0;
              return (
                <div
                  key={name}
                  style={{
                    position: "relative",
                    height: 33,
                    marginLeft: sub ? 16 : 0,
                    padding: "0 10px",
                    display: "flex",
                    alignItems: "center",
                    gap: 10,
                    fontSize: 15,
                    whiteSpace: "nowrap",
                    color: mixColor(c.body, c.brand, active),
                    opacity: needsRepo ? mix(0.5, 1, inRepo) : 1,
                  }}
                >
                  <span style={{ position: "absolute", inset: 0, borderRadius: 8, background: c.wash, opacity: active }} />
                  <Icon size={sub ? 15 : 17} strokeWidth={1.6} style={{ position: "relative", flex: "none" }} />
                  <span style={{ position: "relative" }}>{name}</span>
                  {name === "My Repositories" && <ChevronDown size={14} strokeWidth={1.6} style={{ marginLeft: "auto" }} />}
                </div>
              );
            })}
          </div>
        ))}
      </div>

      <Cursor {...pointer} press={Math.max(...[FOCUS, ANALYZE, CLICK, OPEN, ASK, PICK, SEND].map((at) => pressAt(f, at)))} opacity={seen} />
    </>
  );
};
