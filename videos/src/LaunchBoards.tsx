import type { CSSProperties, FC, ReactNode } from "react";
import { FileCode2, Map as MapIcon, MessageSquare } from "lucide-react";
import { AbsoluteFill, Freeze, Img, staticFile, useCurrentFrame } from "remotion";
import { BlindSpots } from "./BlindSpots";
import { Chat } from "./Chat";
import { Diagram } from "./Diagram";
import { Card, Cursor, MONO, SANS, Themed, Tick, at, useApp } from "./kit";
import data from "./launch-boards.json";
import { Scout } from "./Scout";

// The launch film's storyboard. Each board of launch-boards.json is held from its
// beat until the next one. Product shots are the real scenes, frozen.

const FPS = 30;
export const LENGTH = Math.floor(54.848 * FPS);

/** The music runs at 130 beats a minute from its first note at 1.133 s. */
const startOf = ({ at, beat }: { at?: number; beat?: number }) => at ?? 1.133 + (beat! * 60) / 130;

const INK = "#0d0d0d";
const GRADIENT = "linear-gradient(135deg, #3a57bb 0%, #1f73b4 45%, #00a195 100%)";
const DEEP = "radial-gradient(70% 90% at 12% 8%, #5a74e0 0%, transparent 60%), radial-gradient(70% 90% at 92% 96%, #2dc4aa 0%, transparent 62%), linear-gradient(135deg, #2c3f9c, #1b6fae 50%, #00917f)";

// ── The mark, cut along its own gaps ─────────────────────────────────────

const MARK =
  "M17 0C17.5523 0 18 0.447715 18 1V8.39648C18 8.61918 18.2693 8.7307 18.4268 8.57324L26.4141 0.585938C26.7891 0.210936 27.2978 7.97938e-05 27.8281 0H36.5859C36.8511 4.04019e-05 37.1055 0.105468 37.293 0.292969L40.293 3.29297C40.6834 3.68347 40.6834 4.31653 40.293 4.70703L36.4268 8.57324C36.2693 8.73073 36.3808 8.99997 36.6035 9H44.5859C44.8511 9.00004 45.1055 9.10547 45.293 9.29297L48.293 12.293C48.6834 12.6835 48.6834 13.3165 48.293 13.707L44.3535 17.6465C44.1583 17.8417 44.1583 18.1583 44.3535 18.3535L47.5859 21.5859C48.4914 22.4914 49 23.7195 49 25C49 26.2805 48.4913 27.5086 47.5859 28.4141L36.5859 39.4141C36.2109 39.7891 35.7022 39.9999 35.1719 40H32C31.4477 40 31 39.5523 31 39V31.6035C31 31.3808 30.7307 31.2693 30.5732 31.4268L22.5859 39.4141C22.2109 39.7891 21.7022 39.9999 21.1719 40H12.4141C12.1489 40 11.8945 39.8945 11.707 39.707L8.70703 36.707C8.31661 36.3165 8.31661 35.6835 8.70703 35.293L12.5732 31.4268C12.7307 31.2693 12.6192 31 12.3965 31H4.41406C4.1489 31 3.89453 30.8945 3.70703 30.707L0.707031 27.707C0.316606 27.3165 0.316607 26.6835 0.707031 26.293L4.64648 22.3535C4.8417 22.1583 4.8417 21.8417 4.64648 21.6465L1.41406 18.4141C0.508652 17.5086 0 16.2805 0 15C0 13.7195 0.508651 12.4914 1.41406 11.5859L12.4141 0.585938C12.7891 0.210936 13.2978 8.00463e-05 13.8281 0H17ZM20.0713 9C18.7452 9 17.4728 9.52716 16.5352 10.4648L5.85352 21.1465C5.53861 21.4615 5.76165 21.9999 6.20703 22H20.793C21.2383 22.0001 21.4613 22.5386 21.1465 22.8535L13.8535 30.1465C13.5386 30.4615 13.7616 30.9999 14.207 31H28.9287C30.2548 31 31.5272 30.4728 32.4648 29.5352L43.1465 18.8535C43.4417 18.5583 43.2642 18.0663 42.874 18.0059L42.793 18H28.207C27.7616 18 27.5386 17.4615 27.8535 17.1465L35.1465 9.85352C35.4614 9.53855 35.2384 9.00006 34.793 9H20.0713Z";

