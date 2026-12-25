"use client";

/**
 * QAChatPanel: chat about the repository
 *
 * Features:
 *  - Lightweight markdown renderer (code blocks, bold, lists, inline code)
 *  - Typing indicator with staggered bounce animation
 *  - Suggestion chips for onboarding (shown when chat is empty)
 *  - Source file pills → click to dispatch repohawk-highlight-node event
 *  - Node highlight pill → automatically fires on AI response with node ID
 *  - Auto-scroll, auto-resize textarea, keyboard shortcuts
 *  - Honest fallback: shows error messages cleanly without panic
 */

import React, { useState, useEffect, useRef, useCallback } from "react";
import {
  AlertCircle, ArrowUp, Check, ChevronDown, ChevronRight, ChevronUp, Clock, Copy,
  Crosshair, Gauge, History, RefreshCw, Search, Square, SquarePen, Trash2,
} from "lucide-react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { Prism as SyntaxHighlighter } from "react-syntax-highlighter";
import { vscDarkPlus } from "react-syntax-highlighter/dist/cjs/styles/prism";
import { sileo } from "sileo";
import StepList from "@/components/agents/StepList";

// ── Types ─────────────────────────────────────────────────────────────────────

interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  sourceFiles?: string[];
  steps?: string[];             // What the agent looked at while answering
  highlightNodeId?: string;
  codeRef?: { file: string; line_start: number; line_end: number };
  isLoading?: boolean;
  isStreaming?: boolean;        // True while tokens are still arriving
  isStopped?: boolean;          // True if user pressed Stop mid-stream
  isError?: boolean;
  isRateLimited?: boolean;      // True if HTTP 429 triggered
  retryAfterSeconds?: number;   // Seconds until rate limit expires
  timestamp: Date;
}

// ── Suggestion Chips ──────────────────────────────────────────────────────────

const SUGGESTIONS = [
  "What is the main entry point?",
  "Explain the core services layer",
  "What databases are used?",
  "How does authentication work?",
  "What external APIs are integrated?",
  "Describe the overall tech stack",
];

// ── Markdown Components ───────────────────────────────────────────────────────

function CollapsibleCodeBlock({ lang, code }: { lang: string; code: string }) {
  const [copied, setCopied] = useState(false);
  const [isExpanded, setIsExpanded] = useState(true);
  
  const copy = () => {
    navigator.clipboard.writeText(code).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const lineCount = code.split("\n").length;
  const isLarge = lineCount > 15;

  return (
    <div
      style={{
        margin: "8px 0",
        borderRadius: 10,
        background: "#1e1e1e",
        border: "1px solid var(--outline-variant)",
        overflow: "hidden",
      }}
    >
      {/* Header bar */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          padding: "4px 12px",
          borderBottom: "1px solid rgba(255, 255, 255, 0.1)",
          background: "rgba(0, 0, 0, 0.2)",
        }}
      >
        <span
          style={{
            fontSize: 9,
            fontWeight: 700,
            color: "rgba(255, 255, 255, 0.7)",
            textTransform: "uppercase",
            letterSpacing: "0.1em",
          }}
        >
          {lang || "code"}
        </span>
        <div style={{ display: "flex", gap: 12, alignItems: "center" }}>
          {isLarge && (
            <button
              onClick={() => setIsExpanded(!isExpanded)}
              style={{
                display: "flex",
                alignItems: "center",
                gap: 4,
                background: "none",
                border: "none",
                cursor: "pointer",
                color: "rgba(255, 255, 255, 0.7)",
                fontSize: 10,
                fontWeight: 600,
                transition: "color 0.2s",
                padding: "2px 0",
              }}
            >
              {isExpanded ? <ChevronUp size={11} /> : <ChevronDown size={11} />}
              {isExpanded ? "Collapse" : "Expand"}
            </button>
          )}
          <button
            onClick={copy}
            style={{
              display: "flex",
              alignItems: "center",
              gap: 4,
              background: "none",
              border: "none",
              cursor: "pointer",
              color: copied ? "#10b981" : "rgba(255, 255, 255, 0.7)",
              fontSize: 10,
              fontWeight: 600,
              transition: "color 0.2s",
              padding: "2px 0",
            }}
          >
            {copied ? <Check size={9} /> : <Copy size={9} />}
            {copied ? "Copied" : "Copy"}
          </button>
        </div>
      </div>
      
      {/* Code content */}
      <div 
        style={{ 
          maxHeight: isExpanded ? (isLarge ? "400px" : "none") : "0", 
          overflowY: "auto",
          transition: "max-height 0.3s ease-in-out",
          display: isExpanded ? "block" : "none",
        }}
      >
        <SyntaxHighlighter
          style={vscDarkPlus as any}
          language={lang || "text"}
          PreTag="div"
          customStyle={{
            margin: 0,
            padding: "10px 14px",
            background: "transparent",
            fontSize: 11,
            fontFamily: "'JetBrains Mono', 'Fira Code', monospace",
            color: "#e2e8f0",
          }}
        >
          {code}
        </SyntaxHighlighter>
      </div>
      
      {isLarge && !isExpanded && (
        <div 
          style={{ 
            padding: "8px 14px", 
            fontSize: 11, 
            color: "rgba(255, 255, 255, 0.5)",
            fontStyle: "italic" 
          }}
        >
          {lineCount} lines hidden...
        </div>
      )}
    </div>
  );
}

