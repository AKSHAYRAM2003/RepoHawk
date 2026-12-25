"use client";

import { useEffect, useRef, useState } from "react";
import { motion, useInView, useReducedMotion } from "framer-motion";
import { Check, FolderClosed } from "lucide-react";
import AgentIcon, { type Agent } from "@/components/dashboard/AgentIcon";

const TRAVEL = [0.45, 0, 0.1, 1] as const;
const ARRIVE = [0.25, 0.8, 0.25, 1] as const;

const COLUMNS = 5;
const FILES = [
  "routes.py", "", "orders.py", "", "mailer.py",
  "", "login.py", "session.py", "", "billing.py",
  "cart.py", "", "limits.py", ".env", "",
];
const [LOGIN, SESSION, BILLING, LIMITS, SECRETS] = [6, 7, 9, 12, 13];

const GREEN = "#0b8f6f";
const AMBER = "#d98a00";
const RED = "#d43d51";
const TEAL = "#1a7f9c";
const KNOWN = [GREEN, AMBER, GREEN, GREEN, AMBER, GREEN, AMBER, GREEN, GREEN, AMBER, GREEN, GREEN, RED, GREEN, AMBER];

/** Each agent's story: how long every beat lasts, and which of its three captions it belongs to. */
const STORY: Record<Agent, { ask: string; button: string; beats: { ms: number; caption: number }[] }> = {
  scout: {
    ask: "Add rate limiting to login",
    button: "Start Scout",
    beats: [
      { ms: 1700, caption: 0 }, { ms: 1100, caption: 1 }, { ms: 1100, caption: 1 }, { ms: 1100, caption: 1 }, { ms: 4200, caption: 2 },
    ],
  },
  "blind-spots": {
    ask: "acme/storefront",
    button: "Find my blind spots",
    beats: [
      { ms: 1400, caption: 0 }, { ms: 2100, caption: 0 }, { ms: 1000, caption: 1 }, { ms: 2200, caption: 1 }, { ms: 3800, caption: 2 },
    ],
  },
  backpack: {
    ask: "Whole repository, 128k",
    button: "Pack",
    beats: [
      { ms: 1500, caption: 0 }, { ms: 1100, caption: 1 }, { ms: 1100, caption: 1 }, { ms: 1700, caption: 1 }, { ms: 3800, caption: 2 },
    ],
  },
};

/** Column and row where the mascot stands on each beat. */
const PATH: Record<Agent, [number, number][]> = {
  scout: [[0, 1], [1, 1], [2, 1], [2, 2], [2, 2]],
  "blind-spots": [[0, 0], [4, 0], [4, 1], [4, 1], [4, 1]],
  backpack: [[2, 1], [2, 1], [2, 1], [2, 1], [2, 1]],
};

/** The order files go into the backpack: outside first, .env never. */
const PACKED_ON = FILES.map((_, i) => (i === SECRETS ? 99 : 1 + (i % 3)));