type Point = [number, number];
const half: Point[][] = [
  [[-1, -1], [18.2, -1], [18.2, 10], [14, 16], [8, 22], [-1, 22]],
  [[18.2, -1], [42, -1], [42, 3], [36.4, 8.85], [35.2, 10], [18.2, 10]],
  [[36.4, 8.9], [50, 8.9], [50, 18], [26, 18], [26, 17], [35.2, 9.9]],
];
// The mark is the same turned upside down, so the other three cuts are too.
const cuts = [...half, ...half.map((cut) => cut.map(([x, y]): Point => [49 - x, 40 - y]))];

type Offset = { x: number; y: number; r?: number; s?: number };
export const Mark = ({ size, fill, apart, style }: { size: number; fill?: string; apart?: Offset[]; style?: CSSProperties }) => (
  <svg width={size * 1.225} height={size} viewBox="0 0 49 40" style={{ overflow: "visible", display: "block", flex: "none", ...style }}>
    <defs>
      <linearGradient id="launch-mark" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="49" y2="40">
        <stop offset="0" stopColor="#3a57bb" />
        <stop offset="1" stopColor="#00a195" />
      </linearGradient>
      {cuts.map((cut, i) => (
        <clipPath id={`cut-${i}`} key={i}>
          <polygon points={cut.join(" ")} />
        </clipPath>
      ))}
    </defs>
    {apart ? (
      cuts.map((cut, i) => {
        const { x, y, r = 0, s = 1 } = apart[i];
        const cx = cut.reduce((sum, p) => sum + p[0], 0) / cut.length;
        const cy = cut.reduce((sum, p) => sum + p[1], 0) / cut.length;
        return (
          <g key={i} transform={`translate(${x} ${y}) rotate(${r} ${cx} ${cy}) translate(${cx * (1 - s)} ${cy * (1 - s)}) scale(${s})`}>
            <path d={MARK} fillRule="evenodd" clipPath={`url(#cut-${i})`} fill={fill ?? "url(#launch-mark)"} />
          </g>
        );
      })
    ) : (
      <path d={MARK} fillRule="evenodd" fill={fill ?? "url(#launch-mark)"} />
    )}
  </svg>
);

/** The real logo file in one colour. */
export const Lockup = ({ width, color = "#fff" }: { width: number; color?: string }) => {
  const mask = `url(${staticFile("logo.png")}) center / 100% 100% no-repeat`;
  return <div style={{ width, height: (width * 793) / 1983, background: color, mask, WebkitMask: mask }} />;
};

// ── Shared pieces ────────────────────────────────────────────────────────

const Air = ({ flip }: { flip?: boolean }) => (
  <AbsoluteFill
    style={{
      background: `radial-gradient(52% 70% at ${flip ? 100 : 0}% 100%, #a9bcf6 0%, transparent 72%), radial-gradient(50% 72% at ${flip ? 0 : 100}% 78%, #9be3d3 0%, transparent 72%), #fbfcff`,
    }}
  />
);

const Middle = ({ children }: { children: ReactNode }) => <AbsoluteFill style={{ display: "grid", placeItems: "center" }}>{children}</AbsoluteFill>;

const Line = ({ y, children, color = INK, size = 72 }: { y: number; children: ReactNode; color?: string; size?: number }) => (
  <div style={{ ...at(0, y, 1920), textAlign: "center", fontFamily: SANS, fontSize: size, lineHeight: 1.15, letterSpacing: "-0.035em", color, whiteSpace: "nowrap" }}>{children}</div>
);

