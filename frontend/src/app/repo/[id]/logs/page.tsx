"use client";

import React, { useEffect, useRef } from "react";
import { RefreshCw, AlertTriangle, Check, X } from "lucide-react";
import { useRepoAnalysis } from "@/hooks/useRepoAnalysis";
import { ANALYSIS_STEPS, Elapsed, asTime, stepNow } from "@/components/dashboard/AnalysisProgress";
import WorkingWords from "@/components/dashboard/WorkingWords";
import StopButton from "@/components/agents/StopButton";
import Link from "next/link";

type Level = "done" | "warning" | "failed" | "info";

const NAMES: Record<string, string> = {
  git_cloner: "download", ast_parser: "read", embedder: "index", architect: "map", critique: "check",
};

const STATUS = {
  loading: { text: "Loading", dot: "bg-outline" },
  queued: { text: "Waiting to start", dot: "bg-amber-500" },
  running: { text: "Running", dot: "bg-[#14b8a0] motion-safe:animate-pulse" },
  complete: { text: "Completed", dot: "bg-[#0b8f6f]" },
  failed: { text: "Did not finish", dot: "bg-[#d43d51]" },
};

const MARK: Record<Level, React.ReactNode> = {
  done: <Check size={13} strokeWidth={2.5} aria-label="Done" className="text-[#0b8f6f] [.dark_&]:text-[#4fd3b0]" />,
  warning: <AlertTriangle size={13} aria-label="Warning" className="text-amber-600 [.dark_&]:text-amber-400" />,
  failed: <X size={13} strokeWidth={2.5} aria-label="Failed" className="text-[#d43d51] [.dark_&]:text-[#ff8a99]" />,
  info: null,
};

/** The server marks each line with an emoji. That becomes a level, and folders on the server are left out. */
function readLine(log: string): { level: Level; text: string } {
  const level = log.startsWith("✅") || log.startsWith("🎉") ? "done" : log.startsWith("⚠") ? "warning" : log.startsWith("❌") ? "failed" : "info";
  const text = log.replace(/^[^\p{L}\p{N}]+/u, "").replace(/^(Cloned \S+) to \/\S+$/, "$1");
  return { level, text };
}

/** One line: its number, the step it belongs to, how it went, and what it says. */
function Row({ number, step, mark, children }: { number: number; step: string; mark?: React.ReactNode; children: React.ReactNode }) {
  return (
    <li className="grid grid-cols-[1.75rem_1rem_minmax(0,1fr)] items-baseline gap-x-3 px-4 py-1 hover-surface sm:grid-cols-[1.75rem_5.5rem_1rem_minmax(0,1fr)] sm:px-5">
      <span aria-hidden className="text-right text-on-surface-variant/60 tabular-nums select-none">{number}</span>
      <span className="text-on-surface-variant max-sm:hidden">{step}</span>
      <span className="self-start pt-[3.5px]">{mark}</span>
      <span className="break-words">{children}</span>
    </li>
  );
}

export default function LogsPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = React.use(params);
  const { repo, status, logs, error, isNotFound, stopAnalysis, retryAnalysis } = useRepoAnalysis(id);
  const logsEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    logsEndRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, [logs]);

  if (isNotFound) {
    return (
      <div className="w-full h-full flex flex-col items-center justify-center p-8 bg-[url('/grid-pattern.svg')] bg-[length:32px_32px] bg-slate-50 dark:bg-[#0b0b0d]">
        <div className="bg-white/80 dark:bg-[#0f0f12]/80 backdrop-blur-xl p-8 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-2xl max-w-xl w-full text-center flex flex-col items-center gap-6">
          <div className="w-16 h-16 bg-amber-500/10 rounded-full flex items-center justify-center text-amber-500">
            <AlertTriangle size={32} />
          </div>
          <div>
            <h2 className="text-2xl font-bold text-slate-900 [.dark_&]:text-white">Workspace Not Found</h2>
            <p className="text-slate-500 [.dark_&]:text-slate-400 text-sm mt-2 max-w-md">
              This repository workspace does not exist or has been deleted.
            </p>
          </div>
          <Link
            href="/dashboard"
            className="btn-brand px-6 py-3 rounded-xl font-semibold"
          >
            Go to Dashboard
          </Link>
        </div>
      </div>
    );
  }

  const working = status === "running" || status === "queued";
  const lines = logs.filter((line) => line.step !== "connected"); // the stream's own greeting
  const step = stepNow(logs);
  const started = asTime(repo?.analysis_started_at);

  return (
    <div className="w-full h-full flex flex-col gap-5 bg-surface p-5 md:p-8 overflow-hidden">
      <div className="flex items-center justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-lg leading-tight tracking-[-0.025em] text-on-surface">Analysis log</h1>
          <p className="truncate text-[13px] text-on-surface-variant">{repo ? `${repo.owner}/${repo.name}` : "\u00a0"}</p>
        </div>
        {working ? (
          <div className="w-28 shrink-0"><StopButton onStop={stopAnalysis} /></div>
        ) : (
          <button
            type="button"
            onClick={retryAnalysis}
            disabled={status === "loading"}
            className="flex shrink-0 cursor-pointer items-center gap-2 rounded-xl border border-outline-variant px-4 py-2.5 text-sm font-semibold text-on-surface transition-colors hover-surface disabled:opacity-40"
          >
            <RefreshCw size={14} />
            Analyze again
          </button>
        )}
      </div>

      <section aria-label="Log" className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-xl border border-outline-variant bg-surface-lowest">
        <header className="flex items-center justify-between gap-4 border-b border-outline-variant bg-surface-low px-4 py-2.5 text-xs text-on-surface-variant sm:px-5">
          <p role="status" className="flex items-center gap-2 font-medium text-on-surface">
            <span aria-hidden className={`size-2 rounded-full ${STATUS[status].dot}`} />
            {STATUS[status].text}
          </p>
          <p className="flex gap-4 tabular-nums">
            {started && <span>Started {new Date(started).toLocaleString([], { dateStyle: "medium", timeStyle: "short" })}</span>}
            {status === "running" && <Elapsed since={repo?.analysis_started_at} />}
          </p>
        </header>

        <div className="log-text flex-1 overflow-y-auto py-3 text-[12.5px] leading-5 text-on-surface">
          <ol>
            {lines.map((line, i) => {
              const { level, text } = readLine(line.log);
              const name = NAMES[line.step] ?? "analysis";
              const first = i === 0 || (NAMES[lines[i - 1].step] ?? "analysis") !== name;
              return (
                <Row key={`${line.step}-${i}`} number={i + 1} step={first ? name : ""} mark={MARK[level]}>
                  <span className={level === "failed" ? "text-[#d43d51] [.dark_&]:text-[#ff8a99]" : undefined}>{text}</span>
                </Row>
              );
            })}
            {status === "running" && (
              <Row number={lines.length + 1} step={NAMES[ANALYSIS_STEPS[step]?.id] ?? "analysis"}>
                <span className="sr-only">{ANALYSIS_STEPS[step]?.label ?? "Finishing"}</span>
                <WorkingWords step={step} />
              </Row>
            )}
          </ol>
          {status === "queued" && <p className="px-5 text-on-surface-variant">Waiting for a free place to run.</p>}
          {!working && status !== "loading" && lines.length === 0 && !error && (
            <p className="px-5 text-on-surface-variant">Nothing was logged for this analysis.</p>
          )}
          {error && <p role="alert" className="px-5 py-1.5 text-[#d43d51] [.dark_&]:text-[#ff8a99]">{error}</p>}
          <div ref={logsEndRef} />
        </div>
      </section>
    </div>
  );
}
