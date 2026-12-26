"use client";

import { Children, isValidElement, useMemo, useState, type ReactNode } from "react";
import { Check, Copy, FileCode2 } from "lucide-react";
import ReactMarkdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";
import { Prism as SyntaxHighlighter } from "react-syntax-highlighter";
import { oneLight, vscDarkPlus } from "react-syntax-highlighter/dist/cjs/styles/prism";
import { useTheme } from "@/components/ThemeProvider";

const MONO = "ui-monospace, 'SF Mono', Menlo, Consolas, monospace";
const LONG_CODE = 18; // lines shown before "Show all"

export function useCopy(text: string) {
  const [copied, setCopied] = useState(false);
  const copy = () => {
    navigator.clipboard.writeText(text).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    }, () => {});
  };
  return { copied, copy };
}

function CodeBlock({ lang, code }: { lang: string; code: string }) {
  const { resolvedTheme } = useTheme();
  const { copied, copy } = useCopy(code);
  const [open, setOpen] = useState(false);
  const lines = code.split("\n").length;
  const long = lines > LONG_CODE;

  return (
    <div className="my-4 overflow-hidden rounded-xl border border-outline-variant bg-surface-low">
      <div className="flex items-center justify-between py-1 pr-1.5 pl-4 text-xs text-on-surface-variant">
        <span>{lang || "code"}</span>
        <button type="button" onClick={copy} className="flex cursor-pointer items-center gap-1.5 rounded-lg px-2 py-1.5 hover:bg-surface-container-high hover:text-on-surface">
          {copied ? <Check size={13} /> : <Copy size={13} />}
          {copied ? "Copied" : "Copy"}
        </button>
      </div>
      <div className={long && !open ? "max-h-72 overflow-hidden" : ""}>
        <SyntaxHighlighter
          style={resolvedTheme === "dark" ? vscDarkPlus : oneLight}
          language={lang || "text"}
          PreTag="div"
          customStyle={{ margin: 0, padding: "4px 16px 14px", background: "transparent", fontSize: 12.5, lineHeight: 1.6 }}
          codeTagProps={{ style: { fontFamily: MONO, background: "transparent" } }}
        >
          {code}
        </SyntaxHighlighter>
      </div>
      {long && (
        <button type="button" onClick={() => setOpen(!open)} className="w-full cursor-pointer border-t border-outline-variant py-2 text-xs text-on-surface-variant hover:bg-surface-container-high hover:text-on-surface">
          {open ? "Show less" : `Show all ${lines} lines`}
        </button>
      )}
    </div>
  );
}

/** A file in the repository: its name, the full path on hover, GitHub on click. */
export function FileChip({ path, repoUrl }: { path: string; repoUrl?: string }) {
  const [file, line] = path.split(/:(?=\d)/);
  const parts = file.split("/");
  const name = parts[parts.length - 1];
  // These names say nothing alone, so keep the folder.
  const label = /^(__init__|__main__|index|main|mod|page|route|layout)\./.test(name) ? parts.slice(-2).join("/") : name;
  const look = "inline-flex max-w-full items-center gap-1 rounded-md bg-surface-high px-1.5 py-px align-baseline text-[0.86em] leading-[1.55] text-on-surface no-underline";
  const inside = (
    <>
      <FileCode2 size={12} aria-hidden className="shrink-0 text-on-surface-variant" />
      <span className="truncate">{label}{line && <span className="text-on-surface-variant">:{line}</span>}</span>
    </>
  );
  if (!repoUrl) return <span title={path} className={look}>{inside}</span>;
  const href = `${repoUrl}/blob/HEAD/${file.split("/").map(encodeURIComponent).join("/")}${line ? `#L${line.split("-")[0]}` : ""}`;
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" title={path} className={`${look} transition-colors hover:bg-surface-container-highest`}>
      {inside}
    </a>
  );
}

const PATH = /^[\w@.()[\]+-]+(\/[\w@.()[\]+-]+)*\.[A-Za-z]\w{0,9}(:\d+(-\d+)?)?$/;

function codeText(node: ReactNode): string {
  return Children.toArray(node).join("").replace(/\n$/, "");
}

export default function ChatAnswer({ text, files, repoUrl }: { text: string; files: string[]; repoUrl?: string }) {
  const components = useMemo<Components>(() => ({
    p: ({ children }) => <p className="my-3 first:mt-0 last:mb-0">{children}</p>,
    a: ({ href, children }) => (
      <a href={href} target="_blank" rel="noopener noreferrer" className="text-primary underline decoration-primary/30 underline-offset-4 hover:decoration-primary">{children}</a>
    ),
    h1: ({ children }) => <h3 className="mt-6 mb-2 text-[17px] leading-6 font-semibold tracking-[-0.01em] first:mt-0">{children}</h3>,
    h2: ({ children }) => <h3 className="mt-6 mb-2 text-[16px] leading-6 font-semibold tracking-[-0.01em] first:mt-0">{children}</h3>,
    h3: ({ children }) => <h4 className="mt-5 mb-1.5 text-[15px] leading-6 font-semibold first:mt-0">{children}</h4>,
    h4: ({ children }) => <h5 className="mt-4 mb-1 font-semibold first:mt-0">{children}</h5>,
    strong: ({ children }) => <strong className="font-semibold">{children}</strong>,
    ul: ({ children }) => <ul className="my-3 list-disc space-y-1.5 pl-5 marker:text-on-surface-variant [li_&]:my-1.5">{children}</ul>,
    ol: ({ children }) => <ol className="my-3 list-decimal space-y-1.5 pl-5 marker:text-on-surface-variant marker:tabular-nums [li_&]:my-1.5">{children}</ol>,
    li: ({ children }) => <li className="pl-1 [&>p]:my-1.5">{children}</li>,
    blockquote: ({ children }) => <blockquote className="my-3 border-l-2 border-outline-variant pl-4 text-on-surface-variant">{children}</blockquote>,
    hr: () => <hr className="my-5 border-outline-variant" />,
    table: ({ children }) => (
      <div className="my-4 overflow-x-auto">
        <table className="w-full min-w-max border-collapse text-left text-[13px] leading-5">{children}</table>
      </div>
    ),
    th: ({ children }) => <th className="border-b border-outline py-2 pr-5 font-semibold last:pr-0">{children}</th>,
    td: ({ children }) => <td className="max-w-72 border-b border-outline-variant py-2 pr-5 align-top last:pr-0">{children}</td>,
    pre: ({ children }) => {
      const code = Children.toArray(children)[0];
      if (!isValidElement<{ className?: string; children?: ReactNode }>(code)) return <pre>{children}</pre>;
      return <CodeBlock lang={/language-(\S+)/.exec(code.props.className ?? "")?.[1] ?? ""} code={codeText(code.props.children)} />;
    },
    code: ({ children }) => {
      const value = codeText(children);
      const known = files.find((f) => f === value || f.endsWith(`/${value}`));
      if (known || (value.includes("/") && PATH.test(value))) return <FileChip path={known ?? value} repoUrl={repoUrl} />;
      return <code className="rounded-md bg-surface-high px-1.5 py-0.5 text-[0.86em]" style={{ fontFamily: MONO }}>{children}</code>;
    },
  }), [files, repoUrl]);

  return (
    <div className="min-w-0 text-[14.5px] leading-[1.7] text-on-surface [overflow-wrap:anywhere]">
      <ReactMarkdown remarkPlugins={[remarkGfm]} components={components}>{text}</ReactMarkdown>
    </div>
  );
}
