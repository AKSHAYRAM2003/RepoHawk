"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Loader2 } from "lucide-react";
import { AgentHeader } from "@/components/dashboard/AgentIcon";
import StopButton from "@/components/agents/StopButton";
import StepList, { type WorkStep } from "@/components/agents/StepList";
import DiagramCanvas from "@/components/diagram/DiagramCanvas";
import { useDiagram } from "@/hooks/useDiagram";
import { useKept } from "@/stores/kept";

type State = "red" | "amber" | "green";

interface Question {
  id: string;
  path: string;
  status: "open" | "answered" | "skipped";
  question: string;
  options: string[];
  answer?: number;
  explanation?: string;
  evidence?: { path: string; start_line: number; end_line: number; quote: string }[];
  choice?: number | null;
  correct?: boolean | null;
}

interface Overview {
  scanned: boolean;
  watching: boolean;
  job: string | null;
  steps: WorkStep[];
  error: string | null;
  files: { path: string; state: State; why: string }[];
  boxes: Record<string, State>;
  open: Question | null;
  history: Question[];
}

/** The last look at the server, and the answer just given. */
export interface SpotsView {
  data: Overview | null;
  result: Question | null;
}

const NOTHING_YET: SpotsView = { data: null, result: null };

const STATES: Record<State, { colour: string; label: string }> = {
  red: { colour: "#f43f5e", label: "Not shown yet" },
  amber: { colour: "#f59e0b", label: "Partly understood" },
  green: { colour: "#10b981", label: "Understood" },
};

const button =
  "px-3 py-2 rounded-xl text-xs font-semibold border border-outline-variant text-on-surface disabled:opacity-40 cursor-pointer";
const mainButton =
  "px-4 py-2.5 rounded-xl text-sm font-semibold btn-brand disabled:opacity-40 cursor-pointer";

function Answered({ item }: { item: Question }) {
  return (
    <div className="space-y-2 text-xs">
      <p className="font-bold" style={{ color: STATES[item.correct ? "green" : "red"].colour }}>
        {item.correct ? "Correct" : "Not quite"}
      </p>
      {!item.correct && item.choice != null && (
        <p className="text-on-surface-variant">You chose: {item.options[item.choice]}</p>
      )}
      <p className="text-on-surface">Answer: {item.options[item.answer ?? 0]}</p>
      <p className="text-on-surface-variant">{item.explanation}</p>
      {item.evidence?.map((proof, i) => (
        <div key={i}>
          <p className="font-mono text-[11px] text-on-surface break-all">
            {proof.path}, line {proof.start_line}
          </p>
          <pre className="mt-1 p-2 rounded-lg bg-surface-lowest border border-outline-variant text-[11px] text-on-surface overflow-x-auto">
            {proof.quote}
          </pre>
        </div>
      ))}
    </div>
  );
}

