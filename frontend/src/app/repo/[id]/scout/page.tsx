"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Check, Copy, Download, Loader2 } from "lucide-react";
import { AgentHeader } from "@/components/dashboard/AgentIcon";
import StopButton from "@/components/agents/StopButton";
import Dropdown from "@/components/ui/dropdown";
import DiagramCanvas from "@/components/diagram/DiagramCanvas";
import { useDiagram } from "@/hooks/useDiagram";

type Step =
  | { type: "thought"; text: string }
  | { type: "tool"; name: string; args: Record<string, unknown> }
  | { type: "plan"; items: { step: string; done: boolean }[] };

interface Brief {
  summary: string;
  changes: { path: string; why: string; symbols: string[]; new_file: boolean }[];
  risks: string[];
  tests: string[];
  unknowns: string[];
}

interface Run {
  id: string;
  task: string;
  status: "running" | "done" | "failed" | "stopped";
  events: Step[];
  brief: Brief | null;
  nodes: string[];
  markdown: string | null;
  error: string | null;
}

const describe = (step: Extract<Step, { type: "tool" }>) => {
  const arg = step.args.path ?? step.args.text ?? step.args.query ?? step.args.folder ?? "";
  const verbs: Record<string, string> = {
    read_file: "Read",
    search_code: "Searched for",
    search_text: "Looked up",
    list_files: "Listed",
    get_architecture: "Viewed the diagram",
    update_plan: "Updated the plan",
    submit_brief: "Checked the brief",
  };
  return `${verbs[step.name] ?? step.name} ${String(arg)}`.trim();
};

