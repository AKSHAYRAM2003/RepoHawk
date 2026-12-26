"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import StepList from "@/components/agents/StepList";
import StopButton from "@/components/agents/StopButton";
import type { LogEntry } from "@/hooks/useRepoAnalysis";

/** The five steps, in the order they run. `found` turns a step's log line into what it found. */
export const ANALYSIS_STEPS: { id: string; label: string; found?: [RegExp, (m: RegExpMatchArray) => string] }[] = [
  { id: "git_cloner", label: "Download the code" },
  { id: "ast_parser", label: "Read the files", found: [/Parsed (\d+)\/(\d+) files/, (m) => `Read ${count(m[1])} of ${count(m[2])} files`] },
  { id: "embedder", label: "Make the code searchable", found: [/(\d+) code chunks/, (m) => `${count(m[1])} pieces of code ready to search`] },
  { id: "architect", label: "Draw the map", found: [/(\d+) components, (\d+) relationships/, (m) => `${count(m[1])} parts and ${count(m[2])} links between them`] },
  { id: "critique", label: "Check the map against the code" },
];

const count = (digits: string) => Number(digits).toLocaleString();

// x, y, colour of the same kind of part on the real map
const BOXES: [number, number, string][] = [
  [0, 52, "#f59e0b"], [128, 14, "#8b5cf6"], [128, 90, "#8b5cf6"], [256, 0, "#10b981"], [256, 52, "#10b981"], [256, 104, "#10b981"], [384, 28, "#06b6d4"], [384, 80, "#ec4899"],
];
const LINKS: [number, number][] = [[0, 1], [0, 2], [1, 3], [1, 4], [2, 4], [2, 5], [3, 6], [4, 6], [5, 7]];

/** A sketch of the map that fills in as the steps finish. */
function MapSketch({ step }: { step: number }) {
  return (
    <svg viewBox="-2 -2 484 140" aria-hidden className="w-full">
      {LINKS.map(([from, to], i) => {
        const [x1, y1] = [BOXES[from][0] + 96, BOXES[from][1] + 16];
        const [x2, y2] = [BOXES[to][0], BOXES[to][1] + 16];
        return (
          <path
            key={i}
            d={`M${x1} ${y1} H${(x1 + x2) / 2} V${y2} H${x2}`}
            pathLength={1}
            fill="none"
            stroke="var(--outline)"
            strokeWidth={1.25}
            strokeDasharray={1}
            strokeDashoffset={step >= 3 ? 0 : 1}
            style={{ transition: `stroke-dashoffset 700ms ease-out ${i * 90}ms`, opacity: 0.6 }}
          />
        );
      })}
      {BOXES.map(([x, y, colour], i) => (
        <g key={i}>
          <rect
            x={x} y={y} width={96} height={32} rx={8}
            fill="var(--surface-container-lowest)"
            stroke={step >= 3 ? colour : "var(--outline-variant)"}
            strokeWidth={1.5}
            strokeDasharray={step >= 1 ? undefined : "4 4"}
            className={step < 1 ? "motion-safe:animate-pulse" : ""}
            style={{ transition: `stroke 500ms ease ${i * 70}ms` }}
          />
          <rect x={x + 10} y={y + 9} width={14} height={14} rx={4} fill={colour} style={{ transition: `opacity 500ms ease ${i * 70}ms`, opacity: step >= 2 ? 1 : 0 }} />
          <rect x={x + 32} y={y + 13.5} width={[46, 34, 52, 40, 50, 36, 44, 38][i]} height={5} rx={2.5} fill="var(--on-surface)" style={{ transition: `opacity 500ms ease ${i * 70}ms`, opacity: step >= 1 ? 0.22 : 0 }} />
        </g>
      ))}
    </svg>
  );
}

/** Server times are UTC without saying so. */
const asTime = (utc?: string | null) => (utc ? Date.parse(/Z|[+-]\d\d:\d\d$/.test(utc) ? utc : `${utc}Z`) : null);

function Elapsed({ since }: { since?: string | null }) {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  const start = asTime(since);
  if (!start || !now) return null;
  const seconds = Math.max(0, Math.floor((now - start) / 1000));
  return <span className="tabular-nums">{Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, "0")}</span>;
}

export default function AnalysisProgress({ repoId, repoName, step, logs, startedAt, onStop }: {
  repoId: string;
  repoName: string;
  step: number;
  logs: LogEntry[];
  startedAt?: string | null;
  onStop: () => Promise<unknown>;
}) {
  const steps = ANALYSIS_STEPS.map(({ id, label, found }, i) => {
    let detail: string | null = null;
    if (found) for (const line of logs) {
      const match = line.step === id && line.log.match(found[0]);
      if (match) detail = found[1](match);
    }
    return { text: label, detail, state: i < step ? "done" as const : i === step ? "now" as const : "todo" as const };
  });

  return (
    <div className="h-full w-full overflow-y-auto bg-surface">
      <div className="mx-auto flex min-h-full w-full max-w-lg flex-col justify-center px-5 py-10">
        <MapSketch step={step} />
        <div className="mt-9 flex items-baseline justify-between gap-4">
          <h2 className="min-w-0 truncate text-2xl leading-8 font-medium tracking-[-0.03em] text-on-surface">Mapping {repoName}</h2>
          <p className="shrink-0 text-sm text-on-surface-variant"><Elapsed since={startedAt} /></p>
        </div>
        <p className="mt-1.5 text-[15px] leading-6 text-on-surface-variant">
          You can leave this page. The work carries on, and you will be told when the map is ready.
        </p>
        <div className="mt-7" role="status">
          <StepList steps={steps} />
        </div>
        <div className="mt-8 flex items-center gap-3">
          <div className="w-32"><StopButton onStop={onStop} /></div>
          <Link href={`/repo/${repoId}/logs`} className="rounded-xl px-4 py-2.5 text-sm text-on-surface-variant hover-surface hover:text-on-surface">
            See the log
          </Link>
        </div>
      </div>
    </div>
  );
}