type Shot = { of: FC; f: number; size: [number, number]; scale: number; x: number; y: number; view?: [number, number, number, number] };
/** A product scene, stopped at frame f. view crops it: left, top, width, height in the scene's own pixels. */
const Shot = ({ of: Scene, f, size: [w, h], scale, x, y, view = [0, 0, w, h] }: Shot) => (
  <div style={{ ...at(x, y, view[2] * scale, view[3] * scale), overflow: "hidden", borderRadius: 24, boxShadow: "0 0 0 1px rgba(30,41,90,0.10), 0 50px 100px -40px rgba(30,41,90,0.40)" }}>
    <div style={{ position: "absolute", width: w, height: h, left: -view[0] * scale, top: -view[1] * scale, transform: `scale(${scale})`, transformOrigin: "0 0" }}>
      <Freeze frame={f}>
        <Themed mode="light" inApp>
          <Scene />
        </Themed>
      </Freeze>
    </div>
  </div>
);
const APP: [number, number] = [1200, 680];
const PANEL: [number, number] = [560, 520];

export const Creature = ({ name, size, style }: { name: "scout" | "blind-spots" | "backpack"; size: number; style?: CSSProperties }) => (
  <Img src={staticFile(`${name}.webp`)} style={{ ...style, width: size, height: size }} />
);

const files = ["app/__init__.py", "app/models.py", "app/auth/routes.py", "app/main/routes.py", "config.py", "requirements.txt"];

// Real lines from each file, in the same order (microblog at a975ef6).
const code = [
  "babel.init_app(app, locale_selector=get_locale)\napp.elasticsearch = Elasticsearch([app.config[\n    if app.config['ELASTICSEARCH_URL'] else None\napp.redis = Redis.from_url(app.config['REDIS_\napp.task_queue = rq.Queue('microblog-tasks',",
  "def get_rq_job(self):\n    try:\n        rq_job = rq.job.Job.fetch(self.id, conn\n    except (redis.exceptions.RedisError, rq.\n        return None\n    return rq_job",
  "@bp.route('/login', methods=['GET', 'POST'])\ndef login():\n    if current_user.is_authenticated:\n        return redirect(url_for('main.index'))\n    form = LoginForm()\n    if form.validate_on_submit():",
  "@bp.route('/export_posts')\n@login_required\ndef export_posts():\n    if current_user.get_task_in_progress('ex\n        flash(_('An export task is currently\n    else:",
  "import os\nfrom dotenv import load_dotenv\n\nbasedir = os.path.abspath(os.path.dirname(__f\nload_dotenv(os.path.join(basedir, '.env'))",
  "aiosmtpd==1.4.4.post2\nalembic==1.12.1\natpublic==4.0\nattrs==23.1.0\nBabel==2.13.1\nblinker==1.7.0",
];

const Sheet = ({ i, x, y, w = 300, r = 0, blur = 0, opacity = 1 }: { i: number; x: number; y: number; w?: number; r?: number; blur?: number; opacity?: number }) => {
  const k = w / 300;
  return (
    <div style={{ ...at(x, y, 300, 190), transform: `scale(${k}) rotate(${r}deg)`, transformOrigin: "0 0", background: "#fff", borderRadius: 14, boxShadow: "0 0 0 1px #dbe0ee, 0 24px 44px -20px rgba(30,41,90,0.35)", filter: blur ? `blur(${blur}px)` : undefined, opacity, overflow: "hidden" }}>
      <div style={{ height: 42, display: "flex", alignItems: "center", gap: 9, padding: "0 14px", fontFamily: MONO, fontSize: 15, color: "#4a5068", borderBottom: "1px solid #e6eaf4", background: "#f7f9fe" }}>
        <FileCode2 size={17} strokeWidth={1.6} color="#3a57bb" />
        {files[i % 6]}
      </div>
      <div style={{ padding: "14px 14px", fontFamily: MONO, fontSize: 10.5, lineHeight: "18px", whiteSpace: "pre", color: "#14172a" }}>{code[i % 6]}</div>
    </div>
  );
};

const Pointer = ({ x, y, size = 2 }: { x: number; y: number; size?: number }) => (
  <div style={{ ...at(x, y), transform: `scale(${size})`, transformOrigin: "0 0" }}>
    <Cursor x={0} y={0} press={0} opacity={1} />
  </div>
);