export default function ScoutPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = React.use(params);
  const { diagram } = useDiagram(id, "complete");
  const [task, setTask] = useState("");
  const [runs, setRuns] = useState<Run[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);
  const [copied, setCopied] = useState(false);

  const run = runs.find((r) => r.id === activeId) ?? runs[0];
  const running = run?.status === "running";
  const working = runs.find((r) => r.status === "running");

  const load = useCallback(
    () =>
      fetch(`/api/repos/${id}/scout`, { cache: "no-store" })
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => data && setRuns(data)),
    [id]
  );

  useEffect(() => {
    load();
  }, [load]);

  // The agent works on the server, so the page only needs to look in on it.
  useEffect(() => {
    if (!runs.some((r) => r.status === "running")) return;
    const timer = setTimeout(load, 2000);
    return () => clearTimeout(timer);
  }, [runs, load]);

  const start = async () => {
    setStarting(true);
    setError(null);
    const res = await fetch(`/api/repos/${id}/scout`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ task }),
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok) {
      setRuns((previous) => [data, ...previous]);
      setActiveId(data.id);
      setTask("");
    } else {
      setError(typeof data.detail === "string" ? data.detail : "Describe the task in at least 10 characters.");
    }
    setStarting(false);
  };

  const stop = async (runId: string) => {
    setError(null);
    const res = await fetch(`/api/repos/${id}/scout/${runId}/stop`, { method: "POST" }).catch(() => null);
    if (!res?.ok) setError("Scout could not be stopped. Try again.");
    await load();
  };

  const copy = async () => {
    await navigator.clipboard.writeText(run.markdown ?? "");
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const download = () => {
    const url = URL.createObjectURL(new Blob([run.markdown ?? ""], { type: "text/markdown" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "scout-brief.md";
    link.click();
    URL.revokeObjectURL(url);
  };

  const plan = [...(run?.events ?? [])].reverse().find((e) => e.type === "plan") as
    | Extract<Step, { type: "plan" }>
    | undefined;
  const steps = (run?.events ?? []).filter((e) => e.type !== "plan");

  const lists: [string, string[]][] = run?.brief
    ? [["Could break", run.brief.risks], ["Tests to add", run.brief.tests], ["Not established", run.brief.unknowns]]
    : [];

  return (
    <div className="w-full h-full flex flex-col lg:flex-row bg-surface overflow-y-auto lg:overflow-hidden">
      <div className="lg:w-[460px] shrink-0 border-r border-outline-variant lg:overflow-y-auto p-5 space-y-5">
        <AgentHeader agent="scout" title="Scout">
            Paste a task or an issue. Scout investigates the code and returns which files to change. It never edits
            them.
        </AgentHeader>

        <div className="space-y-2">
          <textarea
            value={task}
            onChange={(e) => setTask(e.target.value)}
            rows={4}
            maxLength={8000}
            aria-label="Task"
            placeholder="Add rate limiting to login"
            className="w-full rounded-xl border border-outline-variant bg-surface-lowest p-3 text-sm text-on-surface"
          />
          {working ? (
            <StopButton onStop={() => stop(working.id)} />
          ) : (
            <button
              onClick={start}
              disabled={starting || task.trim().length < 10}
              className="w-full py-2.5 rounded-xl text-sm font-semibold btn-brand disabled:opacity-40 cursor-pointer"
            >
              Start Scout
            </button>
          )}
          {error && <p role="alert" className="text-xs text-rose-500">{error}</p>}
        </div>

        {runs.length > 1 && (
          <Dropdown
            label="Earlier tasks"
            items={runs.map((r) => ({ value: r.id, label: `${r.status}: ${r.task.slice(0, 60)}` }))}
            value={run?.id ?? ""}
            onChange={setActiveId}
          />
        )}

        {run && (
          <>
            <p className="text-sm text-on-surface font-medium line-clamp-3">{run.task}</p>

            {plan && (
              <ul className="space-y-1">
                {plan.items.map((item, i) => (
                  <li key={i} className="flex gap-2 text-xs text-on-surface">
                    <span aria-label={item.done ? "done" : "to do"}>{item.done ? "☑" : "☐"}</span>
                    {item.step}
                  </li>
                ))}
              </ul>
            )}

            {run.brief && (
              <div className="rounded-xl border border-outline-variant bg-surface-low p-4 space-y-3">
                <p className="text-sm text-on-surface">{run.brief.summary}</p>
                <ol className="space-y-2 list-decimal pl-4">
                  {run.brief.changes.map((change) => (
                    <li key={change.path} className="text-xs text-on-surface-variant">
                      <code className="text-on-surface break-all">{change.path}</code>
                      {change.new_file && " (new file)"}
                      <div>{change.why}</div>
                    </li>
                  ))}
                </ol>
                {lists.map(
                  ([title, items]) =>
                    items.length > 0 && (
                      <div key={title}>
                        <h3 className="text-xs font-bold text-on-surface">{title}</h3>
                        <ul className="list-disc pl-4">
                          {items.map((item, i) => (
                            <li key={i} className="text-xs text-on-surface-variant">{item}</li>
                          ))}
                        </ul>
                      </div>
                    )
                )}
                <div className="flex gap-2">
                  <button onClick={copy} className="flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-lg border border-outline-variant text-on-surface cursor-pointer">
                    {copied ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />} {copied ? "Copied" : "Copy"}
                  </button>
                  <button onClick={download} className="flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-lg border border-outline-variant text-on-surface cursor-pointer">
                    <Download className="w-3 h-3" /> Download
                  </button>
                </div>
              </div>
            )}

            {run.status === "failed" && <p role="alert" className="text-xs text-rose-500">{run.error}</p>}
            {run.status === "stopped" && <p className="text-xs text-on-surface-variant">You stopped it before it finished.</p>}

            <ol className="space-y-1.5" aria-live="polite">
              {steps.map((step, i) =>
                step.type === "thought" ? (
                  <li key={i} className="text-xs text-on-surface">{step.text}</li>
                ) : step.type === "tool" ? (
                  <li key={i} className="text-[11px] font-mono text-on-surface-variant break-all">↳ {describe(step)}</li>
                ) : null
              )}
              {running && (
                <li className="flex items-center gap-2 text-xs text-on-surface-variant">
                  <Loader2 className="w-3 h-3 animate-spin" /> Working
                </li>
              )}
            </ol>
          </>
        )}
      </div>

      <div className="flex-1 min-h-[420px]">
        {diagram && (
          <DiagramCanvas
            nodes={diagram.reactflow_json?.nodes ?? []}
            edges={diagram.reactflow_json?.edges ?? []}
            highlightIds={run?.nodes}
          />
        )}
      </div>
    </div>
  );
}
