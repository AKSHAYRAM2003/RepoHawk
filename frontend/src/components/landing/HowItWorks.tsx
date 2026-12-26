"use client";

import { useEffect, useRef, useState } from "react";
import { AnimatePresence, animate, motion, useInView, useReducedMotion } from "framer-motion";
import { Check, Compass, Eye, FileCode, GitBranch, Map as MapIcon, MessageSquare } from "lucide-react";
import SectionHeading from "./SectionHeading";
import TrafficLights from "@/components/TrafficLights";

const STEPS = [
  {
    icon: GitBranch,
    title: "Connect a repository",
    short: "Connect",
    text: "Paste a GitHub URL, or upload the project as a .zip or .tar.gz file of up to 50 MB.",
    window: "New repository",
  },
  {
    icon: MapIcon,
    title: "Read the map",
    short: "Read map",
    text: "Parts are laid out in layers, from the interface down to the data. Links are read in Python, JavaScript and TypeScript.",
    window: "Architecture map",
  },
  {
    icon: MessageSquare,
    title: "Put it to work",
    short: "Use it",
    text: "Ask a question, plan a change with Scout, or check your blind spots.",
    window: "Ask RepoHawk",
  },
];

const STAGES = ["Cloning repository", "Parsing files", "Indexing code", "Laying out the map", "Checking every link"];

const NODES = [
  { name: "Main", x: 40, y: 34, layer: "ui" },
  { name: "Auth", x: 200, y: 34, layer: "ui" },
  { name: "Api", x: 360, y: 34, layer: "ui" },
  { name: "App", x: 200, y: 146, layer: "service" },
  { name: "Redis", x: 40, y: 258, layer: "data" },
  { name: "Database", x: 200, y: 258, layer: "data" },
  { name: "Elasticsearch", x: 360, y: 258, layer: "data" },
];

const LINKS = [
  "M100 74 V110 H260 V146",
  "M260 74 V146",
  "M420 74 V110 H260 V146",
  "M260 186 V222 H100 V258",
  "M260 186 V258",
  "M260 186 V222 H420 V258",
];

const TOOLS = [
  { icon: MessageSquare, name: "Chat" },
  { icon: Compass, name: "Scout" },
  { icon: Eye, name: "Blind Spots" },
];

// From backend/evals, measured on 22 December 2026. Change these only after a new run.
const RESULTS = [
  { value: 87, label: "of the expected parts were found" },
  { value: 77, label: "of the boxes drawn were correct" },
  { value: 66, label: "of the links drawn were correct" },
  { value: 78, label: "of searches found the right file" },
];

const appear = (delay: number) => ({
  initial: { opacity: 0, y: 8 },
  animate: { opacity: 1, y: 0 },
  transition: { delay, duration: 0.35 },
});

function ConnectPreview() {
  return (
    <>
      <motion.p {...appear(0)} className="text-sm text-outline">
        GitHub repository URL
      </motion.p>
      <motion.div {...appear(0.05)} className="mt-2 flex flex-col gap-2 sm:flex-row">
        <p className="min-w-0 flex-1 rounded-xl border-2 border-primary/50 bg-primary/5 px-4 py-2.5 font-mono text-sm max-sm:px-2.5 max-sm:text-[11px] max-sm:leading-5">
          <span className="landing-type">github.com/miguelgrinberg/microblog</span>
        </p>
        <p className="landing-cta rounded-xl px-5 py-3 text-center text-sm text-white">Run RepoHawk</p>
      </motion.div>
      <motion.div {...appear(0.2)} className="mt-6 h-2 overflow-hidden rounded-full bg-primary/10">
        <motion.span
          initial={{ scaleX: 0 }}
          animate={{ scaleX: 1 }}
          transition={{ delay: 1.1, duration: 2.6, ease: "linear" }}
          className="landing-bar block h-full origin-left"
        />
      </motion.div>
      <ul className="mt-4 grid gap-2">
        {STAGES.map((stage, i) => (
          <motion.li
            key={stage}
            {...appear(0.3 + i * 0.08)}
            className="flex items-center justify-between rounded-xl border border-outline-variant/70 px-4 py-2.5 text-sm max-sm:py-1.5"
          >
            {stage}
            <motion.span
              initial={{ scale: 0 }}
              animate={{ scale: 1 }}
              transition={{ delay: 1.4 + i * 0.5, type: "spring", stiffness: 320, damping: 18 }}
              className="landing-cta flex size-5 items-center justify-center rounded-full text-white"
            >
              <Check size={12} strokeWidth={3} />
            </motion.span>
          </motion.li>
        ))}
      </ul>
    </>
  );
}

