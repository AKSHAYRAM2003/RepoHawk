"use client";

/**
 * Chat about one repository. The server writes each answer on its own, so this
 * panel only watches: it can close, come back and pick the answer up again.
 */

import React, { useState, useEffect, useLayoutEffect, useRef, useCallback } from "react";
import {
  AlertCircle, ArrowDown, ArrowUp, Check, ChevronRight, Clock, Copy,
  Crosshair, FileCode2, Gauge, History, Loader2, RefreshCw, Search, Square, SquarePen, Trash2,
} from "lucide-react";
import { sileo } from "sileo";
import StepList from "@/components/agents/StepList";
import ChatAnswer, { FileChip, useCopy } from "./ChatAnswer";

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
  accepted?: boolean;           // The server has stored the question, so asking again replaces it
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

const LOST = "The connection to RepoHawk was lost. Check your internet, then ask again.";

const blankAnswer = (id: string): ChatMessage => ({
  id, role: "assistant", content: "", steps: [], isLoading: true, isStreaming: true, timestamp: new Date(),
});

const FAILED: Record<number, string> = {
  401: "Your session has ended. Sign in again, then ask your question.",
  409: "RepoHawk is still answering your last question in this chat.",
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
  if (name === "get_architecture") return args.component ? `Checked ${args.component} on the map` : "Checked the architecture";
  return name;
}

/** The step as something happening now: "Read x" becomes "Reading x". */
function inProgress(step: string): string {
  const now: Record<string, string> = {
    Searched: "Searching", Looked: "Looking", Read: "Reading", Listed: "Listing", Checked: "Checking",
  };
  return step.replace(/^\w+/, (word) => now[word] ?? word);
}

function MessageBubble({
  message,
  repoUrl,
  onHighlightNode,
  onRetry,
}: {
  message: ChatMessage;
  repoUrl?: string;
  onHighlightNode: (id: string) => void;
  onRetry?: () => void;
}) {
  const { copied, copy } = useCopy(message.content);
  const [showSources, setShowSources] = useState(false);

  if (message.role === "user") {
    return (
      <p className="mb-6 ml-auto w-fit max-w-[88%] rounded-[20px] bg-surface-high px-4 py-2.5 text-[14.5px] leading-[1.55] whitespace-pre-wrap text-on-surface [overflow-wrap:anywhere]">
        {message.content}
      </p>
    );
  }

  const steps = message.steps ?? [];
  const files = message.sourceFiles ?? [];
  const working = !!message.isLoading && !message.content;
  const finished = !message.isLoading && !message.isStreaming && !message.isError && !message.isRateLimited && !!message.content;

  return (
    <div className="mb-9 min-w-0">
      {(working || steps.length > 0) && (
        <details className="group mb-3">
          <summary className={`flex w-fit max-w-full list-none items-center gap-1 text-[13px] leading-5 text-on-surface-variant [&::-webkit-details-marker]:hidden ${steps.length ? "cursor-pointer hover:text-on-surface" : "pointer-events-none"}`}>
            <span role={working ? "status" : undefined} className={`truncate ${working ? "rh-shimmer" : ""}`}>
              {working
                ? steps.length ? inProgress(steps[steps.length - 1]) : "Thinking"
                : `Looked through the code in ${steps.length} ${steps.length === 1 ? "step" : "steps"}`}
            </span>
            {steps.length > 0 && <ChevronRight size={14} className="shrink-0 transition-transform group-open:rotate-90" />}
          </summary>
          {steps.length > 0 && (
            <div className="mt-3">
              <StepList
                steps={steps.map((text, i) => ({
                  text,
                  state: working && i === steps.length - 1 ? "now" : "done",
                }))}
              />
            </div>
          )}
        </details>
      )}

      {message.isRateLimited ? (
        <RateLimitNotice seconds={message.retryAfterSeconds || 30} />
      ) : message.isError ? (
        <div role="alert" className="flex gap-3 rounded-xl border border-outline-variant bg-surface-low p-3.5">
          <AlertCircle size={16} className="mt-0.5 shrink-0 text-[#d98a00]" />
          <div className="min-w-0 text-[13.5px] leading-5">
            <p className="text-on-surface">{message.content}</p>
            {onRetry && (
              <button
                type="button"
                onClick={onRetry}
                className="mt-2.5 inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-outline-variant px-2.5 py-1.5 text-xs font-medium text-on-surface hover:bg-surface-container-high"
              >
                <RefreshCw size={12} /> Ask again
              </button>
            )}
          </div>
        </div>
      ) : (
        !working && <ChatAnswer text={message.content} files={files} repoUrl={repoUrl} />
      )}

      {finished && (
        <div className="mt-3 -ml-2 flex flex-wrap items-center gap-0.5 text-on-surface-variant">
          <button type="button" onClick={copy} title={copied ? "Copied" : "Copy"} aria-label={copied ? "Copied" : "Copy the answer"} className={iconButton}>
            {copied ? <Check size={15} /> : <Copy size={15} />}
          </button>
          {onRetry && (
            <button type="button" onClick={onRetry} title="Ask again" aria-label="Ask again" className={iconButton}>
              <RefreshCw size={15} />
            </button>
          )}
          {message.highlightNodeId && (
            <button
              type="button"
              onClick={() => onHighlightNode(message.highlightNodeId!)}
              title={`Show ${message.highlightNodeId === "." ? "the root" : message.highlightNodeId} on the map`}
              aria-label="Show on the map"
              className={iconButton}
            >
              <Crosshair size={15} />
            </button>
          )}
          {files.length > 0 && (
            <button
              type="button"
              onClick={() => setShowSources(!showSources)}
              aria-expanded={showSources}
              className="ml-1 inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-full border border-outline-variant px-3 text-[12.5px] hover:bg-surface-container-high hover:text-on-surface"
            >
              <FileCode2 size={13} />
              {files.length} {files.length === 1 ? "source" : "sources"}
            </button>
          )}
        </div>
      )}
      {finished && showSources && (
        <ul aria-label="Files this answer came from" className="mt-2 flex flex-wrap gap-1.5 text-[14px] text-on-surface">
          {files.map((file) => (
            <li key={file} className="max-w-full"><FileChip path={file} repoUrl={repoUrl} /></li>
          ))}
        </ul>
      )}
    </div>
  );
}

