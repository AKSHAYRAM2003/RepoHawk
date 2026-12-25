"use client";

import { motion, AnimatePresence } from "framer-motion";
import { X, Layers, Tag, Box, Cpu, ExternalLink, Database } from "lucide-react";
import type { ArchNodeData, DiagramEdge, DiagramNode } from "@/hooks/useDiagram";

const TYPE_META: Record<
  string,
  { label: string; color: string; icon: string }
> = {
  app:            { label: "Application",      color: "#f59e0b", icon: "⚛" },
  service:        { label: "Core Service",     color: "#10b981", icon: "⚙" },
  package:        { label: "Shared Package",   color: "#8b5cf6", icon: "⬡" },
  agent:          { label: "Agent / Module",   color: "#3b82f6", icon: "⟁" },
  infrastructure: { label: "Infrastructure",   color: "#64748b", icon: "▦" },
  external:       { label: "External System",  color: "#ec4899", icon: "⊕" },
  database:       { label: "Database",         color: "#06b6d4", icon: "⛁" },
};

const LAYER_LABELS: Record<string, string> = {
  "dev-tools":      "Developer Tools",
  "applications":   "Applications",
  "core-services":  "Core Services / APIs",
  "business-logic": "Business Logic",
  "data-storage":   "Data Storage",
  "external":       "External Systems",
};

const MAX_LISTED_FILES = 25;

/** Links to the file at the analysed commit; plain text for diagrams saved without one. */
function FileLink({ path, sourceUrl }: { path: string; sourceUrl?: string }) {
  const style: React.CSSProperties = {
    display: "block",
    fontSize: 10,
    fontFamily: "monospace",
    lineHeight: 1.7,
    wordBreak: "break-all",
    color: sourceUrl ? "var(--primary)" : "var(--on-surface-variant)",
  };
  if (!sourceUrl) return <span style={style}>{path}</span>;
  const href = sourceUrl + path.split("/").map(encodeURIComponent).join("/");
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" style={style}>
      {path}
    </a>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <p
        style={{
          fontSize: 9,
          fontWeight: 800,
          letterSpacing: "0.1em",
          textTransform: "uppercase",
          color: "var(--on-surface-variant)",
          marginBottom: 5,
        }}
      >
        {label}
      </p>
      {children}
    </div>
  );
}

