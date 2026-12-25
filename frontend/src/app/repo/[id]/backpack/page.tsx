"use client";

import React, { useEffect, useState } from "react";
import { Copy, Download, FolderClosed, Loader2 } from "lucide-react";
import { AgentHeader } from "@/components/dashboard/AgentIcon";
import StopButton from "@/components/agents/StopButton";
import Dropdown from "@/components/ui/dropdown";

interface Pack {
  text: string;
  tokens: number;
  budget: number;
  filename: string;
  full: { path: string; tokens: number }[];
  outlined: string[];
  left_out: { path: string; why: string }[];
  left_out_count: number;
  masked: number;
}

const SIZES = [
  { budget: 32000, name: "32k", use: "Quick question" },
  { budget: 128000, name: "128k", use: "Most AI chats" },
  { budget: 200000, name: "200k", use: "Large context" },
];

const PREVIEW_LIMIT = 20000;
const PASTE_LIMIT = 400000;
const ROW_LIMIT = 200;

const button =
  "flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold border border-outline-variant text-on-surface cursor-pointer";
const mainButton =
  "flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold btn-brand disabled:opacity-40 cursor-pointer";

/** Every folder, up to two levels deep, that holds a file. */
function foldersOf(files: { path: string }[]) {
  const folders = new Set<string>();
  for (const { path } of files) {
    const parts = path.replace(/^\/+/, "").split("/").slice(0, -1);
    if (parts.length > 0) folders.add(parts[0]);
    if (parts.length > 1) folders.add(`${parts[0]}/${parts[1]}`);
  }
  return [...folders].sort();
}

function FileList({ title, rows, total = rows.length }: { title: string; rows: { path: string; note?: string }[]; total?: number }) {
  return (
    <details className="rounded-lg border border-outline-variant p-3">
      <summary className="text-xs text-on-surface cursor-pointer">
        {title}: {total.toLocaleString()}
      </summary>
      <ul className="mt-2 space-y-1">
        {rows.slice(0, ROW_LIMIT).map((row) => (
          <li key={row.path} className="text-[11px] text-on-surface-variant break-all">
            <code className="text-on-surface">{row.path}</code>
            {row.note && ` (${row.note})`}
          </li>
        ))}
      </ul>
      {total > ROW_LIMIT && (
        <p className="mt-2 text-[11px] text-on-surface-variant">and {(total - ROW_LIMIT).toLocaleString()} more</p>
      )}
    </details>
  );
}