function File({ agent, beat, index }: { agent: Agent; beat: number; index: number }) {
  const column = index % COLUMNS;
  const row = Math.floor(index / COLUMNS);
  const name = FILES[index];
  let colour: string | null = null;
  let dim = false;
  let packed = false;
  let checked = false;

  if (agent === "scout") {
    const visit = [LOGIN, SESSION, LIMITS].indexOf(index) + 1;
    if (visit && beat >= visit) colour = TEAL;
    checked = beat === 4 && (index === LOGIN || index === LIMITS);
    dim = beat >= 1 && !visit;
    if (beat === 4 && index === SESSION) [colour, dim] = [null, true];
  } else if (agent === "blind-spots") {
    if (beat >= 1) colour = index === BILLING && beat === 4 ? GREEN : KNOWN[index];
    checked = beat === 4 && index === BILLING;
    dim = beat >= 2 && index !== BILLING;
  } else {
    packed = beat >= PACKED_ON[index];
    if (index === SECRETS && beat >= 3) dim = true;
  }

  return (
    <motion.div
      initial={false}
      animate={{
        x: packed ? `${(2 - column) * 108}%` : "0%",
        y: packed ? `${(1 - row) * 115}%` : "0%",
        scale: packed ? 0.15 : 1,
        opacity: packed ? 0 : dim ? 0.38 : 1,
      }}
      transition={{
        duration: packed ? 0.75 : 0.4,
        ease: packed ? TRAVEL : ARRIVE,
        delay: packed ? (index % 5) * 0.06 : agent === "blind-spots" && beat === 1 ? column * 0.32 : 0,
        opacity: { duration: packed ? 0.25 : 0.4, delay: packed ? 0.55 + (index % 5) * 0.06 : agent === "blind-spots" && beat === 1 ? column * 0.32 : 0 },
      }}
      className="relative flex h-14 flex-col justify-end rounded-lg border bg-surface-lowest p-1 pb-1.5 sm:h-16 sm:p-2"
      style={{
        borderColor: colour ? `color-mix(in srgb, ${colour} 70%, transparent)` : "var(--outline-variant)",
        transition: "border-color 0.4s",
        transitionDelay: agent === "blind-spots" && beat === 1 ? `${column * 0.32}s` : "0s",
      }}
    >
      <span
        className="absolute inset-0 rounded-[7px] transition-opacity duration-400"
        style={{
          background: `color-mix(in srgb, ${colour ?? "transparent"} 16%, transparent)`,
          opacity: colour ? 1 : 0,
          transitionDelay: agent === "blind-spots" && beat === 1 ? `${column * 0.32}s` : "0s",
        }}
      />
      {checked && (
        <span className="absolute top-1.5 left-1.5 flex size-4 animate-in items-center justify-center rounded-full bg-[#0b8f6f] text-white duration-200 zoom-in-50">
          <Check size={10} strokeWidth={3.5} />
        </span>
      )}
      {name ? (
        <span className="relative truncate text-[9.5px] leading-3 tracking-tight text-on-surface sm:tracking-normal sm:text-xs sm:leading-4">{name}</span>
      ) : (
        <span className="relative mb-1 h-1.5 rounded-full bg-on-surface/12" style={{ width: `${45 + ((index * 17) % 40)}%` }} />
      )}
    </motion.div>
  );
}

const show = (on: boolean, delay = 0) => ({
  initial: false as const,
  animate: { opacity: on ? 1 : 0, y: on ? 0 : 6 },
  transition: { duration: on ? 0.35 : 0.15, delay: on ? delay : 0, ease: ARRIVE },
});

