"use client";

import React, { useState, useEffect } from "react";
import { useRouter, useParams } from "next/navigation";
import { Clock, Loader2, Plus, RefreshCw, Search, Trash2 } from "lucide-react";
import Link from "next/link";
import { useAuth } from "@/contexts/AuthContext";
import AgentIcon, { type Agent } from "@/components/dashboard/AgentIcon";
import AnalysisCreditsBadge, { computeAnalysisCredits } from "@/components/dashboard/AnalysisCreditsBadge";
import { ANALYSIS_ENDED } from "@/hooks/useNotifications";

const AGENTS: { agent: Agent; name: string; does: string }[] = [
  { agent: "scout", name: "Scout", does: "Plans which files a task will change." },
  { agent: "blind-spots", name: "Blind Spots", does: "Asks about code you may not know yet." },
  { agent: "backpack", name: "Backpack", does: "Packs the code for ChatGPT, Claude or Gemini." },
];

const STATUS: Record<string, { label: string; dot: string }> = {
  complete: { label: "Ready", dot: "bg-emerald-500" },
  running: { label: "Analysing", dot: "" },
  queued: { label: "Queued", dot: "bg-amber-500" },
  failed: { label: "Failed", dot: "bg-rose-500" },
};

interface Repo {
  id: string;
  github_url: string;
  name: string;
  owner: string;
  analysis_status: "queued" | "running" | "complete" | "failed";
  created_at: string;
}

