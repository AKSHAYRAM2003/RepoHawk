"use client";

import React, { useState, useRef, useEffect, useCallback } from "react";
import {
  AppWindow, ArrowLeft, ArrowRight, Container, Database, Globe, LayoutTemplate, MessageSquare, MousePointerClick,
  Package, PanelRightClose, PanelRightOpen, Server, Workflow, type LucideIcon,
} from "lucide-react";
import QAChatPanel from "./QAChatPanel";

interface PropertiesPanelProps {
  repoId: string;
  validNodeIds?: string[];
}

interface Connection {
  outgoing: boolean;
  verb: string;
  other: string;
  proof?: string;
  unverified: boolean;
  colour: string;
}

interface SelectedNode {
  id: string;
  data: {
    label?: string;
    type?: string;
    layer?: string;
    group?: string;
    description?: string;
    tech?: string;
    files?: string[];
    source_url?: string;
  };
  connections?: Connection[];
}

const MIN_WIDTH = 280;
const MAX_WIDTH = 640;
const DEFAULT_WIDTH = 340;

const TYPE_META: Record<string, { label: string; color: string; icon: LucideIcon }> = {
  app:            { label: "Application",     color: "#f59e0b", icon: AppWindow },
  service:        { label: "Core service",    color: "#10b981", icon: Server },
  package:        { label: "Shared package",  color: "#8b5cf6", icon: Package },
  agent:          { label: "Agent or module", color: "#3b82f6", icon: Workflow },
  infrastructure: { label: "Infrastructure",  color: "#64748b", icon: Container },
  external:       { label: "Outside service", color: "#ec4899", icon: Globe },
  database:       { label: "Database",        color: "#06b6d4", icon: Database },
};

const LAYER_LABELS: Record<string, string> = {
  "dev-tools":      "Developer tools",
  "applications":   "Applications",
  "core-services":  "Core services",
  "business-logic": "Business logic",
  "data-storage":   "Data storage",
  "external":       "External systems",
};

const FILES_SHOWN = 8;

/** Links to the file at the analysed commit; plain text for diagrams saved without one. */
function FilePath({ path, sourceUrl }: { path: string; sourceUrl?: string }) {
  const folder = path.slice(0, path.lastIndexOf("/") + 1);
  const text = (
    <>
      <span className="text-on-surface-variant">{folder}</span>
      {path.slice(folder.length)}
    </>
  );
  if (!sourceUrl) return <span className="break-all">{text}</span>;
  return (
    <a
      href={sourceUrl + path.split("/").map(encodeURIComponent).join("/")}
      target="_blank"
      rel="noopener noreferrer"
      className="break-all text-on-surface decoration-outline-variant underline-offset-4 hover:underline"
    >
      {text}
    </a>
  );
}

function Section({ title, count, children }: { title: string; count?: number; children: React.ReactNode }) {
  return (
    <section className="border-t border-outline-variant px-5 py-4">
      <h3 className="mb-2.5 flex justify-between text-[13px] font-medium text-on-surface">
        {title}
        {count !== undefined && <span className="font-normal text-on-surface-variant tabular-nums">{count.toLocaleString()}</span>}
      </h3>
      {children}
    </section>
  );
}

