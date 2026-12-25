"use client";

import { useRef, useState } from "react";
import { motion, useScroll, useTransform } from "framer-motion";
import { Check } from "lucide-react";
import AnalyzeCTA from "./AnalyzeCTA";
import DemoPopup from "./DemoPopup";
import LaunchVideo from "./LaunchVideo";

const HIGHLIGHTS = ["Architecture map", "Answers that name files", "Change plans", "Blind spot questions"];

export default function Hero() {
  const panel = useRef<HTMLDivElement>(null);
  const [demoOpen, setDemoOpen] = useState(false);
  const { scrollYProgress } = useScroll({ target: panel, offset: ["start end", "start 0.15"] });
  const scale = useTransform(scrollYProgress, [0, 1], [0.92, 1]);

  return (
    <section className="relative isolate -mt-20 px-4 pt-32 sm:px-6 sm:pt-36 md:pt-40">
      <div aria-hidden="true" className="landing-hero-bg absolute inset-x-0 top-0 -z-10" />

      <div className="landing-hero mx-auto flex max-w-[1100px] flex-col items-center text-center text-white">
        <h1 className="font-sans text-[clamp(1.75rem,8.2vw,2.5rem)] leading-[1.1] font-normal tracking-[-0.03em] text-balance sm:text-6xl sm:leading-[1.06] lg:text-[84px]">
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
        <p className="landing-rise mt-5 max-w-[720px] text-base leading-7 sm:mt-7 sm:text-xl sm:leading-8 text-pretty text-white/80 [animation-delay:250ms]">
          <span className="sm:hidden">
            Paste a GitHub link. See how the parts connect, ask questions, and plan a change before you make it.
          </span>
          <span className="max-sm:hidden">
            Paste a GitHub link. RepoHawk maps the parts of your project and how they connect, answers questions with the files it read, plans a change before you make it, and checks what you really know about the code.
          </span>
        </p>
        <div className="landing-rise mt-8 flex flex-wrap items-center justify-center gap-3 max-sm:w-full max-sm:max-w-xs max-sm:flex-col max-sm:items-stretch sm:mt-9 [animation-delay:350ms]">
          <AnalyzeCTA className="px-8! py-3.5! text-base!" />
          <DemoPopup onOpenChange={setDemoOpen} />
        </div>
        <ul className="landing-rise mt-8 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-sm max-sm:grid max-sm:grid-cols-[auto_auto] max-sm:justify-center max-sm:gap-x-5 max-sm:text-left max-sm:text-[13px] text-white/75 [animation-delay:400ms]">
          {HIGHLIGHTS.map((item) => (
            <li key={item} className="flex items-center gap-2">
              <Check size={15} strokeWidth={2} className="shrink-0 text-[#5fd8bb]" />
              {item}
            </li>
          ))}
        </ul>
      </div>

      <div ref={panel} className="landing-rise mx-auto mt-16 max-w-[1200px] [animation-delay:450ms] md:max-w-[max(640px,min(1200px,calc((100svh-160px)*16/9)))]">
        <motion.div style={{ scale }} className="motion-reduce:transform-none!">
          <LaunchVideo active={!demoOpen} />
        </motion.div>
      </div>
    </section>
  );
}
