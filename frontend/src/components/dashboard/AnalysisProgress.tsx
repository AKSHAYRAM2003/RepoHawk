"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import StepList from "@/components/agents/StepList";
import StopButton from "@/components/agents/StopButton";
import MapSketch from "@/components/diagram/MapSketch";
import WorkingWords from "@/components/dashboard/WorkingWords";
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

/** The step being worked on. A step reports when it ends, so that is the one after it; only the download says it began. */
export function stepNow(logs: LogEntry[]) {
  const last = logs.findLast((line) => ANALYSIS_STEPS.some((s) => s.id === line.step));
  if (!last) return 0;
  return ANALYSIS_STEPS.findIndex((s) => s.id === last.step) + (last.log.startsWith("🚀") ? 0 : 1);
}

/** Server times are UTC without saying so. */
export const asTime = (utc?: string | null) => (utc ? Date.parse(/Z|[+-]\d\d:\d\d$/.test(utc) ? utc : `${utc}Z`) : null);

export function Elapsed({ since }: { since?: string | null }) {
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
      <div className="mx-auto flex min-h-full w-full max-w-6xl flex-col justify-center gap-10 px-5 py-8 sm:px-8">
        <MapSketch step={step} className="max-h-[52dvh] w-full" />
        <div className="mx-auto grid w-full max-w-4xl gap-8 md:grid-cols-2 md:gap-14">
          <div>
            <h2 className="text-2xl leading-8 font-medium tracking-[-0.03em] break-words text-on-surface">Mapping {repoName}</h2>
            <p className="mt-1.5 text-[15px] leading-6 text-on-surface-variant">
              You can leave this page. The work carries on, and you will be told when the map is ready.
            </p>
            <div className="mt-6 flex items-center gap-3">
              <div className="w-32"><StopButton onStop={onStop} /></div>
              <Link href={`/repo/${repoId}/logs`} className="rounded-xl px-4 py-2.5 text-sm text-on-surface-variant hover-surface hover:text-on-surface">
                See the log
              </Link>
              <p className="ml-auto text-sm text-on-surface-variant"><Elapsed since={startedAt} /></p>
            </div>
          </div>
          <div role="status">
            <StepList steps={steps} doing={<WorkingWords step={step} />} />
          </div>
        </div>
      </div>
    </div>
  );
}