function NodeProperties({ node, onAskAI }: { node: SelectedNode; onAskAI: (question: string) => void }) {
  const [allFiles, setAllFiles] = useState(false);
  const { label, layer, group, description, tech, files = [], source_url } = node.data;
  const type = TYPE_META[node.data.type ?? "service"] ?? TYPE_META.service;
  const connections = node.connections ?? [];
  const facts = [
    ["Layer", layer && (LAYER_LABELS[layer] ?? layer)],
    ["Group", group],
    ["Built with", tech],
  ].filter(([, value]) => value);

  const questions = [
    `What does ${label} do?`,
    `How does ${label} connect to other parts?`,
    `Which files make up ${label}?`,
  ];

  return (
    <div className="flex-1 overflow-y-auto text-[13px] leading-5" style={{ scrollbarWidth: "thin" }}>
      <div className="px-5 pt-5 pb-4">
        <div className="flex items-center gap-3">
          <span
            className="flex size-10 shrink-0 items-center justify-center rounded-xl"
            style={{
              background: `color-mix(in srgb, ${type.color} 14%, transparent)`,
              color: `color-mix(in srgb, ${type.color} 70%, var(--on-surface))`,
            }}
          >
            <type.icon size={20} strokeWidth={1.75} />
          </span>
          <div className="min-w-0">
            <h2 className="text-lg leading-6 tracking-[-0.02em] break-words text-on-surface">{label}</h2>
            <p className="text-on-surface-variant">{type.label}</p>
          </div>
        </div>
        {description && <p className="mt-4 text-on-surface">{description}</p>}
        {facts.length > 0 && (
          <dl className="mt-4 grid grid-cols-[84px_1fr] gap-y-1.5">
            {facts.map(([name, value]) => (
              <React.Fragment key={name}>
                <dt className="text-on-surface-variant">{name}</dt>
                <dd className="break-words text-on-surface">{value}</dd>
              </React.Fragment>
            ))}
          </dl>
        )}
      </div>

      <Section title="Ask the QA Agent">
        <ul className="space-y-2">
          {questions.map((q) => (
            <li key={q}>
              <button
                type="button"
                onClick={() => onAskAI(q)}
                className="group flex w-full cursor-pointer items-center gap-2.5 rounded-xl border border-primary/25 bg-primary/8 px-3 py-2.5 text-left font-medium text-on-surface transition-colors hover:border-primary/50 hover:bg-primary/15"
              >
                <MessageSquare size={15} aria-hidden className="shrink-0 text-primary" />
                <span className="min-w-0 flex-1">{q}</span>
                <ArrowRight size={14} aria-hidden className="shrink-0 text-primary transition-transform motion-safe:group-hover:translate-x-0.5" />
              </button>
            </li>
          ))}
        </ul>
      </Section>

      {connections.length > 0 && (
        <Section title="Connections" count={connections.length}>
          <ul className="space-y-3">
            {connections.map((c, i) => (
              <li key={i} className="flex gap-2.5">
                {c.outgoing ? (
                  <ArrowRight size={14} className="mt-[3px] shrink-0" style={{ color: c.colour }} />
                ) : (
                  <ArrowLeft size={14} className="mt-[3px] shrink-0" style={{ color: c.colour }} />
                )}
                <div className="min-w-0">
                  <p className="text-on-surface">
                    {c.outgoing ? `${c.verb[0].toUpperCase()}${c.verb.slice(1)} ${c.other}` : `${c.other} ${c.verb} it`}
                    {c.unverified && <span className="text-on-surface-variant"> (not verified)</span>}
                  </p>
                  {c.proof && (
                    <p className="text-xs leading-[18px]">
                      <FilePath path={c.proof} sourceUrl={source_url} />
                    </p>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </Section>
      )}

      {files.length > 0 && (
        <Section title="Files" count={files.length}>
          <ul className="space-y-1.5 text-xs leading-[18px]">
            {(allFiles ? files : files.slice(0, FILES_SHOWN)).map((path) => (
              <li key={path}>
                <FilePath path={path} sourceUrl={source_url} />
              </li>
            ))}
          </ul>
          {files.length > FILES_SHOWN && (
            <button
              type="button"
              onClick={() => setAllFiles(!allFiles)}
              className="mt-3 cursor-pointer text-xs text-on-surface underline decoration-outline-variant underline-offset-4 hover:decoration-current"
            >
              {allFiles ? "Show fewer" : `Show all ${files.length.toLocaleString()}`}
            </button>
          )}
        </Section>
      )}
    </div>
  );
}

// The tab each repository was left on, so coming back from another menu returns to the same chat.
const lastTab: Record<string, "properties" | "qa"> = {};

export default function PropertiesPanel({ repoId, validNodeIds = [] }: PropertiesPanelProps) {
  const [isCollapsed, setIsCollapsed] = useState(false);
  const [activeTab, setActiveTab] = useState<"properties" | "qa">(() => lastTab[repoId] ?? "properties");
  useEffect(() => { lastTab[repoId] = activeTab; }, [repoId, activeTab]);
  const [width, setWidth] = useState(DEFAULT_WIDTH);
  const [selectedNode, setSelectedNode] = useState<SelectedNode | null>(null);
  const [pendingAiQuestion, setPendingAiQuestion] = useState<string | null>(null);
  const isDragging = useRef(false);
  const startX = useRef(0);
  const startWidth = useRef(DEFAULT_WIDTH);
  const panelRef = useRef<HTMLDivElement>(null);

  // Listen for node selections from the diagram canvas
  useEffect(() => {
    const handleNodeSelect = (e: Event) => {
      const { node } = (e as CustomEvent<{ node: SelectedNode | null }>).detail;
      setSelectedNode(node);
      if (node) {
        // Auto-switch to properties tab when a node is selected
        setActiveTab("properties");
        if (isCollapsed) setIsCollapsed(false);
      }
    };
    window.addEventListener("repohawk-node-selected", handleNodeSelect);
    return () => window.removeEventListener("repohawk-node-selected", handleNodeSelect);
  }, [isCollapsed]);

  // Listen for "Ask AI about this node" button clicks from diagram nodes
  useEffect(() => {
    const handleAskAIAboutNode = (e: Event) => {
      const { question } = (e as CustomEvent<{ nodeId: string; nodeLabel: string; question: string }>).detail;
      if (!question) return;
      setPendingAiQuestion(question);
      setActiveTab("qa");
      if (isCollapsed) setIsCollapsed(false);
    };
    window.addEventListener("repohawk-ask-ai-about-node", handleAskAIAboutNode);
    return () => window.removeEventListener("repohawk-ask-ai-about-node", handleAskAIAboutNode);
  }, [isCollapsed]);

  const handleAskAI = useCallback((question: string) => {
    setPendingAiQuestion(question);
    setActiveTab("qa");
  }, []);

  const clearPendingQuestion = useCallback(() => {
    setPendingAiQuestion(null);
  }, []);

  const onMouseMove = useCallback((e: MouseEvent) => {
    if (!isDragging.current) return;
    const dx = startX.current - e.clientX;
    const newWidth = Math.min(MAX_WIDTH, Math.max(MIN_WIDTH, startWidth.current + dx));
    setWidth(newWidth);
  }, []);

  const onMouseUp = useCallback(() => {
    if (!isDragging.current) return;
    isDragging.current = false;
    document.body.style.cursor = "";
    document.body.style.userSelect = "";
  }, []);

  useEffect(() => {
    document.addEventListener("mousemove", onMouseMove);
    document.addEventListener("mouseup", onMouseUp);
    return () => {
      document.removeEventListener("mousemove", onMouseMove);
      document.removeEventListener("mouseup", onMouseUp);
    };
  }, [onMouseMove, onMouseUp]);

  const onDragHandleMouseDown = (e: React.MouseEvent) => {
    if (isCollapsed) return;
    e.preventDefault();
    isDragging.current = true;
    startX.current = e.clientX;
    startWidth.current = width;
    document.body.style.cursor = "col-resize";
    document.body.style.userSelect = "none";
  };

  return (
    <aside
      ref={panelRef}
      className="relative flex flex-col border-l border-outline-variant bg-surface transition-[border] duration-150"
      style={{
        width: isCollapsed ? 48 : width,
        minWidth: isCollapsed ? 48 : MIN_WIDTH,
        maxWidth: isCollapsed ? 48 : MAX_WIDTH,
        flexShrink: 0,
      }}
    >
      {/* ── Drag handle (left edge) ── */}
      {!isCollapsed && (
        <div
          onMouseDown={onDragHandleMouseDown}
          className="absolute left-0 top-0 bottom-0 z-20 flex items-center justify-center"
          style={{ width: 8, cursor: "col-resize" }}
          title="Drag to resize"
        >
          <div
            className="h-12 rounded-full transition-opacity opacity-0 hover:opacity-100"
            style={{
              width: 3,
              background: "var(--outline-variant)",
              transition: "opacity 0.2s, background 0.2s",
            }}
            onMouseEnter={(e) => {
              (e.currentTarget as HTMLDivElement).style.background = "var(--primary)";
              (e.currentTarget as HTMLDivElement).style.opacity = "1";
            }}
            onMouseLeave={(e) => {
              (e.currentTarget as HTMLDivElement).style.background = "var(--outline-variant)";
              (e.currentTarget as HTMLDivElement).style.opacity = "0";
            }}
          />
        </div>
      )}

      {/* Collapse toggle */}
      <button
        onClick={() => setIsCollapsed(!isCollapsed)}
        className="absolute -left-3.5 top-16 bg-surface-low border border-outline-variant text-on-surface-variant hover:text-on-surface rounded-full p-1 shadow-md z-10 transition-colors"
        title={isCollapsed ? "Expand panel" : "Collapse panel"}
      >
        {isCollapsed ? <PanelRightOpen size={13} /> : <PanelRightClose size={13} />}
      </button>

      {!isCollapsed ? (
        <>
          {/* Tab header */}
          <div className="h-14 flex items-center px-3 border-b border-outline-variant flex-shrink-0">
            <div
              className="flex p-1 rounded-xl w-full gap-1"
              style={{ background: "color-mix(in srgb, var(--on-surface) 6%, transparent)" }}
            >
              <button
                onClick={() => setActiveTab("properties")}
                className={`flex-1 flex items-center justify-center gap-2 py-1.5 px-2 text-[13px] font-medium rounded-lg transition-all ${
                  activeTab === "properties"
                    ? "bg-surface text-on-surface shadow-sm"
                    : "text-on-surface-variant hover:text-on-surface"
                }`}
              >
                <LayoutTemplate size={13} />
                Properties
              </button>
              <button
                onClick={() => setActiveTab("qa")}
                className={`flex-1 flex items-center justify-center gap-2 py-1.5 px-2 text-[13px] font-medium rounded-lg transition-all ${
                  activeTab === "qa"
                    ? "bg-surface text-on-surface shadow-sm"
                    : "text-on-surface-variant hover:text-on-surface"
                }`}
              >
                <MessageSquare size={13} />
                QA Agent
              </button>
            </div>
          </div>

          {/* Panel content */}
          <div className="flex-1 overflow-hidden flex flex-col min-h-0">
            {activeTab === "properties" && (
              <>
                {selectedNode ? (
                  <NodeProperties key={selectedNode.id} node={selectedNode} onAskAI={handleAskAI} />
                ) : (
                  <div className="flex flex-1 flex-col items-center justify-center px-8 text-center">
                    <MousePointerClick size={24} strokeWidth={1.5} className="text-on-surface-variant" />
                    <p className="mt-3 text-[15px] text-on-surface">Pick a box on the map</p>
                    <p className="mt-1 text-[13px] leading-5 text-on-surface-variant">
                      You will see what it does, what it connects to and the files behind it.
                    </p>
                  </div>
                )}
              </>
            )}

            {activeTab === "qa" && (
              <div className="flex-1 flex flex-col min-h-0 overflow-hidden">
                <QAChatPanel
                  repoId={repoId}
                  validNodeIds={validNodeIds}
                  pendingQuestion={pendingAiQuestion}
                  onPendingQuestionConsumed={clearPendingQuestion}
                />
              </div>
            )}
          </div>
        </>
      ) : (
        /* Collapsed icon-only view */
        <div className="flex-1 flex flex-col items-center py-4 space-y-2 pt-16">
          <button
            onClick={() => { setActiveTab("properties"); setIsCollapsed(false); }}
            className={`p-2.5 rounded-xl transition-colors ${
              activeTab === "properties"
                ? "bg-surface-high text-on-surface"
                : "text-on-surface-variant hover-surface"
            }`}
            title="Properties"
          >
            <LayoutTemplate size={18} />
          </button>
          <button
            onClick={() => { setActiveTab("qa"); setIsCollapsed(false); }}
            className={`p-2.5 rounded-xl transition-colors ${
              activeTab === "qa"
                ? "bg-surface-high text-on-surface"
                : "text-on-surface-variant hover-surface"
            }`}
            title="QA Agent"
          >
            <MessageSquare size={18} />
          </button>
        </div>
      )}
    </aside>
  );
}