export default function DashboardPage() {
  const { user, isLoading: authLoading } = useAuth();
  const params = useParams();
  const router = useRouter();
  const urlUserId = params?.userId as string;

  const [repos, setRepos] = useState<Repo[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [deletingRepoId, setDeletingRepoId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [githubConnected, setGithubConnected] = useState<boolean | null>(null);

  // Redirect if userId doesn't match authenticated user
  useEffect(() => {
    if (!authLoading && user && urlUserId && user.id !== urlUserId) {
      router.replace(`/dashboard/${user.id}`);
    }
  }, [authLoading, user, urlUserId, router]);

  const [lastRepoId, setLastRepoId] = useState<string | null>(null);

  const fetchRepos = async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/repos", { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        setRepos(data);
        setLastRepoId(localStorage.getItem("repohawk_last_active_repo"));
      } else {
        const errData = await res.json().catch(() => ({}));
        console.error("API error:", res.status, errData);
        setErrorMsg(`Error ${res.status}: ${errData.error || errData.detail || "Failed to fetch"}`);
      }
    } catch (err: any) {
      console.error("Network error:", err);
      setErrorMsg(err.message || "Network error");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!authLoading && user) {
      fetchRepos();
      fetch("/api/github/status", { cache: "no-store" })
        .then(r => r.json())
        .then(d => setGithubConnected(d.connected === true))
        .catch(() => setGithubConnected(false));
    }
  }, [authLoading, user]);

  // An analysis that ends while this list is open changes its status here too.
  useEffect(() => {
    window.addEventListener(ANALYSIS_ENDED, fetchRepos);
    return () => window.removeEventListener(ANALYSIS_ENDED, fetchRepos);
  }, []);

  const performDelete = async (repoId: string) => {
    try {
      const res = await fetch(`/api/repos/${repoId}`, { method: "DELETE" });
      if (res.ok) {
        setDeletingRepoId(null);
        fetchRepos();
      } else {
        alert("Failed to delete repository.");
      }
    } catch (err) {
      console.error(err);
      alert("Error deleting repository.");
    }
  };

  const filteredRepos = repos.filter(repo => {
    if (!repo) return false;
    const name = repo.name || "";
    const owner = repo.owner || "";
    const githubUrl = repo.github_url || "";
    const query = searchQuery.toLowerCase();
    return (
      name.toLowerCase().includes(query) ||
      owner.toLowerCase().includes(query) ||
      githubUrl.toLowerCase().includes(query)
    );
  });

  if (!authLoading && user && urlUserId && user.id !== urlUserId) {
    return null;
  }

  const creditInfo = computeAnalysisCredits(repos, 4);
  const creditsRemaining = creditInfo.remaining;

  const ready = repos.filter((r) => r.analysis_status === "complete");
  const agentRepo = ready.find((r) => r.id === lastRepoId) ?? ready[0];

  return (
    <div className="mx-auto w-full max-w-5xl space-y-10 px-5 py-8 md:px-10 md:py-12">
      {/* Header */}
      <div className="relative z-30 flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
        <div>
          <h1 className="text-3xl leading-tight tracking-[-0.03em] text-on-surface">Repositories</h1>
          <p className="mt-1 text-[15px] text-on-surface-variant">
            {repos.length
              ? `${repos.length} added, ${ready.length} ready to explore`
              : "Add a GitHub repository to map how it works."}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <AnalysisCreditsBadge />
          <a
            href="https://github.com/apps/repohawk/installations/new"
            target="_blank"
            rel="noopener noreferrer"
            className="flex h-10 items-center gap-2 rounded-xl px-3 text-sm text-on-surface hover-surface"
          >
            {githubConnected && <span className="h-2 w-2 rounded-full bg-emerald-500" />}
            {githubConnected ? "GitHub connected" : "Connect GitHub"}
          </a>
          {creditsRemaining <= 0 ? (
            <Link
              href={`/new-repo/${user?.id || ""}`}
              className="flex h-10 items-center gap-2 rounded-xl border border-outline-variant px-4 text-sm text-on-surface hover-surface"
              title={`Credits return at ${creditInfo.formattedResetTime || "a later time"}`}
            >
              <Clock size={15} />
              No credits left{creditInfo.formattedCountdown ? `, back in ${creditInfo.formattedCountdown}` : ""}
            </Link>
          ) : (
            <Link
              href={`/new-repo/${user?.id || ""}`}
              className="btn-brand flex h-10 items-center gap-2 rounded-xl px-4 text-sm font-semibold"
            >
              <Plus size={16} />
              New repository
            </Link>
          )}
        </div>
      </div>

      {/* Agents */}
      {agentRepo && (
        <section>
          <h2 className="text-[15px] text-on-surface-variant">
            Agents, ready for <span className="text-on-surface">{agentRepo.name}</span>
          </h2>
          <div className="mt-3 grid gap-2 sm:grid-cols-3">
            {AGENTS.map(({ agent, name, does }) => (
              <Link
                key={agent}
                href={`/repo/${agentRepo.id}/${agent}`}
                className="group flex items-center gap-4 rounded-2xl p-3 hover-surface sm:flex-col sm:items-start sm:gap-3 sm:p-4"
              >
                <span className="shrink-0 transition-transform duration-200 group-hover:-rotate-3 motion-reduce:transform-none">
                  <AgentIcon agent={agent} size={88} />
                </span>
                <span>
                  <span className="block text-lg leading-tight text-on-surface">{name}</span>
                  <span className="mt-1 block text-sm text-on-surface-variant">{does}</span>
                </span>
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* Repositories */}
      <section>
        <div className="flex items-center gap-2 border-b border-outline-variant pb-3">
          <Search className="shrink-0 text-on-surface-variant" size={18} strokeWidth={1.75} />
          <input
            type="search"
            aria-label="Search repositories"
            placeholder="Search repositories"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="h-9 min-w-0 flex-1 bg-transparent text-[15px] text-on-surface outline-none placeholder:text-on-surface-variant"
          />
          <button
            onClick={fetchRepos}
            disabled={loading}
            aria-label="Refresh"
            title="Refresh"
            className="grid h-9 w-9 cursor-pointer place-items-center rounded-lg text-on-surface-variant hover-surface"
          >
            <RefreshCw size={16} strokeWidth={1.75} className={loading ? "animate-spin" : ""} />
          </button>
        </div>

        {loading ? (
          <p role="status" className="flex items-center gap-2 py-10 text-sm text-on-surface-variant">
            <Loader2 size={16} className="animate-spin" /> Loading repositories
          </p>
        ) : errorMsg ? (
          <div role="alert" className="py-10">
            <p className="text-on-surface">Your repositories could not be loaded.</p>
            <p className="mt-1 text-sm text-on-surface-variant">{errorMsg}</p>
            <button
              onClick={fetchRepos}
              className="mt-4 h-10 cursor-pointer rounded-xl border border-outline-variant px-4 text-sm text-on-surface hover-surface"
            >
              Try again
            </button>
          </div>
        ) : filteredRepos.length === 0 ? (
          <p className="py-10 text-[15px] text-on-surface-variant">
            {searchQuery
              ? `Nothing matches "${searchQuery}".`
              : "Nothing here yet. Choose New repository and paste a GitHub link."}
          </p>
        ) : (
          <ul className="-mx-3 mt-2">
            {filteredRepos.map((repo) => {
              const status = STATUS[repo.analysis_status] ?? STATUS.failed;
              return (
                <li key={repo.id} className="group relative flex items-center gap-4 rounded-xl px-3 py-3.5 hover-surface">
                  <Link href={`/repo/${repo.id}`} className="min-w-0 flex-1 after:absolute after:inset-0 after:rounded-xl">
                    <span className="block truncate text-base text-on-surface">
                      {repo.name || repo.github_url?.split("/").pop() || "Untitled"}
                    </span>
                    <span className="block truncate text-sm text-on-surface-variant">{repo.owner || "Unknown"}</span>
                  </Link>
                  <span className="flex items-center gap-2 text-sm text-on-surface-variant">
                    {repo.analysis_status === "running" ? (
                      <Loader2 size={14} className="animate-spin" />
                    ) : (
                      <span className={`h-2 w-2 rounded-full ${status.dot}`} />
                    )}
                    {status.label}
                  </span>
                  <span className="hidden w-28 text-right text-sm text-on-surface-variant sm:block">
                    {repo.created_at
                      ? new Date(repo.created_at).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })
                      : ""}
                  </span>
                  <span className="relative z-10 flex justify-end gap-1">
                    {deletingRepoId === repo.id ? (
                      <>
                        <button
                          onClick={() => setDeletingRepoId(null)}
                          className="h-9 cursor-pointer rounded-lg px-3 text-sm text-on-surface hover-surface"
                        >
                          Cancel
                        </button>
                        <button
                          onClick={() => performDelete(repo.id)}
                          className="h-9 cursor-pointer rounded-lg bg-rose-600 px-3 text-sm text-white hover:bg-rose-700"
                        >
                          Delete
                        </button>
                      </>
                    ) : (
                      <button
                        onClick={() => setDeletingRepoId(repo.id)}
                        aria-label={`Delete ${repo.name}`}
                        title="Delete"
                        className="grid h-9 w-9 cursor-pointer place-items-center rounded-lg text-on-surface-variant transition-opacity hover:text-rose-600 focus-visible:opacity-100 group-hover:opacity-100 pointer-fine:opacity-0"
                      >
                        <Trash2 size={16} strokeWidth={1.75} />
                      </button>
                    )}
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