const MarkdownComponents: import("react-markdown").Components = {
  p: ({ children }) => (
    <p style={{ fontSize: 12.5, color: "var(--on-surface-variant)", lineHeight: 1.7, margin: "4px 0", wordBreak: "break-word", overflowWrap: "anywhere" }}>
      {children}
    </p>
  ),
  a: ({ href, children }) => (
    <a href={href} target="_blank" rel="noreferrer" style={{ color: "var(--primary)", textDecoration: "underline", wordBreak: "break-word" }}>
      {children}
    </a>
  ),
  table: ({ children, ...props }: any) => (
    <div
      style={{
        width: "100%",
        maxWidth: "100%",
        overflowX: "auto",
        margin: "12px 0 16px",
        borderRadius: 10,
        border: "1px solid var(--outline-variant)",
        background: "color-mix(in srgb, var(--surface-container-highest) 35%, transparent)",
        boxShadow: "0 2px 10px rgba(0,0,0,0.18)",
        scrollbarWidth: "thin",
        scrollbarColor: "color-mix(in srgb, var(--primary) 30%, transparent) transparent",
        WebkitOverflowScrolling: "touch",
      }}
    >
      <table
        style={{
          width: "100%",
          minWidth: "max-content",
          borderCollapse: "separate",
          borderSpacing: 0,
          fontSize: 12,
          textAlign: "left",
          lineHeight: 1.55,
        }}
        {...props}
      >
        {children}
      </table>
    </div>
  ),
  thead: ({ children, ...props }: any) => (
    <thead
      style={{
        background: "color-mix(in srgb, var(--surface-container-highest) 90%, transparent)",
        borderBottom: "1px solid var(--outline-variant)",
      }}
      {...props}
    >
      {children}
    </thead>
  ),
  tbody: ({ children, ...props }: any) => (
    <tbody {...props}>
      {children}
    </tbody>
  ),
  tr: ({ children, ...props }: any) => (
    <tr
      style={{
        borderBottom: "1px solid color-mix(in srgb, var(--outline-variant) 40%, transparent)",
        transition: "background 0.15s ease",
      }}
      onMouseEnter={(e) => {
        (e.currentTarget as HTMLTableRowElement).style.background =
          "color-mix(in srgb, var(--primary) 7%, transparent)";
      }}
      onMouseLeave={(e) => {
        (e.currentTarget as HTMLTableRowElement).style.background = "transparent";
      }}
      {...props}
    >
      {children}
    </tr>
  ),
  th: ({ children, ...props }: any) => (
    <th
      style={{
        padding: "9px 13px",
        fontWeight: 700,
        color: "var(--on-surface)",
        fontSize: 11.5,
        letterSpacing: "0.02em",
        whiteSpace: "nowrap",
        borderRight: "1px solid color-mix(in srgb, var(--outline-variant) 30%, transparent)",
        borderBottom: "1px solid var(--outline-variant)",
      }}
      {...props}
    >
      {children}
    </th>
  ),
  td: ({ children, ...props }: any) => (
    <td
      style={{
        padding: "8px 13px",
        color: "var(--on-surface-variant)",
        fontSize: 11.5,
        lineHeight: 1.6,
        verticalAlign: "top",
        wordBreak: "break-word",
        overflowWrap: "anywhere",
        borderRight: "1px solid color-mix(in srgb, var(--outline-variant) 25%, transparent)",
        borderBottom: "1px solid color-mix(in srgb, var(--outline-variant) 25%, transparent)",
      }}
      {...props}
    >
      {children}
    </td>
  ),
  ul: ({ children }) => (
    <ul style={{ margin: "5px 0", paddingLeft: 18, listStyle: "disc" }}>
      {children}
    </ul>
  ),
  ol: ({ children }) => (
    <ol style={{ margin: "5px 0", paddingLeft: 20, listStyle: "decimal" }}>
      {children}
    </ol>
  ),
  li: ({ children }) => <li className="mb-1 pl-0.5 leading-[1.6] marker:text-on-surface-variant" style={{ overflowWrap: "anywhere" }}>{children}</li>,
  h1: ({ children }) => <div style={{ fontSize: 16, fontWeight: 600, color: "var(--on-surface)", marginTop: 14, marginBottom: 6, borderBottom: "1px solid rgba(255,255,255,0.1)", paddingBottom: 4, wordBreak: "break-word", overflowWrap: "anywhere" }}>{children}</div>,
  h2: ({ children }) => <div style={{ fontSize: 15, fontWeight: 600, color: "var(--on-surface)", marginTop: 14, marginBottom: 6, borderBottom: "1px solid rgba(255,255,255,0.1)", paddingBottom: 4, wordBreak: "break-word", overflowWrap: "anywhere" }}>{children}</div>,
  h3: ({ children }) => <div style={{ fontSize: 14, fontWeight: 600, color: "var(--on-surface)", marginTop: 14, marginBottom: 6, wordBreak: "break-word", overflowWrap: "anywhere" }}>{children}</div>,
  h4: ({ children }) => <div style={{ fontSize: 13, fontWeight: 600, color: "var(--on-surface)", marginTop: 14, marginBottom: 6, wordBreak: "break-word", overflowWrap: "anywhere" }}>{children}</div>,
  strong: ({ children }) => <strong style={{ color: "var(--on-surface)", fontWeight: 700 }}>{children}</strong>,
  code({ node, inline, className, children, ...props }: any) {
    const match = /language-(\w+)/.exec(className || "");
    const lang = match ? match[1] : "";
    const code = String(children).replace(/\n$/, "");
    
    if (!inline && match) {
      return <CollapsibleCodeBlock lang={lang} code={code} />;
    }
    
    return (
      <code
        style={{
          background: "color-mix(in srgb, var(--primary) 15%, transparent)",
          color: "var(--primary)",
          padding: "1px 5px",
          borderRadius: 4,
          fontFamily: "'JetBrains Mono', 'Fira Code', monospace",
          fontSize: 11.5,
          wordBreak: "break-word",
          overflowWrap: "anywhere",
        }}
        {...props}
      >
        {children}
      </code>
    );
  },
};

// ── Typing Indicator ──────────────────────────────────────────────────────────

function TypingIndicator() {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 5, padding: "4px 0" }}>
      {[0, 1, 2].map((i) => (
        <div
          key={i}
          style={{
            width: 6,
            height: 6,
            borderRadius: "50%",
            background: "var(--primary)",
            animation: `rh-typingBounce 1.3s ease-in-out ${i * 0.22}s infinite`,
          }}
        />
      ))}
    </div>
  );
}

const FAILED: Record<number, string> = {
  401: "Your session has ended. Sign in again, then ask your question.",
  404: "This repository is no longer here. Open another one from the dashboard.",
};

// ── Rate limit notice ─────────────────────────────────────────────────────────

