"use client";

import { useRef, useState, useSyncExternalStore } from "react";
import { Dialog } from "@base-ui/react/dialog";
import { CirclePlay, X } from "lucide-react";
import type { Agent } from "@/components/dashboard/AgentIcon";
import AgentStage from "./AgentStage";
import { AGENTS } from "./agents";

const never = () => () => {};

/** Explains an agent the first time its page is opened, and again from the "How it works" button. */
export default function AgentIntro({ agent }: { agent: Agent }) {
  const key = `repohawk:intro:${agent}`;
  const firstVisit = useSyncExternalStore(
    never,
    () => {
      try {
        return !localStorage.getItem(key);
      } catch {
        return false;
      }
    },
    () => false
  );
  const [asked, setAsked] = useState<boolean | null>(null);
  const [caption, setCaption] = useState(0);
  const popup = useRef<HTMLDivElement>(null);
  const { name, headline, when, captions, start } = AGENTS[agent];

  const change = (open: boolean) => {
    if (!open) {
      try {
        localStorage.setItem(key, "seen");
      } catch {}
    }
    setAsked(open);
  };

  return (
    <Dialog.Root open={asked ?? firstVisit} onOpenChange={change}>
      <Dialog.Trigger className="mt-2 inline-flex cursor-pointer items-center gap-1.5 text-[13px] text-on-surface underline decoration-outline-variant underline-offset-4 hover:decoration-current">
        <CirclePlay size={14} /> How it works
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Backdrop className="fixed inset-0 z-[150] bg-black/45 transition-opacity duration-200 data-ending-style:opacity-0 data-starting-style:opacity-0" />
        <Dialog.Popup ref={popup} initialFocus={popup} className="fixed top-1/2 left-1/2 z-[151] grid max-h-[calc(100dvh-24px)] w-[min(920px,calc(100vw-24px))] -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-2xl border border-outline-variant bg-surface text-on-surface shadow-2xl outline-none transition-[scale,opacity] duration-200 data-ending-style:scale-[0.98] data-ending-style:opacity-0 data-starting-style:scale-[0.98] data-starting-style:opacity-0 md:grid-cols-[1.15fr_1fr]">
          <div className="flex items-center bg-surface-container p-4 max-md:order-2 sm:p-6">
            <AgentStage agent={agent} label={`${name}: ${captions.map((c) => c.text).join(" ")}`} onCaption={setCaption} />
          </div>
          <div className="flex flex-col p-5 max-md:contents sm:p-7">
            <div className="max-md:order-1 max-md:p-5 max-md:pr-14">
              <Dialog.Title className="text-2xl leading-tight tracking-[-0.03em]">{headline}</Dialog.Title>
              <Dialog.Description className="mt-2 text-sm leading-6 text-on-surface-variant">{when}</Dialog.Description>
            </div>
            <ol className="mt-6 space-y-1 max-md:order-3 max-md:mt-0 max-md:px-3 max-md:pt-4">
              {captions.map((item, i) => (
                <li key={item.title} className={`flex gap-3 rounded-xl px-3 py-2.5 transition-colors duration-300 ${caption === i ? "bg-surface-high" : ""}`}>
                  <span className={`mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full text-[11px] font-medium transition-colors duration-300 ${caption === i ? "bg-on-surface text-surface" : "bg-on-surface/10"}`}>
                    {i + 1}
                  </span>
                  <span className="text-sm leading-5">
                    <span className="block font-medium">{item.title}</span>
                    <span className="text-on-surface-variant">{item.text}</span>
                  </span>
                </li>
              ))}
            </ol>
            <div className="mt-auto pt-6 max-md:order-4 max-md:p-5">
              <Dialog.Close className="btn-brand w-full cursor-pointer rounded-xl py-3 text-sm font-semibold">{start}</Dialog.Close>
            </div>
          </div>
          <Dialog.Close aria-label="Close" className="absolute top-3 right-3 flex size-9 cursor-pointer items-center justify-center rounded-full text-on-surface-variant hover:bg-surface-high hover:text-on-surface">
            <X size={18} />
          </Dialog.Close>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
