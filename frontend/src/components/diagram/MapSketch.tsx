"use client";

import { useEffect, useRef } from "react";
import { useReducedMotion } from "framer-motion";

type Point = [number, number];

// x, y, colour of the same kind of part on the real map
const BOXES: [number, number, string][] = [
  [0, 52, "#f59e0b"], [128, 14, "#8b5cf6"], [128, 90, "#8b5cf6"], [256, 0, "#10b981"], [256, 52, "#10b981"], [256, 104, "#10b981"], [384, 28, "#06b6d4"], [384, 80, "#ec4899"],
];
const LINKS: [number, number][] = [[0, 1], [0, 2], [1, 3], [1, 4], [2, 4], [2, 5], [3, 6], [4, 6], [5, 7]];
// The layer each column of boxes sits in: x, top, bottom, colour
const LAYER_BOXES: [number, number, number, string][] = [[0, 52, 84, "#f59e0b"], [128, 14, 122, "#8b5cf6"], [256, 0, 136, "#10b981"], [384, 28, 112, "#06b6d4"]];
const TEXT = [46, 34, 52, 40, 50, 36, 44, 38];
const [WIDTH, HEIGHT] = [96, 32];
const PILE: Point = [48, 18];

/** What each step does to a box or link. Each is a CSS variable that runs from 0 to 1. */
const LAYERS = ["--placed", "--read", "--indexed", "--drawn", "--checked"];
const DRAWN = 3;

interface Stop {
  target: SVGElement;
  /** Which variables this fills, and how far along each is at `t`. */
  fill: Record<string, (t: number) => number>;
  at: (t: number) => Point;
  ms: number;
  carries?: boolean;
}

const ease = (t: number) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);
const between = (from: number, to: number) => (t: number) => Math.min(1, Math.max(0, (t - from) / (to - from)));
const mix = (a: Point, b: Point, t: number): Point => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
const shuffled = <T,>(items: T[]) => items.map((item) => [Math.random(), item] as const).sort((a, b) => a[0] - b[0]).map(([, item]) => item);

function linkPath([from, to]: [number, number]) {
  const [x1, y1] = [BOXES[from][0] + WIDTH, BOXES[from][1] + HEIGHT / 2];
  const [x2, y2] = [BOXES[to][0], BOXES[to][1] + HEIGHT / 2];
  return `M${x1} ${y1} H${(x1 + x2) / 2} V${y2} H${x2}`;
}

const drawLink = (link: SVGPathElement, ms: number): Stop => {
  const length = link.getTotalLength();
  return {
    target: link, ms, fill: { "--drawn": ease },
    at: (t) => { const p = link.getPointAtLength(ease(t) * length); return [p.x, p.y]; },
  };
};

/** One round of pointer work for the step being worked on. */
function stopsFor(step: number, boxes: SVGGElement[], links: SVGPathElement[]): Stop[] {
  if (step === DRAWN) return links.map((link) => drawLink(link, 360));
  return shuffled(
    boxes.map((target, i): Stop => {
      const [x, y] = BOXES[i];
      if (step === 0) return { target, ms: 450, carries: true, at: (t) => mix(PILE, [x + 48, y + 16], ease(t)), fill: { "--placed": between(0.8, 1) } };
      if (step === 1) return { target, ms: 380, at: (t) => [x + 32 + TEXT[i] * t, y + 16], fill: { "--read": (t) => t } };
      if (step === 2) return { target, ms: 320, at: () => [x + 17, y + 16], fill: { "--indexed": ease } };
      return { target, ms: 260, at: () => [x + 84, y + 16], fill: { "--checked": ease } };
    })
  );
}

/** The whole map drawn from nothing: each box is outlined, then the links that lead to it. */
function drawingStops(boxes: SVGGElement[], links: SVGPathElement[]): Stop[] {
  return boxes.flatMap((target, i) => {
    const outline = target.querySelector<SVGRectElement>("[data-outline]")!;
    const length = outline.getTotalLength();
    const box: Stop = {
      target, ms: 260,
      at: (t) => { const p = outline.getPointAtLength(ease(t) * length); return [p.x, p.y]; },
      fill: { "--placed": ease, "--read": between(0.6, 1), "--indexed": between(0.5, 0.9) },
    };
    return [...links.filter((_, l) => LINKS[l][1] === i).map((link) => drawLink(link, 170)), box];
  });
}

/**
 * A sketch of the map that a pointer works on, for as long as it is on screen.
 * `step` is the analysis step being done: earlier steps stay finished and this one is acted out.
 * With "draw" the pointer draws the whole map instead.
 */