// ── Boards ───────────────────────────────────────────────────────────────

const Slats = () => (
  <AbsoluteFill style={{ background: "#fbfcff", overflow: "hidden" }}>
    <div style={{ ...at(960, 1080), transform: "rotate(45deg)" }}>
      {Array.from({ length: 15 }, (_, i) => {
        const from = Math.abs(i - 7);
        return <div key={i} style={{ ...at((i - 7.5) * 180, -1330 + from * 215, 181, 3200), background: `linear-gradient(180deg, #3a57bb 0, #3f63c4 ${180 + from * 40}px, #1f82b8 ${620 + from * 90}px, #00a195 ${1150 + from * 100}px, #5fd8bb 1900px)` }} />;
      })}
    </div>
  </AbsoluteFill>
);

const Wall = ({ dense }: { dense?: boolean }) => (
  <>
    {Array.from({ length: 30 }, (_, n) => n)
      .filter((n) => dense || n % 2 === 0)
      .map((n) => (n * 7) % 30)
      .map((n) => {
        const w = [300, 210, 400, 250, 340][(n * 3) % 5];
        const x = (n % 6) * 335 - 60 + ((n * 97) % 90);
        const y = Math.floor(n / 6) * 225 - 70 + ((n * 61) % 80);
        return <Sheet key={n} i={n + Math.floor(n / 6)} x={x} y={y} w={w} blur={w === 210 ? 1.5 : 0} opacity={w === 210 ? 0.7 : 1} />;
      })}
  </>
);

const outputs: { name: string; note: string; icon: ReactNode }[] = [
  { name: "Architecture map", note: "How the parts connect", icon: <MapIcon size={36} strokeWidth={1.5} color="#3a57bb" /> },
  { name: "Answers", note: "With the files it read", icon: <MessageSquare size={36} strokeWidth={1.5} color="#00917f" /> },
  { name: "Scout", note: "Plans a change", icon: <Creature name="scout" size={72} /> },
  { name: "Blind Spots", note: "Asks what you know", icon: <Creature name="blind-spots" size={72} /> },
  { name: "Backpack", note: "Packs code for AI chats", icon: <Creature name="backpack" size={72} /> },
];

const Pill = () => (
  <div style={{ display: "flex", alignItems: "center", gap: 34, height: 168, padding: "0 60px 0 48px", borderRadius: 44, background: "#0b0f22", color: "#fff", fontFamily: SANS, fontSize: 56, letterSpacing: "-0.025em", boxShadow: "-60px 50px 120px -10px rgba(58,87,187,0.55), 70px 40px 120px -10px rgba(0,161,149,0.5)" }}>
    <Mark size={72} />
    <span>
      <span style={{ color: "#8e97b8" }}>github.com/</span>miguelgrinberg/microblog
    </span>
    <span style={{ width: 4, height: 66, marginLeft: -26, background: "#5fd8bb" }} />
  </div>
);

const Pack = () => {
  const c = useApp();
  return (
    <Card style={{ ...at(760, 300, 900, 610), borderRadius: 28, fontSize: 30 }}>
      <div style={{ padding: "38px 44px" }}>
        <div style={{ fontSize: 26, color: c.quiet }}>Size in tokens</div>
        <div style={{ display: "flex", gap: 16, marginTop: 16 }}>
          {[["32k", "Quick question"], ["128k", "Most AI chats"], ["200k", "Large context"]].map(([name, use], i) => (
            <div key={name} style={{ flex: 1, padding: "18px 22px", borderRadius: 16, boxShadow: `inset 0 0 0 ${i === 1 ? 3 : 1}px ${i === 1 ? c.brand : c.edge}`, background: i === 1 ? c.wash : c.surface }}>
              {name}
              <div style={{ fontSize: 22, color: c.quiet }}>{use}</div>
            </div>
          ))}
        </div>
        <div style={{ height: 16, margin: "34px 0 22px", borderRadius: 99, background: c.wash }}>
          <div style={{ height: 16, width: "72%", borderRadius: 99, background: GRADIENT }} />
        </div>
        {files.slice(0, 4).map((file) => (
          <div key={file} style={{ display: "flex", alignItems: "center", gap: 18, height: 60, fontFamily: MONO, fontSize: 26 }}>
            <Tick size={26} color={c.green} width={2.5} />
            {file}
          </div>
        ))}
      </div>
    </Card>
  );
};

