"use client";

import React, { useState, useEffect } from "react";
import { motion } from "framer-motion";
import { RefreshCw, AlertTriangle, Terminal, ShieldAlert, Square } from "lucide-react";
import { useRepoAnalysis } from "@/hooks/useRepoAnalysis";
import { useDiagram } from "@/hooks/useDiagram";
import AnalysisProgress, { ANALYSIS_STEPS } from "@/components/dashboard/AnalysisProgress";
import DiagramCanvas from "@/components/diagram/DiagramCanvas";
import Link from "next/link";
import AnalysisCreditsBadge from "@/components/dashboard/AnalysisCreditsBadge";

export default function ArchitectureCanvasPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = React.use(params);
  const { repo, status, logs, currentStep, error, isNotFound, refetch, stopAnalysis, retryAnalysis } = useRepoAnalysis(id);
  const { diagram } = useDiagram(id, status);
  const [activeStepIndex, setActiveStepIndex] = useState(0);
  const diagramNodes = diagram?.reactflow_json?.nodes ?? [];
  const diagramEdges = diagram?.reactflow_json?.edges ?? [];

  const steps = ANALYSIS_STEPS;

  useEffect(() => {
    // A step reports when it ends, so the one being worked on is the next. Only the clone says it began.
    const found = steps.findIndex(s => s.id === currentStep);
    const last = logs[logs.length - 1];
    const idx = found !== -1 && last?.step === currentStep && !last.log.startsWith("🚀") ? found + 1 : found;
    if (idx !== -1 && idx !== activeStepIndex) {
      setActiveStepIndex(idx);
    } else if (status === "complete" && activeStepIndex !== steps.length) {
      setActiveStepIndex(steps.length);
    }
  }, [currentStep, logs, status, activeStepIndex, steps.length, steps]);

  // ── Not Found ────────────────────────────────────────────────────────────────
  if (isNotFound) {
    return (
      <div className="w-full h-full flex flex-col items-center p-4 sm:p-8 bg-surface overflow-y-auto">
        <div className="my-auto bg-surface-mid backdrop-blur-xl p-6 sm:p-8 rounded-2xl sm:rounded-3xl border border-outline-variant shadow-2xl max-w-md w-full text-center flex flex-col items-center gap-5">
          <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-full flex items-center justify-center" style={{ background: "color-mix(in srgb, #f59e0b 12%, transparent)", color: "#f59e0b" }}>
            <AlertTriangle size={28} />
          </div>
          <div>
            <h2 className="text-xl sm:text-2xl font-bold text-on-surface">Workspace Not Found</h2>
            <p className="text-on-surface-variant text-sm mt-2">
              This repository workspace does not exist or has been deleted.
            </p>
          </div>
          <Link
            href="/dashboard"
            className="w-full px-6 py-3 rounded-xl font-semibold btn-brand transition-all text-center"
          >
            Go to Dashboard
          </Link>
        </div>
      </div>
    );
  }

  // ── Loading ──────────────────────────────────────────────────────────────────
  if (status === "loading") {
    return (
      <div className="w-full h-full flex flex-col items-center justify-center bg-surface">
        <RefreshCw className="w-8 h-8 animate-spin text-primary-color" />
        <p className="mt-4 text-sm text-on-surface-variant font-medium">Loading workspace data...</p>
      </div>
    );
  }

  // ── Failed ───────────────────────────────────────────────────────────────────
  // ── Failed ───────────────────────────────────────────────────────────────────
  const runLogs = logs.filter(l => l.step !== "connected"); // the stream's own greeting is not a reason
  const pipelineError = status === "failed" ? runLogs.find(l => l.status === "failed")?.log || runLogs[runLogs.length - 1]?.log : null;
  const rawError = error || pipelineError;

  const getFriendlyError = (raw: string | null) => {
    if (!raw) return "An unknown error occurred during analysis.";
    const msg = raw.toLowerCase();
    
    if (msg.includes("git clone failed") || msg.includes("exit code(128)")) {
      return "We couldn't access this repository. Please make sure the URL is correct and the repository is public.";
    }
    if (msg.includes("invalid github url") || msg.includes("not found")) {
      return "The link provided doesn't look like a valid, public GitHub repository.";
    }
    if (msg.includes("rate limit") || msg.includes("429") || msg.includes("too many requests")) {
      return "The AI service is currently experiencing high traffic. Please try again in a few minutes.";
    }
    if (msg.includes("no parsed files") || msg.includes("blob:none")) {
      return "We couldn't find any supported source code files in this repository to analyze.";
    }
    if (msg.includes("timeout") || msg.includes("time out")) {
      return "The analysis took too long and timed out. The repository might be too large.";
    }
    
    // Clean up emojis from raw logs if no specific friendly message matches
    return raw.replace(/^[❌⚠️]\s*/, "");
  };

  const friendlyError = getFriendlyError(rawError);
  const wasStopped = /stopped by user/i.test(rawError ?? "");

  if (status === "failed" && !repo?.has_results) {
    return (
      <div className="w-full h-full flex flex-col items-center p-4 sm:p-8 bg-surface overflow-y-auto">
        <div className="my-auto bg-surface-mid backdrop-blur-xl p-6 sm:p-8 rounded-2xl sm:rounded-3xl border border-outline-variant shadow-2xl max-w-md w-full text-center flex flex-col items-center gap-5">
          <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-full flex items-center justify-center" style={wasStopped ? { background: "var(--surface-container-high)", color: "var(--on-surface-variant)" } : { background: "color-mix(in srgb, #f43f5e 10%, transparent)", color: "#f43f5e" }}>
            {wasStopped ? <Square size={22} fill="currentColor" /> : <ShieldAlert size={28} />}
          </div>
          <div>
            <h2 className="text-xl sm:text-2xl font-bold text-on-surface">{wasStopped ? "You stopped this analysis" : "Analysis failed"}</h2>
            <p className="text-on-surface-variant text-sm mt-2">
              {wasStopped ? "Start it again whenever you like. What was already downloaded is reused." : friendlyError}
            </p>
          </div>

          {!wasStopped && rawError && rawError !== friendlyError && (
            <div
              className="w-full text-left p-3 sm:p-4 rounded-xl border font-mono text-xs overflow-x-auto max-h-32 mt-2"
              style={{
                borderColor: "color-mix(in srgb, #f43f5e 20%, transparent)",
                background: "color-mix(in srgb, #f43f5e 5%, transparent)",
                color: "#f43f5e",
              }}
            >
              <span className="font-bold block mb-1">Technical details:</span>
              {rawError}
            </div>
          )}

          <div className="flex flex-col sm:flex-row gap-3 w-full">
            <button
              onClick={retryAnalysis}
              className="flex-1 flex items-center justify-center gap-2 py-3 rounded-xl font-semibold btn-brand cursor-pointer"
            >
              <RefreshCw size={16} />
              {wasStopped ? "Start again" : "Try again"}
            </button>
            <Link
              href={`/repo/${id}/logs`}
              className="flex-1 flex items-center justify-center gap-2 py-3 rounded-xl font-semibold border border-outline-variant text-on-surface-variant hover:bg-surface-high transition-all"
            >
              <Terminal size={16} />
              View Logs
            </Link>
          </div>
        </div>
      </div>
    );
  }

  // ── Running / Queued ─────────────────────────────────────────────────────────
  const working = status === "running" || status === "queued";

  if (working && !repo?.has_results) {
    return (
      <AnalysisProgress
        repoId={id}
        repoName={repo?.name ?? "this repository"}
        step={activeStepIndex}
        logs={logs}
        startedAt={repo?.analysis_started_at}
        onStop={stopAnalysis}
      />
    );
  }

  // ── Diagram loading skeleton ──────────────────────────────────────────────────
  if (!diagram) {
    return (
      <div className="w-full h-full flex flex-col bg-surface">
        <div className="relative z-40 flex items-center justify-between h-16 px-5 border-b border-outline-variant bg-surface shrink-0">
          <div className="flex items-center gap-3">
            <div>
              <div className="h-4 w-40 bg-surface-highest rounded animate-pulse" />
              <div className="h-3 w-24 bg-surface-highest rounded mt-1.5 animate-pulse" />
            </div>
          </div>
          <AnalysisCreditsBadge />
        </div>
        <div className="flex-1 flex items-center justify-center bg-surface">
          <div className="flex flex-col items-center gap-4">
            <div className="w-12 h-12 border-2 rounded-full animate-spin" style={{ borderColor: "color-mix(in srgb, var(--primary) 30%, transparent)", borderTopColor: "var(--primary)" }} />
            <p className="text-sm text-on-surface-variant font-medium">Loading architecture diagram...</p>
          </div>
        </div>
      </div>
    );
  }

  // ── Complete — Render diagram ─────────────────────────────────────────────────
  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.5 }}
      className="w-full h-full flex flex-col bg-surface"
    >
      {/* Header bar */}
      <div className="relative z-40 flex items-center justify-between gap-3 h-16 px-5 border-b border-outline-variant bg-surface shrink-0">
        <div className="flex min-w-0 items-center gap-3">
          <motion.div
            className="min-w-0"
            initial={{ opacity: 0, x: -20 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.4, delay: 0.3 }}
          >
            <h2 className="truncate text-lg leading-tight tracking-[-0.025em] text-on-surface">
              {repo?.name || "Architecture"}
            </h2>
            <p role="status" className="line-clamp-2 text-[13px] leading-tight text-on-surface-variant">
              {working
                ? `Updating: ${steps[activeStepIndex]?.label ?? "Finishing"}`
                : status === "failed"
                  ? wasStopped
                    ? "You stopped the update. This is the earlier diagram."
                    : `The last update did not finish, so this is the earlier diagram. ${friendlyError}`
                  : `${diagramNodes.length} components, ${diagramEdges.length} connections`}
            </p>
          </motion.div>
        </div>
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.5 }}
          className="flex shrink-0 items-center gap-2 sm:gap-3 relative z-50"
        >
          <AnalysisCreditsBadge />
          <button
            type="button"
            onClick={working ? stopAnalysis : retryAnalysis}
            className="text-xs text-on-surface-variant hover:text-on-surface transition-colors flex items-center gap-1.5 whitespace-nowrap px-3 py-1.5 rounded-xl border border-outline-variant hover-surface cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${working ? "animate-spin" : ""}`} />
            <span className="max-sm:sr-only">{working ? "Stop update" : "Analyze again"}</span>
          </button>
          <Link
            href={`/repo/${id}/logs`}
            className="text-xs text-on-surface-variant hover:text-on-surface transition-colors flex items-center gap-1.5 whitespace-nowrap px-3 py-1.5 rounded-xl border border-outline-variant hover-surface"
          >
            <Terminal className="w-3.5 h-3.5" />
            <span className="max-sm:sr-only">Pipeline Logs</span>
          </Link>
        </motion.div>
      </div>

      {/* Canvas */}
      <div className="flex-1 min-h-0">
        <DiagramCanvas nodes={diagramNodes} edges={diagramEdges} repoName={repo?.name ?? undefined} />
      </div>
    </motion.div>
  );
}
