import type { ReactNode } from "react";
import { interpolate, useCurrentFrame } from "remotion";
import { ArrowUp } from "lucide-react";
import { Card, MONO, Proof, TRAVEL, Tick, at, mixColor, pressAt, ramp, rise, useTheme } from "./kit";

// A question is typed and sent, the steps show what was read, the answer
// streams in and ends on the line that proves it. The thread then scrolls back
// up to the earlier question, which is where the loop begins.

const QUESTION = "What happens if a background job disappears?";
const ANSWER = "The export looks finished. If Redis has lost the job, get_rq_job() returns None, and get_progress() then returns 100 instead of an error.";
const TURN = 381;
const GAP = 32;

const TYPE = 16;
const SEND = 78;
const STREAM = 136;
const PROOF = 198;
const BACK = 326;

type TurnProps = {
  question: string;
  steps: { text: string; t: number }[];
  answer: ReactNode;
  proof: { where: string; code: ReactNode; t: number };
};

const Turn = ({ question, steps, answer, proof }: TurnProps) => {
  const c = useTheme();
  return (
    <div style={{ height: TURN, display: "flex", flexDirection: "column" }}>
      <div style={{ alignSelf: "flex-end", background: c.wash, borderRadius: 16, padding: "11px 18px", fontSize: 19, lineHeight: "26px" }}>{question}</div>
      <div style={{ marginTop: 18, color: c.quiet, fontSize: 17, lineHeight: "30px" }}>
        {steps.map(({ text, t }) => (
          <div key={text} style={{ display: "flex", alignItems: "center", gap: 10, ...rise(t, 8) }}>
            <Tick size={16} color={c.quiet} t={t} width={1.75} />
            {text}
          </div>
        ))}
      </div>
      <div style={{ marginTop: 16, fontSize: 19, lineHeight: "29px", height: 87 }}>{answer}</div>
      <Card style={{ marginTop: 18, height: 134, ...rise(proof.t, 14), boxShadow: `inset 0 0 0 1px ${c.line}` }}>
        <div style={{ height: 42, display: "flex", alignItems: "center", padding: "0 18px", fontFamily: MONO, fontSize: 16, color: c.body, borderBottom: `1px solid ${c.line}` }}>{proof.where}</div>
        <div style={{ padding: "17px 18px", fontFamily: MONO, fontSize: 17, lineHeight: "28px", whiteSpace: "pre" }}>{proof.code}</div>
      </Card>
    </div>
  );
};

export const Chat = () => {
  const c = useTheme();
  const f = useCurrentFrame();

  const typed = Math.floor(interpolate(f, [TYPE, TYPE + 50], [0, QUESTION.length], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }));
  const draft = f >= SEND ? "" : QUESTION.slice(0, typed);
  const ready = ramp(f, TYPE, 6) * (1 - ramp(f, SEND + 2, 8));
  // The thread rises only as far as the newest line needs, so it is never empty.
  const room = [
    { height: GAP + 48, from: SEND },
    { height: 48, from: 96 },
    { height: 30, from: 112 },
    { height: 103, from: STREAM - 8 },
    { height: 152, from: PROOF - 6 },
  ].reduce((sum, { height, from }) => sum + height * ramp(f, from, 20, TRAVEL), 0);
  const scroll = room * (1 - ramp(f, BACK, 28, TRAVEL));
  const caret = f < SEND && (typed > 0 ? typed < QUESTION.length || f % 30 < 15 : f % 30 < 15);

  return (
    <>
      <div style={{ ...at(0, 0, 560, 424), overflow: "hidden", maskImage: "linear-gradient(#000 calc(100% - 12px), transparent)" }}>
        <div style={{ ...at(28, 24, 504), transform: `translateY(${-scroll}px)` }}>
          <Turn
            question="How does the post export run?"
            steps={[
              { text: "Searched the code for “export”", t: 1 },
              { text: "Read app/main/routes.py", t: 1 },
            ]}
            answer="As a background job. The route puts export_posts on the Redis queue, then a worker builds the file and emails it to the user."
            proof={{ where: "app/main/routes.py, line 225", code: "current_user.launch_task('export_posts',\n    _('Exporting posts...'))", t: 1 }}
          />
          <div style={{ height: GAP }} />
          <Turn
            question={QUESTION}
            steps={[
              { text: "Searched the code for “get_rq_job”", t: ramp(f, 104, 12) },
              { text: "Read app/models.py", t: ramp(f, 120, 12) },
            ]}
            answer={ANSWER.split(" ").map((word, i) => (
              <span key={i} style={{ opacity: ramp(f, STREAM + i * 2.6, 6) }}>
                {word}{" "}
              </span>
            ))}
            proof={{
              where: "app/models.py, line 356",
              code: (
                <>
                  {"return job.meta.get('progress', 0)\n    if job is not None "}
                  <Proof t={ramp(f, PROOF + 22, 16)}>else 100</Proof>
                </>
              ),
              t: ramp(f, PROOF, 20),
            }}
          />
        </div>
      </div>

      <Card style={{ ...at(28, 432, 504, 60), borderRadius: 9999, display: "flex", alignItems: "center", padding: "0 10px 0 24px", boxSizing: "border-box", fontSize: 18 }}>
        <span style={{ flex: 1, whiteSpace: "nowrap", color: draft ? c.ink : c.quiet, position: "relative" }}>
          {draft || "Ask about this code"}
          {draft && <span style={{ display: "inline-block", width: 2, height: 22, marginLeft: 1, verticalAlign: -4, background: c.brand, opacity: caret ? 1 : 0 }} />}
        </span>
        <span style={{ width: 40, height: 40, borderRadius: 9999, display: "grid", placeItems: "center", background: mixColor(c.wash, c.brand, ready), transform: `scale(${1 - 0.08 * pressAt(f, SEND - 4)})` }}>
          <ArrowUp size={20} strokeWidth={1.75} color={mixColor(c.quiet, c.onBrand, ready)} />
        </span>
      </Card>
    </>
  );
};