const boards: Record<string, FC> = {
  "1a": () => (
    <>
      <Air />
      <Sheet i={0} x={250} y={170} w={400} r={-6} />
      <Sheet i={1} x={800} y={90} w={340} r={3} />
      <Sheet i={2} x={1300} y={210} w={420} r={7} />
      <Sheet i={3} x={190} y={650} w={360} r={5} />
      <Sheet i={4} x={790} y={700} w={420} r={-4} />
      <Sheet i={5} x={1400} y={680} w={330} r={-8} />
    </>
  ),
  "1b": () => (
    <>
      <Air />
      {[[330, 250, 0], [900, 130, 1], [1390, 330, 2], [300, 690, 5], [1010, 960, 4], [1400, 760, 3]].map(([x, y, i]) => (
        <div key={i} style={{ ...at(x, y), fontFamily: MONO, fontSize: 24, color: "#646a82", opacity: 0.55 }}>{files[i]}</div>
      ))}
      <Middle>
        <Mark size={250} apart={[{ x: -42, y: -18, r: -28 }, { x: -2, y: -34, r: 14 }, { x: 42, y: -12, r: 30 }, { x: 38, y: 26, r: -20 }, { x: 0, y: 36, r: 16 }, { x: -44, y: 24, r: 24 }]} />
      </Middle>
    </>
  ),
  "1c": () => (
    <>
      <Air />
      <Middle>
        <Mark size={250} />
      </Middle>
    </>
  ),
  "2a": () => (
    <>
      <Slats />
      <Middle>
        <Mark size={250} fill="#fff" />
      </Middle>
    </>
  ),
  "2b": () => (
    <AbsoluteFill style={{ background: DEEP }}>
      <Middle>
        <Lockup width={1180} />
      </Middle>
    </AbsoluteFill>
  ),
  "3a": () => (
    <>
      <Air />
      <Wall />
      <div style={{ ...at(560, 315, 800, 450), borderRadius: 20, background: DEEP, display: "grid", placeItems: "center", boxShadow: "0 60px 120px -30px rgba(30,41,90,0.6)" }}>
        <Lockup width={500} />
      </div>
    </>
  ),
  "3b": () => (
    <>
      <Air />
      <Wall dense />
      <AbsoluteFill style={{ background: "radial-gradient(62% 26% at 50% 50%, rgba(251,252,255,0.98) 55%, transparent 100%)" }} />
      <Line y={488} size={84}>Too many files to read one by one</Line>
    </>
  ),
  "4": () => (
    <>
      <Air />
      <Line y={78}>Put the whole repo in one place</Line>
      <svg width={1920} height={1080} style={at(0, 0)}>
        {[0, 1, 2, 3, 4].map((i) => (
          <g key={i} fill="none" strokeWidth={3}>
            <path d={`M560 ${322 + i * 142} C 700 ${322 + i * 142}, 720 606, 850 606`} stroke="#3a57bb" opacity={0.35} />
            <path d={`M1070 606 C 1200 606, 1220 ${322 + i * 142}, 1340 ${322 + i * 142}`} stroke="#00a195" opacity={0.45} />
          </g>
        ))}
        {[190, 250].map((r) => (
          <circle key={r} cx={960} cy={606} r={r} fill="none" stroke="#fff" strokeWidth={4} />
        ))}
      </svg>
      <div style={{ ...at(820, 466, 280, 280), borderRadius: 999, background: "linear-gradient(135deg,#cfd9fb,#bdeee2)", display: "grid", placeItems: "center" }}>
        <div style={{ width: 168, height: 168, borderRadius: 40, background: "#0b0f22", display: "grid", placeItems: "center" }}>
          <Mark size={84} />
        </div>
      </div>
      {files.slice(0, 5).map((file, i) => (
        <div key={file} style={{ ...at(140, 278 + i * 142, 420, 88), borderRadius: 20, background: "#fff", boxShadow: "0 0 0 1px #dbe0ee, 0 20px 40px -20px rgba(30,41,90,0.3)", display: "flex", alignItems: "center", gap: 18, padding: "0 26px", boxSizing: "border-box", fontFamily: MONO, fontSize: 26 }}>
          <FileCode2 size={32} strokeWidth={1.5} color="#3a57bb" style={{ flex: "none" }} />
          {file}
        </div>
      ))}
      {outputs.map(({ name, note, icon }, i) => (
        <div key={name} style={{ ...at(1340, 268 + i * 142, 460, 108), borderRadius: 22, background: "#fff", boxShadow: "0 0 0 1px #dbe0ee, 0 20px 40px -20px rgba(30,41,90,0.3)", display: "flex", alignItems: "center", gap: 20, padding: "0 22px", boxSizing: "border-box", fontFamily: SANS }}>
          <span style={{ width: 76, display: "grid", placeItems: "center" }}>{icon}</span>
          <span style={{ fontSize: 31, lineHeight: "36px", letterSpacing: "-0.02em" }}>
            {name}
            <span style={{ display: "block", fontSize: 23, lineHeight: "30px", color: "#5d6480", letterSpacing: 0 }}>{note}</span>
          </span>
        </div>
      ))}
    </>
  ),
  "5a": () => (
    <>
      <AbsoluteFill style={{ background: "#fbfcff" }} />
      <Line y={230}>Paste a GitHub link</Line>
      <Middle>
        <Pill />
      </Middle>
      <Pointer x={1490} y={640} size={2.6} />
    </>
  ),
  "5b": () => (
    <>
      <Air flip />
      <Shot of={Diagram} f={142} size={APP} scale={1.36} x={144} y={78} />
    </>
  ),
  "6": () => (
    <>
      <Air flip />
      <Shot of={Diagram} f={192} size={APP} scale={2.1} x={330} y={74} view={[408, 128, 600, 444]} />
    </>
  ),
  "7a": () => (
    <>
      <Air />
      <Shot of={Diagram} f={240} size={APP} scale={1.36} x={144} y={78} />
    </>
  ),
  "7b": () => (
    <>
      <Air />
      <Line y={62}>See how your codebase fits together</Line>
      <Shot of={Diagram} f={318} size={APP} scale={1.3} x={180} y={196} />
    </>
  ),
  "8a": () => (
    <>
      <Air flip />
      <Line y={62}>Every link opens its code</Line>
      <Shot of={Diagram} f={327} size={APP} scale={1.62} x={196} y={196} view={[257, 50, 943, 545]} />
    </>
  ),
  "8b": () => (
    <>
      <AbsoluteFill style={{ background: DEEP }} />
      <Shot of={Diagram} f={432} size={APP} scale={2.75} x={150} y={160} view={[238, 414, 590, 266]} />
    </>
  ),
  "9a": () => (
    <>
      <AbsoluteFill style={{ background: "radial-gradient(70% 90% at 0% 0%, #b0c0fb, transparent 72%), radial-gradient(70% 90% at 100% 100%, #7fe0c8, transparent 74%), #b9dcf3" }} />
      <Line y={120}>Ask it anything about the code</Line>
      <Shot of={Chat} f={72} size={PANEL} scale={2.6} x={232} y={320} view={[0, 262, 560, 250]} />
    </>
  ),
  "9b": () => (
    <>
      <Air />
      <Shot of={Chat} f={232} size={PANEL} scale={1.86} x={439} y={57} />
    </>
  ),
  "10a": () => (
    <>
      <Air flip />
      <Middle>
        <div style={{ display: "flex", alignItems: "center", gap: 30, fontFamily: SANS, fontSize: 104, letterSpacing: "-0.04em" }}>
          Before you change
          <span style={{ fontFamily: MONO, fontSize: 80, letterSpacing: "-0.03em", color: "#3a57bb", background: "#fff", borderRadius: 24, padding: "14px 32px", boxShadow: "0 0 0 1px #dbe0ee, 0 30px 60px -24px rgba(30,41,90,0.4)" }}>else 100</span>
        </div>
      </Middle>
    </>
  ),
  "10b": () => (
    <>
      <Air flip />
      <Middle>
        <div style={{ fontFamily: SANS, fontSize: 104, letterSpacing: "-0.04em" }}>
          Before you change <span style={{ background: GRADIENT, backgroundClip: "text", WebkitBackgroundClip: "text", color: "transparent" }}>a line</span>
        </div>
      </Middle>
    </>
  ),
  "11a": () => (
    <>
      <Air />
      <Line y={62}>Scout plans the change</Line>
      <Creature name="scout" size={520} style={at(150, 380)} />
      <Shot of={Scout} f={142} size={PANEL} scale={1.62} x={800} y={196} />
    </>
  ),
  "11b": () => (
    <>
      <Air />
      <Shot of={Scout} f={300} size={PANEL} scale={1.86} x={620} y={57} />
      <Creature name="scout" size={330} style={at(170, 650)} />
    </>
  ),
  "12a": () => (
    <>
      <Air flip />
      <Line y={62}>Find the code you don’t know yet</Line>
      <Shot of={BlindSpots} f={40} size={PANEL} scale={1.62} x={210} y={196} />
      <Creature name="blind-spots" size={520} style={at(1230, 340)} />
    </>
  ),
  "12b": () => (
    <>
      <Air flip />
      <Shot of={BlindSpots} f={210} size={PANEL} scale={1.86} x={260} y={57} />
      <Creature name="blind-spots" size={330} style={at(1420, 180)} />
    </>
  ),
  "13": () => (
    <Themed mode="light" inApp>
      <Air />
      <Line y={98}>Take your code to any AI chat</Line>
      <Creature name="backpack" size={540} style={at(150, 380)} />
      <Sheet i={1} x={470} y={250} w={170} r={14} />
      <Sheet i={2} x={250} y={270} w={150} r={-12} />
      <Pack />
      <div style={{ ...at(60, 760), transform: "rotate(-16deg)", fontFamily: MONO, fontSize: 32, padding: "16px 24px", borderRadius: 14, background: "#fff", color: "#c22b4a", boxShadow: "0 0 0 2px #f43f5e, 0 20px 40px -20px rgba(30,41,90,0.4)" }}>.env</div>
    </Themed>
  ),
  "14a": () => (
    <>
      <Slats />
      <Middle>
        <Mark size={250} fill="#fff" apart={[{ x: -24, y: -10, r: -16 }, { x: -1, y: -19, r: 8 }, { x: 24, y: -7, r: 17 }, { x: 22, y: 15, r: -12 }, { x: 0, y: 20, r: 9 }, { x: -25, y: 14, r: 14 }]} />
      </Middle>
      <Sheet i={0} x={330} y={200} w={190} r={-14} />
      <Sheet i={4} x={1420} y={760} w={180} r={12} />
      <Creature name="scout" size={190} style={at(330, 730)} />
      <Creature name="blind-spots" size={190} style={at(1400, 170)} />
      <Creature name="backpack" size={180} style={at(870, 70)} />
    </>
  ),
  "14b": () => (
    <AbsoluteFill style={{ background: DEEP }}>
      <div style={at(370, 215)}>
        <Lockup width={1180} />
      </div>
      <Line y={700} size={58} color="rgba(255,255,255,0.92)">See how your codebase fits together</Line>
    </AbsoluteFill>
  ),
};

export const LaunchBoards = () => {
  const now = useCurrentFrame() / FPS;
  const Board = boards[data.filter((board) => startOf(board) <= now + 0.001).pop()!.id];
  return (
    <AbsoluteFill style={{ background: "#fbfcff", color: INK, fontFamily: SANS, overflow: "hidden" }}>
      <Board />
    </AbsoluteFill>
  );
};