function MapPreview() {
  return (
    <>
      <svg viewBox="0 0 520 320" role="img" aria-label="A layered map of microblog" className="h-auto w-full">
        {[18, 130, 242].map((y) => (
          <rect key={y} x="8" y={y} width="504" height="72" rx="14" className="fill-primary/5 stroke-outline-variant" strokeDasharray="5 5" />
        ))}
        {LINKS.map((d, i) => (
          <motion.path
            key={d}
            d={d}
            fill="none"
            strokeWidth={i === 3 ? 3 : 1.5}
            className={i === 3 ? "stroke-primary" : "stroke-outline/50"}
            initial={{ pathLength: 0 }}
            animate={{ pathLength: 1 }}
            transition={{ delay: 0.7 + i * 0.15, duration: 0.6 }}
          />
        ))}
        {NODES.map((node, i) => (
          <motion.g key={node.name} {...appear(0.1 + i * 0.07)}>
            <rect
              x={node.x}
              y={node.y}
              width="120"
              height="40"
              rx="10"
              className={`fill-(--card) ${node.name === "Redis" ? "stroke-primary" : "stroke-outline-variant"}`}
              strokeWidth={node.name === "Redis" ? 2 : 1}
            />
            <circle cx={node.x + 16} cy={node.y + 20} r="4" fill={node.layer === "data" ? "#00a195" : "#4a50c5"} />
            <text x={node.x + 28} y={node.y + 25} fontSize="13" className="fill-on-surface">
              {node.name}
            </text>
          </motion.g>
        ))}
      </svg>
      <motion.p {...appear(1.8)} className="mt-4 flex items-center gap-2 rounded-xl bg-primary/10 px-4 py-3 text-sm text-primary">
        <FileCode size={16} className="shrink-0" />
        App uses Redis, proved by app/__init__.py line 43
      </motion.p>
    </>
  );
}

function WorkPreview() {
  return (
    <>
      <motion.p {...appear(0.1)} className="landing-cta ml-auto w-fit rounded-2xl rounded-br-md px-4 py-2.5 text-sm text-white">
        What is Redis used for?
      </motion.p>
      <ul className="mt-4 flex flex-col gap-2 text-sm text-on-surface-variant">
        {["Searched the code for redis", "Read app/__init__.py"].map((line, i) => (
          <motion.li key={line} {...appear(0.6 + i * 0.5)} className="flex items-center gap-2">
            <Check size={14} className="text-[#00a195]" />
            {line}
          </motion.li>
        ))}
      </ul>
      <motion.div {...appear(1.7)} className="mt-4 rounded-2xl rounded-bl-md border border-outline-variant p-4 text-sm leading-6">
        Redis backs the task queue. The app connects to it and creates the <code>microblog-tasks</code> queue.
        <span className="mt-3 flex flex-wrap gap-2">
          {["app/__init__.py:43", "app/__init__.py:44"].map((file) => (
            <span key={file} className="rounded-lg bg-primary/10 px-2.5 py-1 font-mono text-xs text-primary">
              {file}
            </span>
          ))}
        </span>
      </motion.div>
      <ul className="mt-6 grid grid-cols-3 gap-2">
        {TOOLS.map((tool, i) => (
          <motion.li
            key={tool.name}
            {...appear(2.1 + i * 0.12)}
            className="flex flex-col items-center gap-2 rounded-xl border border-outline-variant py-3 text-xs sm:text-sm"
          >
            <tool.icon size={18} strokeWidth={1.5} className="text-primary" />
            {tool.name}
          </motion.li>
        ))}
      </ul>
    </>
  );
}

const PREVIEWS = [ConnectPreview, MapPreview, WorkPreview];

/** A figure that flips in and counts up each time it scrolls into view. */
function Figure({ value, label, delay }: { value: number; label: string; delay: number }) {
  const card = useRef<HTMLDivElement>(null);
  const number = useRef<HTMLSpanElement>(null);
  const inView = useInView(card, { amount: 0.6 });
  const still = useReducedMotion();

  useEffect(() => {
    const element = number.current;
    if (!element || still) return;
    if (!inView) {
      element.textContent = "0%";
      return;
    }
    const controls = animate(0, value, {
      delay,
      duration: 1.4,
      ease: [0.22, 1, 0.36, 1],
      onUpdate: (current) => {
        element.textContent = `${Math.round(current)}%`;
      },
    });
    return () => controls.stop();
  }, [inView, still, value, delay]);

  const shown = inView || still;

  return (
    <div ref={card} className="[perspective:900px]">
      <motion.div
        initial={false}
        animate={{ rotateX: shown ? 0 : -90, opacity: shown ? 1 : 0 }}
        transition={{ delay: shown ? delay : 0, duration: still ? 0 : 0.7, ease: [0.22, 1, 0.36, 1] }}
        className="landing-card h-full origin-top p-6 max-sm:p-4"
      >
        <p className="sr-only">
          {value}% {label}
        </p>
        <div aria-hidden="true">
          <span ref={number} className="landing-figure text-6xl max-sm:text-4xl leading-none tracking-[-0.04em] tabular-nums">
            {value}%
          </span>
          <span className="mt-5 block h-2.5 max-sm:mt-3 max-sm:h-1.5 overflow-hidden rounded-full bg-primary/15">
            <motion.span
              initial={false}
              animate={{ scaleX: shown ? value / 100 : 0 }}
              transition={{ delay: shown ? delay : 0, duration: still ? 0 : 1.4, ease: [0.22, 1, 0.36, 1] }}
              className="landing-bar block h-full origin-left rounded-full"
            />
          </span>
          <span className="mt-4 block text-base leading-6 max-sm:mt-2.5 max-sm:text-[13px] max-sm:leading-5 text-on-surface-variant">{label}</span>
        </div>
      </motion.div>
    </div>
  );
}