export default function BackpackPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = React.use(params);
  const [budget, setBudget] = useState(128000);
  const [folder, setFolder] = useState("");
  const [folders, setFolders] = useState<string[]>([]);
  const [pack, setPack] = useState<Pack | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [stopped, setStopped] = useState(false);
  const [copied, setCopied] = useState<string | null>(null);

  // Without the file list, the whole repository is still on offer.
  useEffect(() => {
    fetch(`/api/repos/${id}/files`, { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : Promise.reject()))
      .then((data) => setFolders(foldersOf(data.files)))
      .catch(() => setFolders([]));
  }, [id]);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    setCopied(null);
    setStopped(false);
    try {
      const res = await fetch(`/api/repos/${id}/backpack`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ budget, folder }),
      });
      const reply = await res.json();
      if (reply.stopped) setStopped(true);
      else if (res.ok) setPack(reply);
      else setError(typeof reply.detail === "string" ? reply.detail : "Packing did not work. Try again.");
    } catch {
      setError("The server could not be reached. Try again.");
    } finally {
      setBusy(false);
    }
  };

  // The pack request itself then comes back as stopped.
  const stop = async () => {
    const res = await fetch(`/api/repos/${id}/backpack/stop`, { method: "POST" }).catch(() => null);
    if (!res?.ok) setError("Packing could not be stopped. Try again.");
  };

  const copy = async () => {
    if (!pack) return;
    setCopied(null);
    try {
      await navigator.clipboard.writeText(pack.text);
      setCopied("Copied");
    } catch {
      setCopied("Copying did not work. Use Download .txt instead.");
    }
  };

  const download = () => {
    if (!pack) return;
    const url = URL.createObjectURL(new Blob([pack.text], { type: "text/plain;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = pack.filename;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="w-full h-full overflow-y-auto bg-surface">
      <div className="max-w-3xl p-5 space-y-5">
        <AgentHeader agent="backpack" title="Backpack">
            Packs the important parts of this repository into one text that you can paste into ChatGPT, Claude or
            Gemini.
        </AgentHeader>

        <form onSubmit={submit} className="space-y-4">
          <fieldset>
            <legend className="text-xs font-bold text-on-surface mb-2">Size in tokens</legend>
            <div className="flex flex-wrap gap-2">
              {SIZES.map((size) => (
                <label key={size.budget} className={button}>
                  <input
                    type="radio"
                    name="budget"
                    className="accent-primary-accent"
                    checked={budget === size.budget}
                    onChange={() => setBudget(size.budget)}
                  />
                  <span>
                    {size.name} <span className="font-normal text-on-surface-variant">{size.use}</span>
                  </span>
                </label>
              ))}
            </div>
          </fieldset>

          <div>
            <p className="mb-2 text-xs font-bold text-on-surface">Folder</p>
            <Dropdown
              label="Folder"
              icon={<FolderClosed size={16} />}
              items={[{ value: "", label: "Whole repository" }, ...folders.map((name) => ({ value: name, label: name }))]}
              value={folder}
              onChange={setFolder}
              className="max-w-sm"
            />
          </div>

          {busy ? (
            <div className="max-w-sm">
              <StopButton onStop={stop} />
            </div>
          ) : (
            <button type="submit" className={mainButton}>
              Pack
            </button>
          )}
        </form>

        {busy && (
          <p role="status" className="flex items-center gap-2 text-xs text-on-surface-variant">
            <Loader2 className="w-3 h-3 animate-spin" /> Packing. Large repositories can take a minute.
          </p>
        )}
        {stopped && <p role="status" className="text-xs text-on-surface-variant">You stopped it before it finished.</p>}
        {error && <p role="alert" className="text-xs text-rose-500">{error}</p>}

        {pack && (
          <section className="rounded-xl border border-outline-variant bg-surface-low p-4 space-y-4">
            <div>
              <h2 className="text-sm font-bold text-on-surface">
                {pack.tokens.toLocaleString()} of {pack.budget.toLocaleString()} tokens (estimate)
              </h2>
              <div
                role="progressbar"
                aria-valuenow={pack.tokens}
                aria-valuemax={pack.budget}
                aria-label="Share of the size used"
                className="h-2 mt-2 overflow-hidden rounded-full bg-outline-variant"
              >
                <div className="h-full bg-primary-accent" style={{ width: `${(100 * pack.tokens) / pack.budget}%` }} />
              </div>
              <p className="text-xs text-on-surface-variant mt-1">
                Full code: {pack.full.length.toLocaleString()} · Outline only: {pack.outlined.length.toLocaleString()} ·
                Left out: {pack.left_out_count.toLocaleString()} · Masked: {pack.masked.toLocaleString()}
              </p>
            </div>

            <div className="space-y-2">
              <div className="flex flex-wrap gap-2">
                <button onClick={copy} className={mainButton}>
                  <Copy className="w-3 h-3" /> Copy
                </button>
                <button onClick={download} className={button}>
                  <Download className="w-3 h-3" /> Download .txt
                </button>
              </div>
              <p role="status" className="text-xs text-on-surface">{copied}</p>
              {pack.text.length > PASTE_LIMIT && (
                <p className="text-xs text-on-surface">
                  This text is very long. Attach the downloaded file to your chat instead of pasting it.
                </p>
              )}
              <p className="text-xs text-on-surface-variant">
                Private files are never packed and known secret formats are masked, but check the pack before sharing
                it.
              </p>
            </div>

            <div className="space-y-2">
              <FileList
                title="Full code"
                rows={pack.full.map((f) => ({ path: f.path, note: `${f.tokens.toLocaleString()} tokens` }))}
              />
              <FileList title="Outline only" rows={pack.outlined.map((path) => ({ path }))} />
              <FileList title="Left out" rows={pack.left_out.map((f) => ({ path: f.path, note: f.why }))} total={pack.left_out_count} />
            </div>

            <div>
              <h3 className="text-xs font-bold text-on-surface">Preview</h3>
              {pack.text.length > PREVIEW_LIMIT && (
                <p className="text-[11px] text-on-surface-variant">
                  Showing the first {PREVIEW_LIMIT.toLocaleString()} characters. Copy and Download include all of it.
                </p>
              )}
              <pre
                tabIndex={0}
                aria-label="Preview of the packed text"
                className="mt-2 max-h-96 overflow-auto p-2 rounded-lg bg-surface-lowest border border-outline-variant font-mono text-[11px] text-on-surface"
              >
                {pack.text.slice(0, PREVIEW_LIMIT)}
              </pre>
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