const iconButton =
  "flex size-8 cursor-pointer items-center justify-center rounded-lg text-on-surface-variant hover:bg-surface-container-high hover:text-on-surface";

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
  const [repoUrl, setRepoUrl] = useState<string>();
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
  const listRef = useRef<HTMLDivElement>(null);
  // Follows the answer down only while the reader is already at the bottom.
  const atBottom = useRef(true);
  const [scrolledUp, setScrolledUp] = useState(false);
  const [isStopping, setIsStopping] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  // Incremented when we explicitly want to reload the current session's messages
  // (e.g. user clicked the same session again in history). Acts as a dependency
  // trigger without mangling sessionId.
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
  const abortRef = useRef<AbortController | null>(null);
  const stopRequested = useRef(false);
  const sessionRef = useRef(sessionId);
  useEffect(() => { sessionRef.current = sessionId; }, [sessionId]);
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
          setRepoUrl(data.github_url?.replace(/(\.git)?\/*$/, ""));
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

  const patch = useCallback((id: string, change: (m: ChatMessage) => Partial<ChatMessage>) => {
    setMessages((prev) => prev.map((m) => (m.id === id ? { ...m, ...change(m) } : m)));
  }, []);

  // Dispatch canvas highlight event
  const handleHighlightNode = useCallback((nodeId: string) => {
    window.dispatchEvent(
      new CustomEvent("repohawk-highlight-node", { detail: { nodeId } })
    );
  }, []);

  const stopOnServer = useCallback((session: string) => {
    fetch(`/api/chat/sessions/${repoId}/${session}/stop`, { method: "POST" }).catch(() => setIsStopping(false));
  }, [repoId]);

  /** Shows one connection's worth of an answer. True once the answer is complete. */
  const readAnswer = useCallback(async (res: Response, id: string): Promise<boolean> => {
    // The server always begins with everything written so far.
    patch(id, () => ({ ...blankAnswer(id), accepted: true }));
    const reader = res.body!.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    let highlight = "";
    while (true) {
      const { value, done } = await reader.read();
      if (done) return false;
      buffer += decoder.decode(value, { stream: true });
      const frames = buffer.split(/\r?\n\r?\n/);
      buffer = frames.pop() || "";
      for (const frame of frames) {
        const line = frame.split("\n").find((l) => l.startsWith("data: "));
        if (!line) continue; // keep-alive
        const event = JSON.parse(line.slice(6));
        if (event.type === "session") {
          if (!sessionRef.current) {
            streamingIssuedSessionId.current = event.session_id;
            sessionRef.current = event.session_id;
            setSessionId(event.session_id);
          }
          if (stopRequested.current) stopOnServer(event.session_id);
        } else if (event.type === "token") {
          patch(id, (m) => ({ content: m.content + event.delta, isLoading: false }));
        } else if (event.type === "tool") {
          const step = describeStep(event.name, event.args || {});
          patch(id, (m) => ({ steps: [...(m.steps || []).filter((s) => s !== step), step] }));
        } else if (event.type === "sources") {
          highlight = event.highlight_node_id || "";
          patch(id, () => ({ sourceFiles: event.files || [], highlightNodeId: highlight || undefined, codeRef: event.code_ref }));
        } else if (event.type === "error") {
          patch(id, (m) => ({ isError: true, content: m.content || event.message }));
        } else if (event.type === "done") {
          patch(id, () => ({ isLoading: false, isStreaming: false }));
          if (highlight) setTimeout(() => handleHighlightNode(highlight), 200);
          return true;
        }
      }
    }
  }, [patch, stopOnServer, handleHighlightNode]);

  /** Follows an answer to its end, joining it again if the connection drops. */
  const watch = useCallback(async (id: string, open: (signal: AbortSignal) => Promise<Response | null>) => {
    abortRef.current?.abort();
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    stopRequested.current = false;
    setIsStopping(false);
    setIsLoading(true);
    let reload = false;
    try {
      let res = await open(ctrl.signal);
      for (let tries = 0; res; ) {
        try {
          if (await readAnswer(res, id)) return;
        } catch (err) {
          if (ctrl.signal.aborted) throw err;
        }
        res = null;
        while (!res && tries < 6) {
          await new Promise((resolve) => setTimeout(resolve, 1000 * ++tries));
          if (ctrl.signal.aborted) return;
          const again = await fetch(`/api/chat/sessions/${repoId}/${sessionRef.current}/stream`, { signal: ctrl.signal }).catch(() => null);
          if (again?.ok) res = again;
          else if (again?.status === 404) break; // it ended meanwhile, so it is in the saved chat
        }
        if (!res) {
          patch(id, () => ({ isLoading: false, isStreaming: false, isError: true, content: LOST }));
          reload = true;
        }
      }
    } catch (err) {
      if (ctrl.signal.aborted) return; // the panel closed; the server carries on
      patch(id, () => ({
        isLoading: false, isStreaming: false, isError: true,
        content: err instanceof TypeError ? LOST : (err as Error).message,
      }));
    } finally {
      if (abortRef.current === ctrl) {
        abortRef.current = null;
        streamingIssuedSessionId.current = null;
        setIsLoading(false);
        setIsStopping(false);
        if (reload) setReloadTick((n) => n + 1);
      }
    }
  }, [repoId, patch, readAnswer]);

  /** Stops watching. The answer itself carries on. */
  const detach = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
    setIsLoading(false);
    setIsStopping(false);
  }, []);

  useEffect(() => () => abortRef.current?.abort(), []);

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
        const msgs: ChatMessage[] = (data.messages || []).map((m: any) => ({
          accepted: true,
          id: m.created_at || crypto.randomUUID(),
          role: m.role as "user" | "assistant",
          content: m.content || "",
          sourceFiles: m.source_files || undefined,
          highlightNodeId: m.highlight_node_id || undefined,
          codeRef: m.code_ref || undefined,
          timestamp: new Date(m.created_at || Date.now()),
        }));
        if (cancelled) return;
        const unanswered = msgs[msgs.length - 1]?.role === "user";
        const answer = blankAnswer(crypto.randomUUID());
        if (unanswered) {
          msgs.push(data.answering ? answer : {
            ...answer, accepted: true, isLoading: false, isStreaming: false, isError: true, content: "This question did not get an answer.",
          });
        }
        setMessages(msgs);
        if (unanswered && data.answering) {
          watch(answer.id, async (signal) => {
            const res = await fetch(`/api/chat/sessions/${repoId}/${sessionId}/stream`, { signal });
            return res.ok ? res : new Response(""); // just ended: watch() reads it from the saved chat
          });
        }
      } catch (err) {
        console.warn("Failed to load chat history:", err);
      } finally {
        if (!cancelled) setIsLoadingHistory(false);
      }
    }
    setIsLoadingHistory(true);
    loadHistory();
    return () => { cancelled = true; };
  }, [repoId, sessionId, reloadTick, watch]);

  useLayoutEffect(() => {
    const list = listRef.current;
    if (list && atBottom.current) list.scrollTop = list.scrollHeight;
  }, [messages, pendingQuestion]);

  const handleScroll = () => {
    const list = listRef.current;
    if (!list) return;
    atBottom.current = list.scrollHeight - list.scrollTop - list.clientHeight < 48;
    setScrolledUp(!atBottom.current);
  };

  const scrollToEnd = () => {
    atBottom.current = true;
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: "smooth" });
  };

  // Start a new conversation: clear the session id and messages
  const startNewSession = useCallback(() => {
    if (typeof window !== "undefined") {
      try {
        window.localStorage.removeItem(`repohawk:chat:session:${repoId}`);
      } catch {}
    }
    detach();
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
  }, [repoId, detach]);

  // Auto-resize textarea as user types
  const handleInputChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    setInput(e.target.value);
    const el = e.target;
    el.style.height = "auto";
    el.style.height = Math.min(el.scrollHeight, 168) + "px";
  };

  // Ask the question sent from the map or the Properties tab, once this chat is ready for it.
  // The timer keeps React's development double mount from asking twice.
  useEffect(() => {
    if (!pendingQuestion || isLoading || isLoadingHistory) return;
    const timer = setTimeout(() => {
      sendMessage(pendingQuestion);
      onPendingQuestionConsumed?.();
    }, 0);
    return () => clearTimeout(timer);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingQuestion, isLoading, isLoadingHistory]);

  const sendMessage = async (query: string, again = false) => {
    const question = query.trim();
    if (!question || isLoading || isLoadingHistory) return;

    const id = crypto.randomUUID();
    const userMsg: ChatMessage = { id: crypto.randomUUID(), role: "user", content: question, timestamp: new Date() };
    const replaces = again && !!messages[messages.length - 1]?.accepted;
    atBottom.current = true;
    setMessages((prev) => [...(again ? prev.slice(0, -2) : prev), userMsg, blankAnswer(id)]);
    if (!again) {
      setInput("");
      if (textareaRef.current) textareaRef.current.style.height = "auto";
    }

    await watch(id, async (signal) => {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          repo_id: repoId,
          session_id: sessionId,    // null = server will create one
          query: question,
          valid_node_ids: validNodeIds,
          regenerate: replaces,
        }),
        signal,
      });
      if (res.status === 429) {
        const body = await res.json().catch(() => ({}));
        const seconds = Number(body.retryAfter) || 30;
        setRateLimitCooldown(seconds);
        sileo.warning({ title: "Too many questions at once", description: `You can ask again in ${seconds} seconds.` });
        patch(id, () => ({ isLoading: false, isStreaming: false, isRateLimited: true, retryAfterSeconds: seconds, content: "" }));
        return null;
      }
      if (!res.ok) throw new Error(FAILED[res.status] ?? "RepoHawk could not answer this time. Ask again in a minute.");
      return res;
    });
  };

  // Ends the answer on the server. What was written so far is kept.
  const stopGeneration = () => {
    setIsStopping(true);
    stopRequested.current = true; // a brand new chat has no id yet; it is stopped when that arrives
    if (sessionRef.current) stopOnServer(sessionRef.current);
  };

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
        .rh-shimmer {
          color: transparent;
          background: linear-gradient(90deg, var(--on-surface-variant) 35%, color-mix(in srgb, var(--on-surface-variant) 30%, transparent) 50%, var(--on-surface-variant) 65%) 0 0 / 300% 100%;
          background-clip: text;
          animation: rh-shimmer 1.8s linear infinite;
        }
        @keyframes rh-shimmer {
          from { background-position: 100% 0; }
          to { background-position: 0 0; }
        }
        @media (prefers-reduced-motion: reduce) {
          .rh-shimmer { animation: none; }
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
                    className="group flex w-full cursor-pointer items-center justify-between gap-3 rounded-lg px-2 py-2.5 text-left text-[13px] text-on-surface hover:bg-surface-container-high"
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
          <div className="relative min-h-0 min-w-0 flex-1">
            <div
              ref={listRef}
              onScroll={handleScroll}
              className="h-full overflow-x-hidden overflow-y-auto px-5 pt-3 pb-4 [scrollbar-color:var(--outline-variant)_transparent] [scrollbar-width:thin]"
            >
              {messages.map((msg, i) => (
                <MessageBubble
                  key={msg.id}
                  message={msg}
                  repoUrl={repoUrl}
                  onHighlightNode={handleHighlightNode}
                  onRetry={
                    i === messages.length - 1 && !isLoading && messages[i - 1]?.role === "user"
                      ? () => sendMessage(messages[i - 1].content, true)
                      : undefined
                  }
                />
              ))}
              {pendingQuestion && isLoading && (
                <div className="mb-6 ml-auto w-fit max-w-[88%]">
                  <p className="rounded-[20px] border border-dashed border-outline px-4 py-2.5 text-[14.5px] leading-[1.55] text-on-surface-variant [overflow-wrap:anywhere]">{pendingQuestion}</p>
                  <p role="status" className="mt-1.5 text-right text-xs text-on-surface-variant">Asked next, after this answer</p>
                </div>
              )}
            </div>
            {scrolledUp && (
              <button
                type="button"
                onClick={scrollToEnd}
                title="Go to the latest message"
                aria-label="Go to the latest message"
                className="absolute bottom-3 left-1/2 flex size-9 -translate-x-1/2 cursor-pointer items-center justify-center rounded-full border border-outline-variant bg-surface text-on-surface shadow-md shadow-black/10 hover:bg-surface-container-high"
              >
                <ArrowDown size={16} />
              </button>
            )}
          </div>
        )}

        {/* ── Input area ────────────────────────────────────────── */}
        <div className="shrink-0 px-3 pt-1 pb-3">
          <div className="rounded-2xl border border-outline-variant bg-surface-lowest p-2 shadow-sm shadow-black/5 transition-colors focus-within:border-outline">
            {repoOwner && repoName && (
              <a
                href={repoUrl}
                target="_blank"
                rel="noopener noreferrer"
                title={`Open ${repoOwner}/${repoName} on GitHub`}
                className="mb-1 flex w-fit max-w-full items-center gap-2 rounded-full border border-outline-variant py-1 pr-3 pl-1.5 text-[12.5px] leading-5 text-on-surface transition-colors hover:bg-surface-container-high"
              >
                <svg viewBox="0 0 24 24" aria-hidden className="size-4.5 shrink-0" fill="currentColor"><path d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.53 1.032 1.53 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0112 6.844c.85.004 1.705.115 2.504.337 1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.019 10.019 0 0022 12.017C22 6.484 17.522 2 12 2z" /></svg>
                <span className="truncate">{repoOwner}/{repoName}</span>
              </a>
            )}
            <textarea
              ref={textareaRef}
              value={input}
              onChange={handleInputChange}
              onKeyDown={handleKeyDown}
              disabled={rateLimitCooldown > 0}
              aria-label="Your question"
              placeholder={rateLimitCooldown > 0 ? `You can ask again in ${rateLimitCooldown} seconds` : "Ask a question about this repository"}
              rows={1}
              className="block max-h-[168px] min-h-6 w-full resize-none overflow-y-auto bg-transparent px-2 pt-1.5 text-[14.5px] leading-[1.45] placeholder:overflow-hidden placeholder:text-ellipsis placeholder:whitespace-nowrap text-on-surface outline-none! placeholder:text-on-surface-variant disabled:cursor-not-allowed"
            />
            <div className="mt-1.5 flex items-center justify-between gap-2 pl-2">
              <span className="text-[11px] text-on-surface-variant">Shift + Enter for a new line</span>
              {isLoading ? (
                <button type="button" onClick={stopGeneration} disabled={isStopping} title="Stop" aria-label={isStopping ? "Stopping" : "Stop"} className="flex size-8 cursor-pointer items-center justify-center rounded-full bg-on-surface text-surface disabled:cursor-default">
                  {isStopping ? <Loader2 size={14} className="animate-spin" /> : <Square size={11} fill="currentColor" />}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => sendMessage(input)}
                  disabled={!input.trim() || rateLimitCooldown > 0 || isLoadingHistory}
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
            detach();
            atBottom.current = true;
            if (id === sessionId) {
              // Same session clicked — bump reloadTick to force the useEffect to
              // re-fetch messages without mangling sessionId (avoids auto-resume race).
              setMessages([]);
              setReloadTick((n) => n + 1);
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
