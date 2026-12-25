"use client";

import { useCallback, useState } from "react";
import AgentIcon, { type Agent } from "@/components/dashboard/AgentIcon";
import AgentStage from "@/components/agents/AgentStage";
import { AGENTS } from "@/components/agents/agents";
import SectionHeading from "./SectionHeading";

const ORDER: Agent[] = ["scout", "blind-spots", "backpack"];

/** The same small codebase, handed from one agent to the next. */
export default function Agents() {
  const [current, setCurrent] = useState(0);
  const [caption, setCaption] = useState(0);
  const agent = ORDER[current];
  const next = useCallback(() => setCurrent((i) => (i + 1) % ORDER.length), []);
  const { captions } = AGENTS[agent];

  return (
    <section id="agents" className="py-24 md:py-32">
      <div className="mx-auto max-w-[1248px] px-6">
        <SectionHeading
          label="Agents"
          title="Three agents, one codebase"
          lead="Each does one job on your repository. They take turns below. Choose one to watch it."
        />

        <div className="mt-14 grid gap-5 lg:grid-cols-[7fr_5fr]">
          <div className="landing-night flex flex-col justify-center gap-6 rounded-2xl p-3 pb-5 sm:p-10">
            <div className="landing-window mx-auto w-full max-w-[600px] rounded-2xl p-3 sm:p-6">
              <AgentStage key={agent} agent={agent} label={captions.map((c) => c.text).join(" ")} onCaption={setCaption} onEnd={next} />
            </div>
            <p aria-hidden="true" key={`${agent}-${caption}`} className="mx-auto min-h-12 max-w-[440px] animate-in text-center text-base leading-6 text-balance text-white duration-300 fade-in">
              {captions[caption].title}. <span className="text-white/70">{captions[caption].text}</span>
            </p>
          </div>

          <ul className="flex flex-col gap-3">
            {ORDER.map((id, i) => (
              <li key={id} className="flex-1">
                <button
                  type="button"
                  aria-pressed={i === current}
                  onClick={() => setCurrent(i)}
                  className="landing-card flex h-full w-full cursor-pointer items-center gap-5 p-5 text-left transition-[border-color,box-shadow] aria-pressed:border-primary! aria-pressed:shadow-lg aria-pressed:shadow-primary/10"
                >
                  <AgentIcon agent={id} size={84} />
                  <span>
                    <span className="block text-2xl leading-8 tracking-[-0.025em]">{AGENTS[id].name}</span>
                    <span className="mt-1 block text-base leading-6 text-pretty text-on-surface-variant">{AGENTS[id].line}</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}