function RateLimitNotice({ seconds }: { seconds: number }) {
  const [left, setLeft] = useState(seconds);

  useEffect(() => {
    if (left <= 0) return;
    const timer = setTimeout(() => setLeft(left - 1), 1000);
    return () => clearTimeout(timer);
  }, [left]);

  return (
    <div className="flex gap-3 rounded-xl border border-outline-variant bg-surface-low p-3.5 text-[13px] leading-5">
      <Clock size={16} className="mt-0.5 shrink-0 text-on-surface-variant" />
      <p className="text-on-surface">
        {left > 0 ? (
          <>
            You are asking faster than RepoHawk can answer. You can ask again in{" "}
            <span className="font-medium tabular-nums">{left} seconds</span>.
          </>
        ) : (
          "You can ask again now."
        )}
      </p>
    </div>
  );
}

// ── Message Bubble ────────────────────────────────────────────────────────────

function describeStep(name: string, args: Record<string, string>): string {
  if (name === "search_code") return `Searched the code for “${args.query}”`;
  if (name === "search_text") return `Looked up “${args.text}”`;
  if (name === "read_file") return `Read ${args.path}`;
  if (name === "list_files") return `Listed ${args.folder || "the repository"}`;
  if (name === "get_architecture") return "Checked the architecture";
  return name;
}

function MessageBubble({
  message,
  onHighlightNode,
  onRetry,
}: {
  message: ChatMessage;
  onHighlightNode: (id: string) => void;
  onRetry?: () => void;
}) {
  const [isCopied, setIsCopied] = useState(false);

  const handleCopy = useCallback(() => {
    if (!message.content) return;
    navigator.clipboard.writeText(message.content).then(() => {
      setIsCopied(true);
      setTimeout(() => setIsCopied(false), 1500);
    }).catch(() => {
      // Fallback for browsers without clipboard API
      const el = document.createElement("textarea");
      el.value = message.content;
      document.body.appendChild(el);
      el.select();
      document.execCommand("copy");
      document.body.removeChild(el);
      setIsCopied(true);
      setTimeout(() => setIsCopied(false), 1500);
    });
  }, [message.content]);

  if (message.role === "user") {
    return (
      <p className="mb-5 ml-auto w-fit max-w-[88%] rounded-2xl rounded-br-md bg-surface-high px-3.5 py-2.5 text-[13.5px] leading-5 text-on-surface [overflow-wrap:anywhere]">
        {message.content}
      </p>
    );
  }

  const steps = message.steps ?? [];
  const working = !!message.isLoading && !message.content;

  return (
    <div className="mb-7 min-w-0 text-[13.5px]">
      {steps.length > 0 && (
        <details open={working || undefined} className="group mb-3">
          <summary className="flex w-fit cursor-pointer list-none items-center gap-1.5 text-xs text-on-surface-variant hover:text-on-surface [&::-webkit-details-marker]:hidden">
            <ChevronRight size={13} className="transition-transform group-open:rotate-90" />
            {working ? "Looking through the code" : `Checked the code in ${steps.length} ${steps.length === 1 ? "step" : "steps"}`}
          </summary>
          <div className="mt-3">
            <StepList
              steps={steps.map((text, i) => ({
                text,
                state: working && i === steps.length - 1 ? "now" : "done",
              }))}
            />
          </div>
        </details>
      )}

      {message.isRateLimited ? (
        <RateLimitNotice seconds={message.retryAfterSeconds || 30} />
      ) : working ? (
        steps.length === 0 && <TypingIndicator />
      ) : message.isError ? (
        <div role="alert" className="flex gap-3 rounded-xl border border-outline-variant bg-surface-low p-3.5">
          <AlertCircle size={16} className="mt-0.5 shrink-0 text-[#d98a00]" />
          <div className="min-w-0 text-[13px] leading-5">
            <p className="text-on-surface">{message.content}</p>
            {onRetry && (
              <button
                type="button"
                onClick={onRetry}
                className="mt-2.5 inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-outline-variant px-2.5 py-1.5 text-xs font-medium text-on-surface hover:bg-surface-high"
              >
                <RefreshCw size={12} /> Ask again
              </button>
            )}
          </div>
        </div>
      ) : (
        <div className="min-w-0 [overflow-wrap:break-word]">
          <ReactMarkdown remarkPlugins={[remarkGfm]} components={MarkdownComponents}>
            {message.content}
          </ReactMarkdown>
          {message.isStreaming && message.content && (
            <span aria-hidden className="ml-0.5 inline-block h-[13px] w-[2px] animate-pulse rounded-full bg-on-surface align-[-2px]" />
          )}
        </div>
      )}

      {!message.isLoading && !message.isStreaming && !message.isError && !message.isRateLimited && message.content && (
        <div className="mt-2 -ml-2 flex flex-wrap items-center gap-1">
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-2 py-1.5 text-xs text-on-surface-variant hover:bg-surface-high hover:text-on-surface"
          >
            {isCopied ? <Check size={13} /> : <Copy size={13} />}
            {isCopied ? "Copied" : "Copy"}
          </button>
          {message.highlightNodeId && (
            <button
              type="button"
              onClick={() => onHighlightNode(message.highlightNodeId!)}
              className="inline-flex min-w-0 cursor-pointer items-center gap-1.5 rounded-lg px-2 py-1.5 text-xs text-on-surface-variant hover:bg-surface-high hover:text-on-surface"
            >
              <Crosshair size={13} className="shrink-0" />
              <span className="truncate">Show {message.highlightNodeId === "." ? "the root" : message.highlightNodeId} on the map</span>
            </button>
          )}
        </div>
      )}
    </div>
  );
}

const iconButton =
  "flex size-8 cursor-pointer items-center justify-center rounded-lg text-on-surface-variant hover:bg-surface-high hover:text-on-surface";

// ── Main QA Chat Panel ────────────────────────────────────────────────────────