export default function HowItWorks() {
  const [step, setStep] = useState(0);
  const steps = useRef<HTMLDivElement>(null);
  const inView = useInView(steps, { amount: 0.3 });
  const Preview = PREVIEWS[step];

  return (
    <section id="how-it-works" className="landing-band py-24 md:py-32">
      <div className="mx-auto max-w-[1248px] px-6">
        <SectionHeading
          label="How it works"
          title="From a repository to a map in three steps"
          lead="The steps play in turn. Choose one to jump to it."
        />

        <div ref={steps} className="landing-steps mt-14 grid grid-cols-1 gap-5 max-sm:mt-8 max-sm:gap-3 lg:grid-cols-[5fr_7fr]">
          {/* Phones get three small tabs and one description, so the preview stays on the same screen. */}
          <ol className="flex flex-col gap-3 max-sm:grid max-sm:grid-cols-3 max-sm:gap-2">
            {STEPS.map((item, i) => (
              <li key={item.title} className="flex-1">
                <button
                  type="button"
                  onClick={() => setStep(i)}
                  aria-pressed={step === i}
                  className="landing-card relative flex h-full w-full items-center gap-4 overflow-hidden p-5 text-left max-sm:flex-col max-sm:gap-2 max-sm:px-1 max-sm:pt-3 max-sm:pb-3.5 max-sm:text-center transition-[border-color,box-shadow] aria-pressed:border-primary! aria-pressed:shadow-lg aria-pressed:shadow-primary/10"
                >
                  <span
                    className={`flex size-11 shrink-0 items-center justify-center rounded-xl transition-colors ${step === i ? "landing-cta text-white" : "bg-primary/10 text-primary"}`}
                  >
                    <item.icon size={20} strokeWidth={1.5} />
                  </span>
                  <span className="text-sm leading-5 sm:hidden">{item.short}</span>
                  <span className="max-sm:hidden">
                    <span className="block text-xl leading-7 tracking-[-0.025em]">
                      {i + 1}. {item.title}
                    </span>
                    <span className="mt-1.5 block text-base leading-6 text-pretty text-on-surface-variant">{item.text}</span>
                  </span>
                  {/* The bar times the step; when it fills, the next one opens. */}
                  {step === i && (
                    <span
                      aria-hidden="true"
                      onAnimationEnd={() => setStep((i + 1) % STEPS.length)}
                      style={{ animationPlayState: inView ? undefined : "paused" }}
                      className="landing-progress landing-bar absolute bottom-0 left-0 h-1 w-full origin-left"
                    />
                  )}
                </button>
              </li>
            ))}
          </ol>
          <p className="min-h-18 text-base leading-6 text-pretty text-on-surface-variant sm:hidden">{STEPS[step].text}</p>

          <div className="landing-preview landing-night flex min-h-[520px] items-center rounded-2xl p-4 max-sm:min-h-[504px] max-sm:p-3 sm:p-8">
            <div className="landing-window mx-auto w-full max-w-[520px] rounded-2xl">
              <div aria-hidden="true" className="landing-window-bar flex h-10 items-center gap-2 px-4">
                <TrafficLights />
                <span className="mx-auto pr-12 text-xs text-on-surface-variant">{STEPS[step].window}</span>
              </div>
              <div className="p-5 text-on-surface max-sm:p-3.5 sm:min-h-[400px]">
                <AnimatePresence mode="wait" initial={false}>
                  <motion.div key={step} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
                    {/* Mounted only on screen, so each preview starts from its first frame. */}
                    {inView && <Preview />}
                  </motion.div>
                </AnimatePresence>
              </div>
            </div>
          </div>
        </div>

        <div className="mt-20 max-sm:mt-12">
          <h3 className="font-sans text-2xl leading-8 font-normal tracking-[-0.025em] sm:text-3xl">How accurate is the map?</h3>
          <div className="mt-8 grid gap-5 max-sm:mt-5 max-sm:grid-cols-2 max-sm:gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {RESULTS.map((result, i) => (
              <Figure key={result.label} {...result} delay={i * 0.12} />
            ))}
          </div>
          <p className="mt-6 max-w-[640px] text-sm leading-6 text-outline">
            Our own test on 5 public repositories, 22 December 2026, averaged. It is a small set, so treat the map as a
            guide and open the files to confirm.
          </p>
        </div>
      </div>
    </section>
  );
}
