"use client";

import { memo } from "react";
import { BaseEdge, EdgeLabelRenderer, useStore, type EdgeProps } from "@xyflow/react";
import { arrowHead, roundedPath, type Route } from "./edgeRouting";

export interface FlowEdgeData extends Record<string, unknown> {
  relation: string;
  route: Route;
  text?: string;
  unverified?: boolean;
  /** "on" while the box at either end is picked, "off" while another one is. */
  focus?: "on" | "off";
  showText?: boolean;
}

/** Each kind of link has one colour, set for both themes in globals.css. */
export const RELATION_COLOUR: Record<string, string> = {
  "data-flow": "var(--link-data)",
  "build-dep": "var(--link-import)",
};
export const DEFAULT_RELATION_COLOUR = "var(--link-call)";

export default memo(function AwsFlowEdge({ id, data }: EdgeProps) {
  const { relation, route, text, unverified, focus, showText } = data as FlowEdgeData;
  const colour = RELATION_COLOUR[relation] ?? DEFAULT_RELATION_COLOUR;
  // Lines keep their thickness on screen when zoomed out, and arrowheads shrink less than the map.
  const grow = useStore((s) => Math.round(Math.min(2, Math.max(1, 0.6 / s.transform[2])) * 4) / 4);
  const readable = useStore((s) => s.transform[2] > 0.5);
  const path = roundedPath(route.points, 12, 9 * grow);
  const opacity = focus === "off" ? 0.12 : 1;

  return (
    <>
      <BaseEdge
        id={id}
        path={path}
        interactionWidth={0}
        style={{
          stroke: colour,
          strokeWidth: focus === "on" ? 2.5 : 1.5,
          vectorEffect: "non-scaling-stroke",
          strokeDasharray: unverified ? "2 5" : undefined,
          strokeLinecap: "round",
          opacity,
          transition: "opacity 0.2s, stroke-width 0.2s",
        }}
      />
      <path d={arrowHead(route.points, 11 * grow, 5.5 * grow)} style={{ fill: colour, opacity, transition: "opacity 0.2s" }} />

      {focus === "on" && (
        <circle r={3.5 * grow} style={{ fill: colour }} className="motion-reduce:hidden">
          <animateMotion dur="1.8s" repeatCount="indefinite" path={path} />
        </circle>
      )}

      {text && showText && readable && focus !== "off" && (
        <EdgeLabelRenderer>
          <div
            className="nodrag nopan pointer-events-none absolute z-30 rounded-full border bg-surface-lowest px-2 py-px text-[10px] font-medium whitespace-nowrap"
            style={{
              transform: `translate(-50%, -50%) translate(${route.label.x}px,${route.label.y}px)`,
              borderColor: `color-mix(in srgb, ${colour} 45%, transparent)`,
              color: `color-mix(in srgb, ${colour} 75%, var(--on-surface))`,
            }}
          >
            {text}
          </div>
        </EdgeLabelRenderer>
      )}
    </>
  );
});
