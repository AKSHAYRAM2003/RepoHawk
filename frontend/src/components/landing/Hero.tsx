"use client";

import { useRef } from "react";
import { motion, useScroll, useTransform } from "framer-motion";
import { ArrowRight, Check } from "lucide-react";
import AnalyzeCTA from "./AnalyzeCTA";
import MacWindow from "./MacWindow";
import ShowcaseVideo from "./ShowcaseVideo";

const DIAGRAM_ALT =
  "RepoHawk analyzes a GitHub repository in five steps and draws its architecture. Clicking Redis opens its properties and the line of code behind it. In the QA Agent tab, the question \"What databases are used?\" gets a short answer that cites files and line numbers.";

const HIGHLIGHTS = ["Architecture map", "Answers that name files", "Change plans", "Blind spot questions"];

export default function Hero() {
  const panel = useRef<HTMLDivElement>(null);
  const { scrollYProgress } = useScroll({ target: panel, offset: ["start end", "start 0.15"] });
  const scale = useTransform(scrollYProgress, [0, 1], [0.92, 1]);

  return (
    <section className="relative isolate -mt-20 px-4 pt-36 sm:px-6 md:pt-40">
      <div aria-hidden="true" className="landing-hero-bg absolute inset-x-0 top-0 -z-10" />

      <div className="landing-hero mx-auto flex max-w-[1100px] flex-col items-center text-center text-white">
        <h1 className="font-sans text-4xl leading-[1.06] font-normal tracking-[-0.03em] text-balance sm:text-6xl lg:text-[84px]">
          <span className="landing-line">
            <span>See how your codebase</span>
          </span>{" "}
          <span className="landing-line">
            <span>
              <span className="landing-accent">fits together</span> before
            </span>
          </span>{" "}
          <span className="landing-line">
            <span>you change a line</span>
          </span>
        </h1>
        <p className="landing-rise mt-7 max-w-[720px] text-lg leading-8 sm:text-xl text-pretty text-white/80 [animation-delay:250ms]">
          Paste a GitHub link. RepoHawk maps the parts of your project and how they connect, answers questions with the files it read, plans a change before you make it, and checks what you really know about the code.
        </p>
        <div className="landing-rise mt-9 flex flex-wrap items-center justify-center gap-3 [animation-delay:350ms]">
          <AnalyzeCTA className="bg-white px-8! py-3.5! text-base! text-[#0a0f24] shadow-xl shadow-black/25" />
          <a
            href="#how-it-works"
            className="group flex items-center gap-2 rounded-full border border-white/35 px-7 py-3.5 text-base leading-5 text-white transition-colors hover:border-white hover:bg-white/10"
          >
            See how it works
            <ArrowRight size={16} strokeWidth={1.5} className="transition-transform group-hover:translate-x-0.5" />
          </a>
        </div>
        <ul className="landing-rise mt-8 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-sm text-white/75 [animation-delay:400ms]">
          {HIGHLIGHTS.map((item) => (
            <li key={item} className="flex items-center gap-2">
              <Check size={15} strokeWidth={2} className="text-[#5fd8bb]" />
              {item}
            </li>
          ))}
        </ul>
      </div>

      <div ref={panel} className="landing-rise mx-auto mt-16 max-w-[1200px] [animation-delay:450ms]">
        <motion.div style={{ scale }} className="motion-reduce:transform-none!">
          <MacWindow title="repohawk / microblog" footer="Shown on microblog, a public Flask project.">
            <ShowcaseVideo name="diagram" alt={DIAGRAM_ALT} width={1200} height={680} className="hidden md:block" />
            <ShowcaseVideo name="diagram-compact" alt={DIAGRAM_ALT} width={560} height={520} className="md:hidden" />
          </MacWindow>
        </motion.div>
      </div>
    </section>
  );
}