export default function MapSketch({ step, className = "" }: { step: number | "draw"; className?: string }) {
  const svg = useRef<SVGSVGElement>(null);
  const pointer = useRef<SVGGElement>(null);
  const still = useReducedMotion();

  useEffect(() => {
    const boxes = [...svg.current!.querySelectorAll<SVGGElement>("[data-box]")];
    const links = [...svg.current!.querySelectorAll<SVGPathElement>("[data-link]")];
    const hand = pointer.current!;
    const drawing = step === "draw";
    const set = (value: (layer: number) => number) => {
      for (const el of [...boxes, ...links]) LAYERS.forEach((name, layer) => el.style.setProperty(name, String(value(layer))));
    };

    if (still || (!drawing && step >= LAYERS.length)) {
      set((layer) => (drawing ? Number(layer <= DRAWN) : Number(layer < step)));
      hand.style.opacity = "0";
      return;
    }

    let alive = true;
    let frame = 0;
    const play = (ms: number, draw: (t: number) => void) =>
      new Promise<void>((done) => {
        let start: number | undefined;
        const tick = (now: number) => {
          // The page can drop the drawing a frame before this effect is cleaned up, and a dropped path has no points.
          if (!alive || !hand.isConnected) return;
          start ??= now;
          const t = Math.min(1, (now - start) / ms);
          draw(t);
          if (t < 1) frame = requestAnimationFrame(tick);
          else done();
        };
        frame = requestAnimationFrame(tick);
      });

    // The sketch fills whatever room it has, but the pointer stays about the size of a real one.
    const size = Math.min(1.3, 700 / svg.current!.clientWidth);
    let where: Point = drawing ? [0, 60] : [230, 70];
    const move = (to: Point, scale = 1) => {
      where = to;
      hand.setAttribute("transform", `translate(${to[0]} ${to[1]}) scale(${scale * size})`);
    };

    const work = async () => {
      set((layer) => Number(!drawing && layer < step));
      hand.style.opacity = "1";
      while (alive) {
        const stops = drawing ? drawingStops(boxes, links) : stopsFor(step, boxes, links);
        for (const stop of stops) {
          const from = where;
          const to = stop.at(0);
          const distance = Math.hypot(to[0] - from[0], to[1] - from[1]);
          if (distance > 1) await play((drawing ? 40 : 110) + distance * (drawing ? 0.35 : 0.6), (t) => move(mix(from, to, ease(t))));
          hand.dataset.carries = String(!!stop.carries);
          await play(stop.ms, (t) => {
            // A short press as it starts on something.
            move(stop.at(t), 1 - 0.14 * Math.sin(Math.PI * Math.min(1, t * 4)));
            for (const [name, amount] of Object.entries(stop.fill)) stop.target.style.setProperty(name, String(amount(t)));
          });
          hand.dataset.carries = "false";
        }
        await play(500, () => {});
        await play(250, (t) => set((layer) => (drawing ? (layer <= DRAWN ? 1 - t : 0) : layer < step ? 1 : layer === step ? 1 - t : 0)));
      }
    };
    work();

    return () => {
      alive = false;
      cancelAnimationFrame(frame);
    };
  }, [step, still]);

  return (
    <svg ref={svg} viewBox="-12 -20 504 172" aria-hidden className={`map-sketch overflow-visible ${className}`}>
      <defs>
        <linearGradient id="pointer-fill" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#3a57bb" />
          <stop offset="1" stopColor="#00a195" />
        </linearGradient>
      </defs>

      {LAYER_BOXES.map(([x, top, bottom, colour]) => (
        <rect key={x} x={x - 8} y={top - 8} width={WIDTH + 16} height={bottom - top + 16} rx={10} fill={colour} fillOpacity={0.05} stroke={colour} strokeOpacity={0.25} />
      ))}

      {step === 0 && (
        <g className="fill-surface-container-lowest stroke-outline" strokeWidth={1.25}>
          {[[-7, 3], [-3.5, 0], [0, -3]].map(([dx, dy], i) => (
            <rect key={i} x={PILE[0] - 8 + dx} y={PILE[1] - 9 + dy} width={16} height={20} rx={3} />
          ))}
        </g>
      )}

      {LINKS.map((link, i) => (
        <path key={i} data-link d={linkPath(link)} pathLength={1} fill="none" stroke="var(--primary)" strokeWidth={1} className="sketch-link" />
      ))}

      {BOXES.map(([x, y, colour], i) => (
        <g key={i} data-box style={{ "--box": colour } as React.CSSProperties}>
          {step !== "draw" && <rect x={x} y={y} width={WIDTH} height={HEIGHT} rx={8} fill="none" stroke="var(--outline-variant)" strokeWidth={1} strokeDasharray="4 4" />}
          <rect x={x} y={y} width={WIDTH} height={HEIGHT} rx={8} className="sketch-body" />
          <rect data-outline x={x} y={y} width={WIDTH} height={HEIGHT} rx={8} pathLength={1} fill="none" strokeWidth={1} className={step === "draw" ? "sketch-outline sketch-traced" : "sketch-outline"} />
          <circle cx={x + 17} cy={y + 16} r={15} className="sketch-ripple" />
          <rect x={x + 10} y={y + 9} width={14} height={14} rx={4} fill={colour} className="sketch-chip" />
          <g className="sketch-text">
            <rect x={x + 32} y={y + 10} width={TEXT[i]} height={4.5} rx={2.25} />
            <rect x={x + 32} y={y + 18.5} width={TEXT[i] * 0.7} height={3} rx={1.5} opacity={0.6} />
          </g>
          <g className="sketch-check">
            <circle cx={x + 96} cy={y} r={8} fill="#0b8f6f" />
            <path d={`M${x + 92.5} ${y + 0.3} l2.5 2.5 l4.6 -5`} pathLength={1} fill="none" stroke="#fff" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" />
          </g>
        </g>
      ))}

      <g ref={pointer} className="sketch-pointer" style={{ opacity: 0 }}>
        <rect x={-18} y={-20} width={16} height={20} rx={3} className="sketch-carried" />
        <circle r={13} className="sketch-glow" />
        <path d="M0 0 L6.8 22.9 L11.6 13.5 L21.3 9.6 Z" fill="url(#pointer-fill)" stroke="#fff" strokeWidth={1.75} strokeLinejoin="round" />
      </g>
    </svg>
  );
}