export default function BlindSpotsPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = React.use(params);
  const { diagram } = useDiagram(id, "complete");
  const { data, result } = useKept((kept) => kept.blindSpots[id] ?? NOTHING_YET);
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);

  const keep = useCallback(
    (change: Partial<SpotsView>) =>
      useKept.setState(({ blindSpots }) => ({
        blindSpots: { ...blindSpots, [id]: { ...(blindSpots[id] ?? NOTHING_YET), ...change } },
      })),
    [id]
  );

  // What was on screen last time stays there while this looks for anything newer.
  const load = useCallback(
    () =>
      fetch(`/api/repos/${id}/blind-spots`, { cache: "no-store" })
        .then((res) => (res.ok ? res.json() : Promise.reject()))
        .then((data) => keep({ data }))
        .catch(() => setError("Blind Spots could not be loaded.")),
    [id, keep]
  );

  useEffect(() => {
    load();
  }, [load]);

  // The work happens on the server, so the page only needs to look in on it.
  useEffect(() => {
    if (!data?.job) return;
    const timer = setTimeout(load, 1500);
    return () => clearTimeout(timer);
  }, [data, load]);

  const post = async (path: string, body: object = {}) => {
    setSending(true);
    setError(null);
    try {
      const res = await fetch(`/api/repos/${id}/blind-spots/${path}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const reply = await res.json();
      if (!res.ok) {
        setError(typeof reply.detail === "string" ? reply.detail : "That did not work. Try again.");
        return null;
      }
      return reply;
    } catch {
      setError("The server could not be reached.");
      return null;
    } finally {
      setSending(false);
      await load();
    }
  };

  const ask = () => {
    keep({ result: null });
    post("question");
  };

  const answer = async (choice: number | null) => {
    if (!data?.open) return;
    const reply = await post(`questions/${data.open.id}/answer`, { choice });
    if (reply?.status === "answered") keep({ result: reply });
  };

  // Kept stable, or every look at the server would redraw the diagram.
  const boxKey = JSON.stringify(data?.boxes ?? {});
  const boxColours = useMemo(
    () =>
      Object.fromEntries(
        Object.entries(JSON.parse(boxKey) as Record<string, State>).map(([box, state]) => [box, STATES[state].colour])
      ),
    [boxKey]
  );

  const busy = sending || !!data?.job;
  const understood = data?.files.filter((f) => f.state === "green").length ?? 0;

  return (
    <div className="w-full h-full flex flex-col lg:flex-row bg-surface overflow-y-auto lg:overflow-hidden">
      <div className="lg:w-[460px] shrink-0 border-r border-outline-variant lg:overflow-y-auto p-5 space-y-5">
        <AgentHeader agent="blind-spots" title="Blind Spots">
            Finds important code you have not shown you understand, and asks one question at a time about it. Only you
            can see your answers.
        </AgentHeader>

        {error && <p role="alert" className="text-xs text-rose-500">{error}</p>}
        {!data && !error && <Loader2 className="w-4 h-4 animate-spin text-on-surface-variant" />}

        {data && !data.scanned && !data.job && (
          <button onClick={() => post("scan")} disabled={busy} className={mainButton}>
            Find my blind spots
          </button>
        )}

        {data?.job && (
          <section className="rounded-xl border border-outline-variant bg-surface-low p-4">
            <p role="status" className="mb-4 text-xs text-on-surface-variant">
              {data.job}. A large repository can take a few minutes, and you can leave this page.
            </p>
            <StepList steps={data.steps} />
            <div className="mt-5">
              <StopButton onStop={() => post("stop")} />
            </div>
          </section>
        )}
        {data && !data.job && data.steps.length > 0 && (
          <details className="rounded-xl border border-outline-variant p-3" open={data.steps.some((s) => s.state === "failed" || s.state === "stopped")}>
            <summary className="cursor-pointer text-xs text-on-surface">{data.steps.some((s) => s.state === "stopped") ? "You stopped it" : "What it did last time"}</summary>
            <div className="mt-3">
              <StepList steps={data.steps} />
            </div>
          </details>
        )}
        {data?.error && !data.job && <p role="alert" className="text-xs text-rose-500">{data.error}</p>}

        {result && (
          <section className="rounded-xl border border-outline-variant bg-surface-low p-4 space-y-2">
            <p className="text-sm text-on-surface">{result.question}</p>
            <Answered item={result} />
          </section>
        )}

        {data?.open ? (
          <section className="rounded-xl border border-outline-variant bg-surface-low p-4 space-y-3">
            <p className="font-mono text-[11px] text-on-surface-variant break-all">{data.open.path}</p>
            <p className="text-sm text-on-surface">{data.open.question}</p>
            <div className="space-y-2">
              {data.open.options.map((option, i) => (
                <button key={i} onClick={() => answer(i)} disabled={busy} className={`${button} w-full text-left`}>
                  {option}
                </button>
              ))}
            </div>
            <button
              onClick={() => answer(null)}
              disabled={busy}
              className="text-xs text-on-surface-variant underline cursor-pointer"
            >
              Skip this file
            </button>
          </section>
        ) : (
          data?.scanned &&
          !data.job && (
            <button onClick={ask} disabled={busy} className={mainButton}>
              Ask me a question
            </button>
          )
        )}

        {data?.scanned && (
          <>
            <label className="flex items-start gap-2 text-xs text-on-surface">
              <input
                type="checkbox"
                checked={data.watching}
                disabled={sending}
                onChange={(e) => post("watch", { on: e.target.checked })}
              />
              <span>
                Watch this repository. When new code is merged, update the map and ask at most one question a day.
              </span>
            </label>

            <section>
              <h2 className="text-xs font-bold text-on-surface">
                Key files: {understood} of {data.files.length} understood
              </h2>
              <p className="text-[11px] text-on-surface-variant">Two right answers turn a file green.</p>
              <ul className="mt-2 space-y-2">
                {data.files.map((file) => (
                  <li key={file.path} className="flex gap-2 text-xs">
                    <span
                      className="mt-1 w-2 h-2 rounded-full shrink-0"
                      style={{ background: STATES[file.state].colour }}
                    />
                    <span>
                      <code className="text-on-surface break-all">{file.path}</code>
                      <span className="block text-on-surface-variant">
                        {STATES[file.state].label}. {file.why}
                      </span>
                    </span>
                  </li>
                ))}
              </ul>
            </section>

            {data.history.length > 0 && (
              <section className="space-y-2">
                <h2 className="text-xs font-bold text-on-surface">Earlier questions</h2>
                {data.history.map((item) => (
                  <details key={item.id} className="rounded-lg border border-outline-variant p-3">
                    <summary className="text-xs text-on-surface cursor-pointer">
                      {item.correct ? "✓" : "✗"} {item.question}
                    </summary>
                    <div className="mt-2">
                      <Answered item={item} />
                    </div>
                  </details>
                ))}
              </section>
            )}
          </>
        )}
      </div>

      <div className="flex-1 min-h-[420px]">
        {diagram && (
          <DiagramCanvas
            nodes={diagram.reactflow_json?.nodes ?? []}
            edges={diagram.reactflow_json?.edges ?? []}
            boxColours={boxColours}
          />
        )}
      </div>
    </div>
  );
}