export default function QAChatPanel({
  repoId,
  validNodeIds = [],
  pendingQuestion,
  onPendingQuestionConsumed,
}: {
  repoId: string;
  validNodeIds?: string[];
  pendingQuestion?: string | null;
  onPendingQuestionConsumed?: () => void;
}) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [repoName, setRepoName] = useState<string | null>(null);
  const [repoOwner, setRepoOwner] = useState<string | null>(null);
  // Session ID is now server-issued. We start with the localStorage value
  // (if any) and replace it on the first SSE `session` event.
  const [sessionId, setSessionId] = useState<string | null>(() => {
    if (typeof window === "undefined") return null;
    try {
      return window.localStorage.getItem(`repohawk:chat:session:${repoId}`);
    } catch {
      return null;
    }
  });
  const [isLoading, setIsLoading] = useState(false);
  const [isLoadingHistory, setIsLoadingHistory] = useState(true);
  const [rateLimitCooldown, setRateLimitCooldown] = useState<number>(0);

  useEffect(() => {
    if (rateLimitCooldown <= 0) return;
    const timer = setInterval(() => {
      setRateLimitCooldown((prev) => {
        if (prev <= 1) {
          clearInterval(timer);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [rateLimitCooldown]);

  const [metricsOpen, setMetricsOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  // Incremented when we explicitly want to reload the current session's messages
  // (e.g. user clicked the same session again in history). Acts as a dependency
  // trigger without mangling sessionId.
  const reloadCounter = useRef(0);
  const [reloadTick, setReloadTick] = useState(0);
  const autoResumedRepos = useRef<Set<string>>(new Set());
  // Tracks session IDs that were just issued by the server during an active
  // streaming request. We must NOT load history for these because the answer
  // hasn't been persisted yet and would overwrite the optimistic UI.
  const streamingIssuedSessionId = useRef<string | null>(null);
  // Set to true when the user explicitly clicks "New Chat" (+ button).
  // Prevents the loadHistory effect from showing a loading spinner or
  // auto-resuming the previous session on that single run.
  const explicitNewSessionRef = useRef(false);
  const hasMessages = messages.length > 0;

  // Fetch repo metadata for the context chip above the input
  useEffect(() => {
    let cancelled = false;
    fetch(`/api/repos/${repoId}`)
      .then((r) => r.ok ? r.json() : null)
      .then((data) => {
        if (!cancelled && data) {
          setRepoName(data.name || null);
          setRepoOwner(data.owner || null);
        }
      })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [repoId]);

  // Persist the session_id to localStorage whenever it changes
  useEffect(() => {
    if (typeof window === "undefined" || !sessionId) return;
    try {
      window.localStorage.setItem(`repohawk:chat:session:${repoId}`, sessionId);
    } catch {}
  }, [sessionId, repoId]);

  // Load existing history on mount and when sessionId changes
  useEffect(() => {
    let cancelled = false;
    async function loadHistory() {
      if (!sessionId) {
        // If the user explicitly started a new session (clicked +), skip
        // auto-resume and immediately show the empty state.
        if (explicitNewSessionRef.current) {
          explicitNewSessionRef.current = false; // consume the flag
          if (!cancelled) setIsLoadingHistory(false);
          return;
        }
        if (!autoResumedRepos.current.has(repoId)) {
          autoResumedRepos.current.add(repoId);
          // Auto-resume logic: if no session is active, fetch the latest one for this repo
          try {
            const r = await fetch(`/api/chat/sessions?repo_id=${encodeURIComponent(repoId)}`);
            if (r.ok) {
              const data = await r.json();
              if (!cancelled && data.sessions && data.sessions.length > 0) {
                setSessionId(data.sessions[0].id);
                return; // The effect will re-run with the new sessionId
              }
            }
          } catch (err) {
            console.warn("Failed to auto-resume session:", err);
          }
        }
        if (!cancelled) setIsLoadingHistory(false);
        return;
      }

      // Bug fix: If this sessionId was just issued by the server during an
      // active streaming request, the answer hasn't been persisted yet.
      // Loading history now would overwrite the optimistic streaming messages
      // with an incomplete server snapshot. Skip and let the stream finish.
      if (streamingIssuedSessionId.current === sessionId) {
        if (!cancelled) setIsLoadingHistory(false);
        return;
      }

      try {
        const r = await fetch(
          `/api/chat/sessions/${repoId}/${sessionId}/messages`
        );
        if (!r.ok) {
          console.warn(`Failed to load messages for session ${sessionId}: ${r.status}`);
          if (!cancelled) setIsLoadingHistory(false);
          return;
        }
        const data = await r.json();
        const msgs = (data.messages || []).map((m: any) => ({
          id: m.created_at || crypto.randomUUID(),
          role: m.role as "user" | "assistant",
          content: m.content || "",
          sourceFiles: m.source_files || undefined,
          highlightNodeId: m.highlight_node_id || undefined,
          codeRef: m.code_ref || undefined,
          timestamp: new Date(m.created_at || Date.now()),
        }));
        if (!cancelled) setMessages(msgs);
      } catch (err) {
        console.warn("Failed to load chat history:", err);
      } finally {
        if (!cancelled) setIsLoadingHistory(false);
      }
    }
    setIsLoadingHistory(true);
    loadHistory();
    return () => { cancelled = true; };
  }, [repoId, sessionId, reloadTick]);

  // Smooth scroll to bottom on new messages
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  // Start a new conversation: clear the session id and messages
  const startNewSession = useCallback(() => {
    if (typeof window !== "undefined") {
      try {
        window.localStorage.removeItem(`repohawk:chat:session:${repoId}`);
      } catch {}
    }
    // Reset the streaming-issued session tracker so future streams work correctly
    streamingIssuedSessionId.current = null;
    // Signal loadHistory to skip auto-resume and loading spinner on the next run
    explicitNewSessionRef.current = true;
    // Remove from autoResumedRepos so the next "new session" state is clean
    autoResumedRepos.current.delete(repoId);
    setSessionId(null);
    setMessages([]);
    // Immediately mark history as not loading — we're starting fresh, no
    // server data needed. This fixes the two-click bug where the loading
    // overlay hid the suggestions panel after the first click.
    setIsLoadingHistory(false);
  }, [repoId]);

  // Auto-resize textarea as user types
  const handleInputChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    setInput(e.target.value);
    const el = e.target;
    el.style.height = "auto";
    el.style.height = Math.min(el.scrollHeight, 110) + "px";
  };

  // Dispatch canvas highlight event
  const handleHighlightNode = useCallback((nodeId: string) => {
    window.dispatchEvent(
      new CustomEvent("repohawk-highlight-node", { detail: { nodeId } })
    );
  }, []);

  // Auto-fire pending question from Properties panel "Ask AI" button
  useEffect(() => {
    if (!pendingQuestion || isLoading) return;
    sendMessage(pendingQuestion);
    onPendingQuestionConsumed?.();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingQuestion]);

  // Guess node ID from a file path for source pill clicks
  // Send a message to the QA API (streaming version, commit 7).
  // Reads SSE frames from /api/chat and incrementally appends tokens to the
  // assistant bubble. Cancellable via AbortController.
  const abortRef = useRef<AbortController | null>(null);
  const sendMessage = useCallback(
    async (query: string) => {
      if (!query.trim() || isLoading) return;

      const userMsg: ChatMessage = {
        id: crypto.randomUUID(),
        role: "user",
        content: query.trim(),
        timestamp: new Date(),
      };

      const assistantId = crypto.randomUUID();
      const loadingMsg: ChatMessage = {
        id: assistantId,
        role: "assistant",
        content: "",
        isLoading: true,
        isStreaming: true,
        timestamp: new Date(),
      };

      setMessages((prev) => [...prev, userMsg, loadingMsg]);
      setInput("");
      if (textareaRef.current) {
        textareaRef.current.style.height = "auto";
      }
      setIsLoading(true);

      // Cancel any in-flight request
      abortRef.current?.abort();
      const ctrl = new AbortController();
      abortRef.current = ctrl;

      // Collect sources/highlight as they arrive
      let collectedHighlight = "";
      let collectedCodeRef: any = undefined;
      let collectedSourceFiles: string[] = [];

      try {
        const res = await fetch("/api/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            repo_id: repoId,
            session_id: sessionId,    // null = server will create one
            query: query.trim(),
            valid_node_ids: validNodeIds,
          }),
          signal: ctrl.signal,
        });

        if (res.status === 429) {
          const errBody = await res.json().catch(() => ({}));
          const retrySecs = Number(errBody.retryAfter) || 30;
          setRateLimitCooldown(retrySecs);
          sileo.warning({
            title: "Too many questions at once",
            description: `You can ask again in ${retrySecs} seconds.`,
          });
          setMessages((prev) =>
            prev.map((m) =>
              m.id === assistantId
                ? {
                    ...m,
                    isLoading: false,
                    isStreaming: false,
                    isRateLimited: true,
                    retryAfterSeconds: retrySecs,
                    content:
                      errBody.error ||
                      `Rate limit reached. Please wait ${retrySecs}s for cooldown.`,
                  }
                : m
            )
          );
          return;
        }

        if (!res.ok || !res.body) {
          const errBody = await res.json().catch(() => ({}));
          console.error("Chat failed:", res.status, errBody);
          throw new Error(FAILED[res.status] ?? "RepoHawk could not answer this time. Ask again in a minute.");
        }

        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = "";
        let done = false;

        while (!done) {
          const { value, done: streamDone } = await reader.read();
          done = streamDone;
          if (value) {
            buffer += decoder.decode(value, { stream: true });

            // SSE frames are separated by double newlines
            const frames = buffer.split(/\r?\n\r?\n/);
            buffer = frames.pop() || "";   // last partial frame stays in buffer

            for (const frame of frames) {
              // Each frame is "data: <json>" or just a keep-alive ping
              const line = frame
                .split("\n")
                .find((l) => l.startsWith("data: "));
              if (!line) continue;
              const payload = line.slice(6).trim();
              if (!payload) continue;
              let event: any;
              try {
                event = JSON.parse(payload);
              } catch {
                continue;
              }

              if (event.type === "session" && event.session_id) {
                // Server-issued session id; persist it.
                // Mark it as streaming-issued so loadHistory skips overwriting
                // the optimistic messages while the stream is still in flight.
                if (!sessionId) {
                  streamingIssuedSessionId.current = event.session_id;
                  setSessionId(event.session_id);
                }
              } else if (event.type === "token" && event.delta) {
                setMessages((prev) =>
                  prev.map((m) =>
                    m.id === assistantId
                      ? {
                          ...m,
                          content: m.content + event.delta,
                          isLoading: false,
                          isStreaming: true,
                        }
                      : m
                  )
                );
              } else if (event.type === "tool") {
                const step = describeStep(event.name, event.args || {});
                setMessages((prev) =>
                  prev.map((m) =>
                    m.id === assistantId ? { ...m, steps: [...(m.steps || []), step] } : m
                  )
                );
              } else if (event.type === "sources") {
                collectedHighlight = event.highlight_node_id || "";
                collectedCodeRef = event.code_ref;
                collectedSourceFiles = event.files || [];
              } else if (event.type === "done") {
                setMessages((prev) =>
                  prev.map((m) =>
                    m.id === assistantId
                      ? {
                          ...m,
                          isLoading: false,
                          isStreaming: false,
                          sourceFiles: collectedSourceFiles,
                          highlightNodeId: collectedHighlight || undefined,
                          codeRef: collectedCodeRef,
                        }
                      : m
                  )
                );
                if (collectedHighlight) {
                  setTimeout(() => handleHighlightNode(collectedHighlight), 200);
                }
              } else if (event.type === "error") {
                setMessages((prev) =>
                  prev.map((m) =>
                    m.id === assistantId
                      ? {
                          ...m,
                          isLoading: false,
                          isStreaming: false,
                          isError: true,
                          content:
                            m.content ||
                            event.message ||
                            "Something went wrong during streaming.",
                        }
                      : m
                  )
                );
              }
            }
          }
        }
      } catch (err: any) {
        if (err?.name === "AbortError") {
          // User pressed Stop — mark the bubble as stopped
          setMessages((prev) =>
            prev.map((m) =>
              m.id === assistantId
                ? {
                    ...m,
                    isLoading: false,
                    isStreaming: false,
                    isStopped: true,
                    content:
                      m.content + (m.content
                        ? "\n\n---\n*You stopped this answer, so it may be incomplete.*"
                        : "*You stopped this answer before it began.*"),
                  }
                : m
            )
          );
          return;
        }
        const errorMsg: ChatMessage = {
          id: assistantId,
          role: "assistant",
          content:
            err instanceof TypeError
              ? "RepoHawk could not be reached. Check your connection, then ask again."
              : err.message,
          isError: true,
          timestamp: new Date(),
        };
        setMessages((prev) =>
          prev.map((m) => (m.id === assistantId ? errorMsg : m))
        );
      } finally {
        setIsLoading(false);
        // Stream is done — clear the streaming-issued guard so subsequent
        // history loads (e.g. clicking the session in history panel) work normally.
        streamingIssuedSessionId.current = null;
      }
    },
    [repoId, sessionId, isLoading, rateLimitCooldown, handleHighlightNode]
  );

  // Stop the in-flight request (commit 7)
  const stopGeneration = useCallback(() => {
    abortRef.current?.abort();
  }, []);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      sendMessage(input);
    }
  };

  return (
    <>
      {/* Injected keyframe animations */}
      <style>{`
        @keyframes rh-typingBounce {
          0%, 60%, 100% { transform: translateY(0); opacity: 0.35; }
          30% { transform: translateY(-6px); opacity: 1; }
        }
        @keyframes rh-spin {
          to { transform: rotate(360deg); }
        }
      `}</style>

      <div
        style={{
          display: "flex",
          flexDirection: "column",
          height: "100%",
          overflow: "hidden",
        }}
      >
        {/* ── Top Header ────────────────────────────────────────────── */}
        <div className="flex h-11 shrink-0 items-center gap-1 pr-2 pl-4">
          <p className="min-w-0 flex-1 truncate text-[13px] text-on-surface-variant">
            {repoName || "This repository"}
          </p>
          {sessionId && (
            <button type="button" onClick={() => setMetricsOpen(true)} title="Speed of each answer" aria-label="Speed of each answer" className={iconButton}>
              <Gauge size={16} />
            </button>
          )}
          <button type="button" onClick={() => setHistoryOpen(true)} title="Earlier chats" aria-label="Earlier chats" className={iconButton}>
            <History size={16} />
          </button>
          <button type="button" onClick={startNewSession} title="New chat" aria-label="New chat" className={iconButton}>
            <SquarePen size={16} />
          </button>
        </div>

        {/* ── Loading history on mount ─────────────────────────── */}
        {isLoadingHistory && !hasMessages && (
          <div
            style={{
              flex: 1,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              color: "var(--on-surface-variant)",
              fontSize: 11.5,
            }}
          >
            <RefreshCw
              size={12}
              style={{ animation: "rh-spin 1s linear infinite", marginRight: 8 }}
            />
            Loading previous conversation…
          </div>
        )}

        {/* ── Empty state / Suggestions ─────────────────────────── */}
        {!isLoadingHistory && !hasMessages && (
          <div className="flex flex-1 flex-col justify-end overflow-y-auto px-4 pb-3">
            <h2 className="text-xl leading-7 tracking-[-0.025em] text-on-surface">Ask about this code</h2>
            <p className="mt-1 text-[13px] leading-5 text-on-surface-variant">
              RepoHawk opens the files that matter and shows you where each answer comes from.
            </p>
            <ul className="mt-5 -mx-2">
              {SUGGESTIONS.map((s) => (
                <li key={s} className="border-t border-outline-variant/70 first:border-t-0">
                  <button
                    type="button"
                    onClick={() => sendMessage(s)}
                    className="group flex w-full cursor-pointer items-center justify-between gap-3 rounded-lg px-2 py-2.5 text-left text-[13px] text-on-surface hover:bg-surface-high"
                  >
                    {s}
                    <ArrowUp size={14} className="shrink-0 rotate-45 text-on-surface-variant opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100" />
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}

        {/* ── Messages list ─────────────────────────────────────── */}
        {hasMessages && (
          <div
            style={{
              flex: 1,
              minHeight: 0,
              minWidth: 0,
              overflowY: "auto",
              overflowX: "hidden",
              padding: "12px 16px 8px",
              scrollbarWidth: "thin",
              scrollbarColor: "var(--outline-variant) transparent",
            }}
          >
            {messages.map((msg, i) => (
              <MessageBubble
                key={msg.id}
                message={msg}
                onHighlightNode={handleHighlightNode}
                onRetry={
                  i === messages.length - 1 && !isLoading && messages[i - 1]?.role === "user"
                    ? () => sendMessage(messages[i - 1].content)
                    : undefined
                }
              />
            ))}
            <div ref={messagesEndRef} style={{ height: 16, minHeight: 16 }} />
          </div>
        )}

        {/* ── Input area ────────────────────────────────────────── */}
        <div className="shrink-0 px-3 pt-1 pb-3">
          <div className="rounded-2xl border border-outline-variant bg-surface-lowest p-2 shadow-sm shadow-black/5 transition-colors focus-within:border-outline">
            <textarea
              ref={textareaRef}
              value={input}
              onChange={handleInputChange}
              onKeyDown={handleKeyDown}
              disabled={rateLimitCooldown > 0}
              aria-label="Your question"
              placeholder={rateLimitCooldown > 0 ? `You can ask again in ${rateLimitCooldown} seconds` : "Ask how something works"}
              rows={1}
              className="block max-h-[110px] min-h-6 w-full resize-none overflow-y-auto bg-transparent px-2 pt-1.5 text-[13.5px] leading-5 text-on-surface outline-none! placeholder:text-on-surface-variant disabled:cursor-not-allowed"
            />
            <div className="mt-1.5 flex items-center justify-between gap-2 pl-2">
              <span className="text-[11px] text-on-surface-variant">Shift + Enter for a new line</span>
              {isLoading ? (
                <button type="button" onClick={stopGeneration} title="Stop" aria-label="Stop" className="flex size-8 cursor-pointer items-center justify-center rounded-full bg-on-surface text-surface">
                  <Square size={11} fill="currentColor" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => sendMessage(input)}
                  disabled={!input.trim() || rateLimitCooldown > 0}
                  title="Send"
                  aria-label="Send"
                  className="flex size-8 cursor-pointer items-center justify-center rounded-full bg-on-surface text-surface transition-colors disabled:cursor-default disabled:bg-on-surface/10 disabled:text-on-surface-variant"
                >
                  <ArrowUp size={16} strokeWidth={2.25} />
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Metrics modal (commit 8) */}
      {metricsOpen && (
        <MetricsModal
          sessionId={sessionId}
          onClose={() => setMetricsOpen(false)}
        />
      )}

      {/* History modal */}
      {historyOpen && (
        <ChatHistoryModal
          repoId={repoId}
          repoName={repoName}
          repoOwner={repoOwner}
          currentSessionId={sessionId}
          onClose={() => setHistoryOpen(false)}
          onSelectSession={(id) => {
            // Persist selected session to localStorage so reloads resume correctly
            try {
              window.localStorage.setItem(`repohawk:chat:session:${repoId}`, id);
            } catch {}
            if (id === sessionId) {
              // Same session clicked — bump reloadTick to force the useEffect to
              // re-fetch messages without mangling sessionId (avoids auto-resume race).
              setMessages([]);
              reloadCounter.current += 1;
              setReloadTick(reloadCounter.current);
            } else {
              setSessionId(id);
              setMessages([]);
              setIsLoadingHistory(true);
            }
            setHistoryOpen(false);
          }}
          onDeleteSession={(deletedId) => {
            // If user deleted the currently active session, reset to a clean state
            if (deletedId === sessionId) {
              startNewSession();
            }
          }}
        />
      )}
    </>
  );
}

// ── Metrics Modal (commit 8) ──────────────────────────────────────────────────

interface MetricsRow {
  id: string;
  question: string;
  num_chunks_retrieved: number;
  num_chunks_kept: number;
  answer_length_chars: number;
  highlight_node_id: string | null;
  highlight_hit: boolean;
  latency_total_ms: number;
  latency_retrieval_ms: number;
  latency_llm_ms: number;
  created_at: string | null;
  error: string | null;
}

function MetricsModal({
  sessionId,
  onClose,
}: {
  sessionId: string | null;
  onClose: () => void;
}) {
  const [rows, setRows] = useState<MetricsRow[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!sessionId) return;
    let cancelled = false;
    (async () => {
      try {
        const r = await fetch(
          `/api/chat/metrics?session_id=${encodeURIComponent(sessionId)}`
        );
        if (!r.ok) return;
        const data = await r.json();
        if (!cancelled) setRows(data.metrics || []);
      } catch (err) {
        console.warn("Failed to load metrics:", err);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [sessionId]);

  return (
    <div
      onClick={onClose}
      style={{
        position: "fixed",
        inset: 0,
        background: "rgba(0,0,0,0.6)",
        zIndex: 9999,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: 16,
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          background: "var(--surface-container-high)",
          border: "1px solid var(--outline-variant)",
          borderRadius: 14,
          maxWidth: 600,
          width: "100%",
          maxHeight: "85vh",
          overflow: "auto",
          padding: 18,
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            marginBottom: 14,
          }}
        >
          <h3 style={{ margin: 0, fontSize: 14, color: "var(--on-surface)", fontWeight: 700 }}>
            Speed of each answer
          </h3>
          <button
            onClick={onClose}
            aria-label="Close metrics"
            style={{
              background: "transparent",
              border: "none",
              color: "var(--on-surface-variant)",
              cursor: "pointer",
              fontSize: 18,
              lineHeight: 1,
            }}
          >
            ×
          </button>
        </div>

        {loading ? (
          <p style={{ color: "var(--on-surface-variant)", fontSize: 12, textAlign: "center", padding: 24 }}>
            Loading…
          </p>
        ) : rows.length === 0 ? (
          <p style={{ color: "var(--on-surface-variant)", fontSize: 12, textAlign: "center", padding: 24 }}>
            Nothing to show yet. Ask a question first.
          </p>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            {rows.map((r) => (
              <div
                key={r.id}
                style={{
                  background: "color-mix(in srgb, var(--on-surface) 5%, transparent)",
                  border: "1px solid var(--outline-variant)",
                  borderRadius: 8,
                  padding: "9px 11px",
                }}
              >
                <p
                  style={{
                    margin: "0 0 4px",
                    fontSize: 11.5,
                    color: "var(--on-surface-variant)",
                    fontWeight: 600,
                    lineHeight: 1.4,
                  }}
                >
                  {r.question.length > 80 ? r.question.slice(0, 80) + "…" : r.question}
                </p>
                <div
                  style={{
                    display: "flex",
                    flexWrap: "wrap",
                    gap: 8,
                    fontSize: 10,
                    color: "var(--on-surface-variant)",
                  }}
                >
                  <span>{(r.latency_total_ms / 1000).toFixed(1)} seconds</span>
                  <span>{r.num_chunks_kept} of {r.num_chunks_retrieved} pieces of code used</span>
                  {r.error && <span className="text-rose-500">Failed</span>}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

// ── Chat History Modal ────────────────────────────────────────────────────────

interface ChatSession {
  id: string;
  repo_id: string;
  created_at: string;
  updated_at: string;
  title?: string;
}

function ChatHistoryModal({
  repoId,
  repoName,
  repoOwner,
  currentSessionId,
  onClose,
  onSelectSession,
  onDeleteSession,
}: {
  repoId: string;
  repoName: string | null;
  repoOwner: string | null;
  currentSessionId: string | null;
  onClose: () => void;
  onSelectSession: (sessionId: string) => void;
  onDeleteSession: (sessionId: string) => void;
}) {
  const [sessions, setSessions] = useState<ChatSession[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");

  const fetchSessions = useCallback(async () => {
    setLoading(true);
    try {
      const r = await fetch(`/api/chat/sessions?repo_id=${encodeURIComponent(repoId)}`);
      if (r.ok) {
        const data = await r.json();
        setSessions(data.sessions || []);
      }
    } catch (err) {
      console.warn("Failed to load sessions:", err);
    } finally {
      setLoading(false);
    }
  }, [repoId]);

  useEffect(() => {
    fetchSessions();
  }, [fetchSessions]);

  const deleteSession = async (e: React.MouseEvent, sessionId: string) => {
    e.stopPropagation();
    try {
      const r = await fetch(`/api/chat/sessions/${repoId}/${sessionId}`, {
        method: "DELETE",
      });
      if (r.ok) {
        onDeleteSession(sessionId);
        fetchSessions();
      } else {
        console.warn("Failed to delete session:", r.status);
      }
    } catch (err) {
      console.error("Delete session error:", err);
    }
  };

  const filteredSessions = sessions.filter((s) => {
    const q = searchQuery.toLowerCase();
    const title = s.title || "Untitled Conversation";
    return title.toLowerCase().includes(q) || s.id.toLowerCase().includes(q);
  });

  const timeAgo = (dateStr: string) => {
    const msPerMinute = 60 * 1000;
    const msPerHour = msPerMinute * 60;
    const msPerDay = msPerHour * 24;
    const msPerMonth = msPerDay * 30;

    // Backend stores UTC — parse correctly regardless of trailing Z
    const utcDateStr = dateStr.endsWith('Z') || dateStr.endsWith('+00:00') ? dateStr : dateStr + 'Z';
    const elapsed = Date.now() - new Date(utcDateStr).getTime();

    if (elapsed < 0) return "just now";
    if (elapsed < msPerMinute) return "just now";
    if (elapsed < msPerHour) return Math.round(elapsed / msPerMinute) + "m ago";
    if (elapsed < msPerDay) return Math.round(elapsed / msPerHour) + "h ago";
    if (elapsed < msPerMonth) return Math.round(elapsed / msPerDay) + "d ago";
    return Math.round(elapsed / msPerMonth) + "mo ago";
  };

  const displayRepo = repoOwner && repoName ? `${repoOwner}/${repoName}` : repoName || "RepoHawk";

  return (
    <div
      onClick={onClose}
      style={{
        position: "fixed",
        inset: 0,
        background: "rgba(0,0,0,0.6)",
        zIndex: 9999,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: 16,
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          background: "var(--surface-container)",
          border: "1px solid var(--outline-variant)",
          borderRadius: 16,
          maxWidth: 700,
          width: "100%",
          maxHeight: "85vh",
          display: "flex",
          flexDirection: "column",
          overflow: "hidden",
        }}
      >
        {/* Search Header */}
        <div style={{ padding: "16px 20px", borderBottom: "1px solid var(--outline-variant)" }}>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              background: "var(--surface-container-highest)",
              border: "1px solid var(--outline)",
              borderRadius: 8,
              padding: "8px 12px",
              gap: 10,
            }}
          >
            <Search size={18} color="var(--on-surface-variant)" />
            <input
              type="text"
              placeholder="Search all convos..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              style={{
                background: "transparent",
                border: "none",
                outline: "none",
                color: "var(--on-surface)",
                fontSize: 14,
                width: "100%",
              }}
            />
          </div>
        </div>

        {/* List Body */}
        <div style={{ padding: "16px 20px", overflowY: "auto", flex: 1 }}>
          {loading ? (
             <p style={{ color: "var(--on-surface-variant)", fontSize: 13, textAlign: "center", padding: 24 }}>
               Loading history...
             </p>
          ) : filteredSessions.length === 0 ? (
             <p style={{ color: "var(--on-surface-variant)", fontSize: 13, textAlign: "center", padding: 24 }}>
               No conversations found.
             </p>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
              {(() => {
                // Group sessions by date
                const groups: Record<string, typeof filteredSessions> = {
                  "Today": [],
                  "Yesterday": [],
                  "Previous 7 Days": [],
                  "Older": []
                };

                const today = new Date();
                const yesterday = new Date(today);
                yesterday.setDate(yesterday.getDate() - 1);
                const sevenDaysAgo = new Date(today);
                sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);

                filteredSessions.forEach((s) => {
                  const raw = s.updated_at || s.created_at;
                  const utcStr = raw.endsWith('Z') || raw.endsWith('+00:00') ? raw : raw + 'Z';
                  const d = new Date(utcStr);
                  if (d.toDateString() === today.toDateString()) {
                    groups["Today"].push(s);
                  } else if (d.toDateString() === yesterday.toDateString()) {
                    groups["Yesterday"].push(s);
                  } else if (d > sevenDaysAgo) {
                    groups["Previous 7 Days"].push(s);
                  } else {
                    groups["Older"].push(s);
                  }
                });

                return Object.entries(groups).map(([groupName, groupSessions]) => {
                  if (groupSessions.length === 0) return null;
                  return (
                    <div key={groupName} style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                      <p style={{ fontSize: 12, color: "var(--on-surface-variant)", fontWeight: 600, margin: "0 0 8px 8px" }}>
                        {groupName}
                      </p>
                      {groupSessions.map((s) => (
                        <div
                          key={s.id}
                          onClick={() => onSelectSession(s.id)}
                          style={{
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "space-between",
                            padding: "12px 16px",
                            borderRadius: 8,
                            cursor: "pointer",
                            transition: "background 0.15s",
                            background: currentSessionId === s.id
                              ? "color-mix(in srgb, var(--primary) 12%, transparent)"
                              : "transparent",
                            borderLeft: currentSessionId === s.id
                              ? "3px solid var(--primary)"
                              : "3px solid transparent",
                          }}
                          onMouseEnter={(e) => {
                            if (currentSessionId !== s.id) {
                              (e.currentTarget as HTMLDivElement).style.background = "var(--surface-container-highest)";
                            }
                          }}
                          onMouseLeave={(e) => {
                            if (currentSessionId !== s.id) {
                              (e.currentTarget as HTMLDivElement).style.background = "transparent";
                            }
                          }}
                        >
                          <div style={{ display: "flex", alignItems: "center", gap: 12, overflow: "hidden" }}>
                            <p style={{ margin: 0, fontSize: 14, color: "var(--on-surface)", fontWeight: 500, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                              {s.title || "Untitled Conversation"}
                            </p>
                            <span style={{ fontSize: 12, color: "var(--on-surface-variant)", whiteSpace: "nowrap" }}>
                              {displayRepo}
                            </span>
                          </div>
                          <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
                            <span style={{ fontSize: 12, color: "var(--on-surface-variant)", whiteSpace: "nowrap" }}>
                              {timeAgo(s.updated_at || s.created_at)}
                            </span>
                            <button
                              onClick={(e) => deleteSession(e, s.id)}
                              title="Delete Conversation"
                              style={{
                                background: "transparent",
                                border: "none",
                                cursor: "pointer",
                                color: "var(--on-surface-variant)",
                                padding: 0,
                              }}
                              onMouseEnter={(e) => {
                                (e.currentTarget as HTMLButtonElement).style.color = "rgba(244,63,94,1)";
                              }}
                              onMouseLeave={(e) => {
                                (e.currentTarget as HTMLButtonElement).style.color = "var(--on-surface-variant)";
                              }}
                            >
                              <Trash2 size={16} />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  );
                });
              })()}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