export default function MetadataPanel({
  node,
  nodes,
  edges,
  onClose,
}: {
  node: { id: string; data: ArchNodeData } | null;
  nodes: DiagramNode[];
  edges: DiagramEdge[];
  onClose: () => void;
}) {
  const files = node?.data.files ?? [];
  const connections = edges.filter((e) => e.source === node?.id || e.target === node?.id);
  const labelOf = (id: string) => nodes.find((n) => n.id === id)?.data.label ?? id;
  return (
    <AnimatePresence>
      {node && (
        <motion.div
          initial={{ opacity: 0, x: 48, scale: 0.97 }}
          animate={{ opacity: 1, x: 0, scale: 1 }}
          exit={{ opacity: 0, x: 48, scale: 0.97 }}
          transition={{ duration: 0.22, ease: "easeOut" }}
          style={{
            width: 280,
            flexShrink: 0,
            borderLeft: "1px solid color-mix(in srgb, var(--on-surface) 6%, transparent)",
            background: "var(--surface-container-lowest)",
            backdropFilter: "blur(20px)",
            padding: "20px",
            overflowY: "auto",
            display: "flex",
            flexDirection: "column",
            gap: 16,
          }}
        >
          {/* Header */}
          <div className="flex items-center justify-between">
            <span
              style={{
                fontSize: 9,
                fontWeight: 800,
                letterSpacing: "0.12em",
                textTransform: "uppercase",
                color: "var(--on-surface-variant)",
              }}
            >
              Component Details
            </span>
            <button
              onClick={onClose}
              style={{
                width: 24,
                height: 24,
                borderRadius: 8,
                border: "1px solid color-mix(in srgb, var(--on-surface) 6%, transparent)",
                background: "color-mix(in srgb, var(--on-surface) 4%, transparent)",
                color: "var(--on-surface-variant)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                cursor: "pointer",
                transition: "background 0.15s",
              }}
              onMouseEnter={(e) => (e.currentTarget.style.background = "color-mix(in srgb, var(--on-surface) 8%, transparent)")}
              onMouseLeave={(e) => (e.currentTarget.style.background = "color-mix(in srgb, var(--on-surface) 4%, transparent)")}
            >
              <X size={12} />
            </button>
          </div>

          {/* Type + icon hero */}
          {node.data.type && (() => {
            const tm = TYPE_META[node.data.type] ?? TYPE_META.service;
            return (
              <div
                style={{
                  background: `${tm.color}10`,
                  border: `1px solid ${tm.color}30`,
                  borderRadius: 12,
                  padding: "14px",
                  display: "flex",
                  alignItems: "center",
                  gap: 12,
                }}
              >
                <div
                  style={{
                    width: 40,
                    height: 40,
                    borderRadius: 11,
                    background: `${tm.color}18`,
                    border: `1px solid ${tm.color}40`,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    fontSize: 18,
                    flexShrink: 0,
                  }}
                >
                  {tm.icon}
                </div>
                <div>
                  <p style={{ fontSize: 14, fontWeight: 700, color: "var(--on-surface)", lineHeight: 1.2 }}>
                    {node.data.label}
                  </p>
                  <p style={{ fontSize: 10, color: tm.color, fontWeight: 600, marginTop: 3 }}>
                    {tm.label}
                  </p>
                </div>
              </div>
            );
          })()}

          {/* Divider */}
          <div style={{ height: 1, background: "color-mix(in srgb, var(--on-surface) 4%, transparent)" }} />

          {/* Layer */}
          {node.data.layer && (
            <Field label="Layer">
              <div className="flex items-center gap-2">
                <Layers size={11} style={{ color: "var(--on-surface-variant)" }} />
                <span style={{ fontSize: 12, color: "var(--on-surface-variant)" }}>
                  {LAYER_LABELS[node.data.layer] ?? node.data.layer}
                </span>
              </div>
            </Field>
          )}

          {/* Group */}
          {node.data.group && (
            <Field label="Group">
              <div className="flex items-center gap-2">
                <Box size={11} style={{ color: "var(--on-surface-variant)" }} />
                <span style={{ fontSize: 12, color: "var(--on-surface-variant)" }}>{node.data.group}</span>
              </div>
            </Field>
          )}

          {/* Description */}
          {node.data.description && (
            <Field label="Description">
              <p style={{ fontSize: 12, color: "var(--on-surface-variant)", lineHeight: 1.6 }}>
                {node.data.description}
              </p>
            </Field>
          )}

          {/* Tech stack */}
          {node.data.tech && (
            <Field label="Tech Stack">
              <div
                style={{
                  background: "color-mix(in srgb, var(--on-surface) 4%, transparent)",
                  border: "1px solid color-mix(in srgb, var(--on-surface) 6%, transparent)",
                  borderRadius: 8,
                  padding: "6px 10px",
                  fontFamily: "monospace",
                  fontSize: 11,
                  color: "var(--on-surface-variant)",
                }}
              >
                {node.data.tech}
              </div>
            </Field>
          )}

          {files.length > 0 && (
            <Field label={`Evidence · ${files.length} ${files.length === 1 ? "file" : "files"}`}>
              {files.slice(0, MAX_LISTED_FILES).map((path) => (
                <FileLink key={path} path={path} sourceUrl={node.data.source_url} />
              ))}
              {files.length > MAX_LISTED_FILES && (
                <p style={{ fontSize: 10, color: "var(--on-surface-variant)" }}>+{files.length - MAX_LISTED_FILES} more</p>
              )}
            </Field>
          )}

          {connections.some((e) => e.evidence?.length) && (
            <Field label="Connections">
              {connections.map((e) => (
                <div key={e.id} style={{ marginBottom: 8 }}>
                  <p style={{ fontSize: 11, color: "var(--on-surface-variant)" }}>
                    {labelOf(e.source)} {e.label} {labelOf(e.target)}
                    {e.unverified && <span style={{ color: "#f59e0b" }}> · unverified</span>}
                  </p>
                  {e.evidence?.[0] && <FileLink path={e.evidence[0]} sourceUrl={node.data.source_url} />}
                </div>
              ))}
            </Field>
          )}

          {/* Node ID */}
          <div style={{ borderTop: "1px solid color-mix(in srgb, var(--on-surface) 4%, transparent)", paddingTop: 14, marginTop: 4 }}>
            <p
              style={{
                fontSize: 9,
                fontWeight: 800,
                letterSpacing: "0.1em",
                textTransform: "uppercase",
                color: "var(--on-surface-variant)",
                marginBottom: 5,
              }}
            >
              Node ID
            </p>
            <p
              style={{
                fontSize: 9,
                fontFamily: "monospace",
                color: "var(--on-surface-variant)",
                wordBreak: "break-all",
              }}
            >
              {node.id}
            </p>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
