"use client";

import { useRef, useState } from "react";
import { motion, useScroll, useTransform, type MotionValue } from "framer-motion";
import { FileCode, ScanSearch, Sparkles } from "lucide-react";
import MacWindow from "./MacWindow";
import SectionHeading from "./SectionHeading";
import ShowcaseVideo from "./ShowcaseVideo";

const STATEMENT =
  "RepoHawk draws its map from the code itself. Every link names the file that proves it. AI describes the parts, but it cannot add one.";

const FEATURES = [
  {
    video: "chat",
    window: "repohawk / chat",
    title: "Ask how something works",
    text: "RepoHawk searches the repository, opens the files that matter, and shows you each step before it answers. Open the same files and check it yourself.",
    alt: "Someone asks what happens if a background job disappears. RepoHawk searches the code, answers that the export looks finished, and shows line 356 of app/models.py.",
  },
  {
    video: "scout",
    window: "repohawk / scout",
    startAt: 2.9,
    title: "Plan a change before you make it",
    text: "Paste a task or an issue. Scout investigates and comes back with the files to change, what could break, and the tests to add. It never edits your code.",
    alt: "Scout takes the task \u201cAdd rate limiting to login\u201d, checks four files, and returns what to change, what could break and which test to add.",
  },
  {
    video: "blind-spots",
    window: "repohawk / blind spots",
    title: "Find the code you don\u2019t know yet",
    text: "Some files matter more than others. RepoHawk picks out the ones you haven\u2019t shown you understand and asks one question at a time, with an answer the code can prove. Only you see your results.",
    alt: "A question about get_progress() is answered correctly. The line of code that proves it appears, and the App box turns from amber to green.",
  },
];

const PROMISES = [
  { icon: ScanSearch, title: "Read from the code", text: "Imports, routes and manifests decide which parts exist." },
  { icon: FileCode, title: "Proof on every link", text: "Open the file behind a connection and check it." },
  { icon: Sparkles, title: "AI only describes", text: "It names and explains the parts it is given." },
];

function Word({ children, progress, range }: { children: string; progress: MotionValue<number>; range: [number, number] }) {
  const opacity = useTransform(progress, range, [0.45, 1]);
  return (
    <motion.span style={{ opacity }} className="motion-reduce:opacity-100!">
      {children}{" "}
    </motion.span>
  );
}

function Statement() {
  const text = useRef<HTMLParagraphElement>(null);
  const { scrollYProgress } = useScroll({ target: text, offset: ["start 0.85", "end 0.5"] });
  const words = STATEMENT.split(" ");

  return (
    <section className="landing-band py-24 md:py-32">
      <div className="mx-auto max-w-[1248px] px-6">
        <SectionHeading label="About" title="A map you can check, not a guess" />
        <p
          ref={text}
          className="mt-10 max-w-[1040px] text-2xl leading-[1.35] tracking-[-0.025em] sm:text-3xl lg:text-4xl lg:leading-[1.3]"
        >
          {words.map((word, i) => (
            <Word key={i} progress={scrollYProgress} range={[i / words.length, (i + 1) / words.length]}>
              {word}
            </Word>
          ))}
        </p>
        <ul className="mt-14 grid gap-5 md:grid-cols-3">
          {PROMISES.map((promise) => (
            <li key={promise.title} className="landing-card flex gap-4 p-6">
              <promise.icon size={24} strokeWidth={1.5} className="shrink-0 text-primary" />
              <div>
                <h3 className="font-sans text-lg leading-6 font-normal">{promise.title}</h3>
                <p className="mt-1.5 text-sm leading-6 text-on-surface-variant">{promise.text}</p>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

export default function Features() {
  const [active, setActive] = useState(0);

  return (
    <>
      <Statement />

      <section id="features" className="mx-auto max-w-[1248px] px-6 py-24 md:pt-32">
        <SectionHeading label="Features" title="Understand the code before you change it" />

        <div className="mt-16 lg:mt-0 lg:grid lg:grid-cols-[5fr_7fr] lg:gap-20">
          <div className="flex flex-col gap-20 lg:gap-0">
            {FEATURES.map((feature, i) => (
              <motion.div
                key={feature.video}
                onViewportEnter={() => setActive(i)}
                viewport={{ margin: "-50% 0px -50% 0px" }}
                className="lg:flex lg:min-h-[85vh] lg:flex-col lg:justify-center"
              >
                <h3
                  className={`font-sans text-3xl leading-9 font-normal tracking-[-0.025em] text-balance transition-colors duration-500 ${active === i ? "" : "lg:text-outline"}`}
                >
                  {feature.title}
                </h3>
                <p
                  className={`mt-4 max-w-[440px] text-base leading-6 text-pretty text-on-surface-variant transition-colors duration-500 ${active === i ? "" : "lg:text-outline"}`}
                >
                  {feature.text}
                </p>
                <p className="sr-only max-lg:hidden">{feature.alt}</p>
                <div className="mt-8 max-w-[560px] lg:hidden">
                  <MacWindow title={feature.window} footer="microblog">
                    <ShowcaseVideo
                      name={feature.video}
                      alt={feature.alt}
                      width={560}
                      height={520}
                      startAt={feature.startAt}
                    />
                  </MacWindow>
                </div>
              </motion.div>
            ))}
          </div>

          {/* On wide screens one panel stays in place while the text scrolls past it. */}
          <div className="hidden lg:block">
            <div className="sticky top-20 flex h-[calc(100vh-5rem)] items-center">
              <div className="ml-auto w-[min(100%,calc((100vh-13rem)*1.07))]">
                <MacWindow title={FEATURES[active].window} footer="microblog">
                  <div className="relative aspect-[560/520]">
                    {FEATURES.map((feature, i) => (
                      <div
                        key={feature.video}
                        inert={active !== i}
                        className="absolute inset-0 transition-[clip-path] duration-700 ease-[cubic-bezier(0.65,0,0.15,1)] motion-reduce:transition-none"
                        style={{ clipPath: i <= active ? "inset(0 0 -48px 0)" : "inset(100% 0 0 0)" }}
                      >
                        <ShowcaseVideo
                          name={feature.video}
                          alt=""
                          width={560}
                          height={520}
                          active={active === i}
                          startAt={feature.startAt}
                        />
                      </div>
                    ))}
                  </div>
                </MacWindow>
              </div>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