function Result({ agent, beat }: { agent: Agent; beat: number }) {
  if (agent === "scout") {
    const ready = beat === 4;
    return (
      <>
        <motion.p {...show(ready)} className="font-medium">Change two files</motion.p>
        {[["login.py", "checks the password"], ["limits.py", "counts the attempts"]].map(([file, why], i) => (
          <motion.p key={file} {...show(ready, 0.12 + i * 0.08)} className="mt-1.5 truncate">
            {file} <span className="text-on-surface-variant">{why}</span>
          </motion.p>
        ))}
        <motion.p {...show(ready, 0.32)} className="mt-1.5 truncate text-on-surface-variant">Add a test: the sixth attempt is refused</motion.p>
      </>
    );
  }
  if (agent === "blind-spots") {
    const answered = beat === 4;
    return (
      <>
        <motion.p {...show(beat >= 3)} className="font-medium">What if a card is declined twice?</motion.p>
        <div className="mt-2.5 grid grid-cols-2 gap-2">
          {["Plan is paused", "It is ignored"].map((option, i) => (
            <motion.p
              key={option}
              {...show(beat >= 3, 0.1 + i * 0.08)}
              className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-2 transition-colors duration-200 ${answered && i === 0 ? "border-[#0b8f6f] bg-[#0b8f6f] text-white" : "border-outline-variant"}`}
            >
              {answered && i === 0 && <Check size={13} strokeWidth={3} className="shrink-0" />}
              <span className="truncate">{option}</span>
            </motion.p>
          ))}
        </div>
        <motion.p {...show(answered, 0.3)} className="mt-2.5 truncate text-on-surface-variant">Right for the second time. Proof: billing.py, line 41</motion.p>
      </>
    );
  }
  const share = [0, 0.34, 0.68, 0.92, 0.92][beat];
  return (
    <>
      <p className="flex justify-between gap-3">
        <span className="font-medium">{["Empty", "Packing", "Packing", "Packed", "Packed"][beat]}</span>
        <span className="text-on-surface-variant tabular-nums">{["0", "44k", "87k", "118k", "118k"][beat]} of 128k tokens</span>
      </p>
      <div className="mt-2.5 h-2 overflow-hidden rounded-full bg-on-surface/10">
        <motion.div initial={false} animate={{ scaleX: share }} transition={{ duration: 0.9, ease: TRAVEL }} className="h-full origin-left rounded-full bg-[#d98a00]" />
      </div>
      <motion.p {...show(beat === 4)} className="mt-3.5 flex items-center gap-2">
        <span className="flex size-4 shrink-0 items-center justify-center rounded-full bg-[#0b8f6f] text-white">
          <Check size={10} strokeWidth={3.5} />
        </span>
        <span className="truncate">Copied. Paste it into any AI chat</span>
      </motion.p>
    </>
  );
}

/**
 * One small codebase that each agent works on in its own way: what you give it at the top,
 * the agent at work in the middle, what you get at the bottom.
 */
export default function AgentStage({ agent, label, onCaption, onEnd }: {
  agent: Agent;
  label: string;
  onCaption?: (caption: number) => void;
  /** Without it, the story starts over. */
  onEnd?: () => void;
}) {
  const stage = useRef<HTMLDivElement>(null);
  const inView = useInView(stage, { amount: 0.4 });
  const still = useReducedMotion();
  const { ask, button, beats } = STORY[agent];
  const [playing, setBeat] = useState(0);
  const beat = still ? beats.length - 1 : playing;

  useEffect(() => {
    onCaption?.(beats[beat].caption);
    if (still || !inView) return;
    const timer = setTimeout(() => {
      if (beat < beats.length - 1) setBeat(beat + 1);
      else if (onEnd) onEnd();
      else setBeat(0);
    }, beats[beat].ms);
    return () => clearTimeout(timer);
  }, [beat, beats, inView, still, onCaption, onEnd]);

  const [column, row] = PATH[agent][beat];

  return (
    <div ref={stage} role="img" aria-label={label} className="w-full text-xs text-on-surface select-none sm:text-[13px]">
      <div aria-hidden="true">
        <div className="flex items-center gap-2 rounded-xl border border-outline-variant bg-surface-lowest py-1.5 pr-1.5 pl-3">
          {agent !== "scout" && <FolderClosed size={14} className="shrink-0 text-on-surface-variant" />}
          <span className="min-w-0 flex-1 truncate">{ask}</span>
          <motion.span
            initial={false}
            animate={{ scale: beat === 0 && !still ? [1, 1, 0.94, 1] : 1 }}
            transition={{ duration: 1.3, times: [0, 0.72, 0.84, 1] }}
            className="shrink-0 rounded-lg bg-on-surface px-3 py-2 leading-none font-medium text-surface"
          >
            {button}
          </motion.span>
        </div>

        <div className="relative mt-4 grid grid-cols-5 gap-1.5 sm:gap-2">
          {FILES.map((_, i) => (
            <File key={i} agent={agent} beat={beat} index={i} />
          ))}
          <motion.div
            initial={false}
            animate={{ left: `${column * 20 + 13.5}%`, top: `${(row * 100) / 3 + 7}%` }}
            transition={{ duration: agent === "blind-spots" && beat === 1 ? 1.7 : 0.75, ease: TRAVEL }}
            className="absolute z-10 -translate-x-1/2 -translate-y-1/2"
          >
            <motion.div
              animate={still ? {} : agent === "blind-spots" ? { y: [0, -5, 0] } : agent === "backpack" && beat >= 1 && beat <= 3 ? { scale: [1, 1.14, 1] } : { y: 0, scale: 1 }}
              transition={agent === "backpack" ? { duration: 0.45, delay: 0.65, ease: ARRIVE } : { duration: 1.6, repeat: Infinity, ease: "easeInOut" }}
              key={agent === "backpack" ? beat : agent}
              className={agent === "backpack" ? "-ml-6 mt-5" : "max-sm:[&_img]:size-8!"}
            >
              <AgentIcon agent={agent} size={agent === "backpack" ? 72 : 46} />
            </motion.div>
          </motion.div>
        </div>

        <div className="mt-4 h-[126px] rounded-xl border border-outline-variant bg-surface-lowest p-3.5 leading-4 sm:h-[132px]">
          <Result agent={agent} beat={beat} />
        </div>
      </div>
    </div>
  );
}
