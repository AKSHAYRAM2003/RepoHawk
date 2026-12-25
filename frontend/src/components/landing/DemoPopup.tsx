"use client";

import { useLayoutEffect, useRef, useState } from "react";
import { Dialog } from "@base-ui/react/dialog";
import { ArrowRight } from "lucide-react";
import { genie, prefersStill, pulse } from "@/components/windowMotion";
import MacWindow from "./MacWindow";
import ShowcaseVideo from "./ShowcaseVideo";

const DIAGRAM_ALT =
  "RepoHawk analyzes a GitHub repository in five steps and draws its architecture. Clicking Redis opens its properties and the line of code behind it. In the QA Agent tab, the question \"What databases are used?\" gets a short answer that cites files and line numbers.";

// As wide as fits, so that the whole window is always on screen. The two ratios are the two videos.
const SIZE =
  "w-[min(1100px,calc(100vw_-_24px),calc((100dvh_-_160px)*1.077))] md:w-[min(1100px,calc(100vw_-_24px),calc((100dvh_-_160px)*1.765))]";
const FULL_SIZE =
  "w-[min(calc(100vw_-_24px),calc((100dvh_-_130px)*1.077))] md:w-[min(calc(100vw_-_32px),calc((100dvh_-_130px)*1.765))]";

/** "See how it works": the product demo in a window whose three buttons behave like a Mac's. */
export default function DemoPopup({ onOpenChange }: { onOpenChange: (open: boolean) => void }) {
  const [open, setOpen] = useState(false);
  const [zoomed, setZoomed] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const card = useRef<HTMLDivElement>(null);
  const backdrop = useRef<HTMLDivElement>(null);
  const tint = useRef<HTMLDivElement>(null);
  const zoomFrom = useRef<DOMRect | null>(null);
  const leaving = useRef(false);

  const show = (next: boolean) => {
    setOpen(next);
    onOpenChange(next);
  };

  useLayoutEffect(() => {
    const from = zoomFrom.current;
    zoomFrom.current = null;
    if (!from || prefersStill()) return;
    const element = card.current!;
    const to = element.getBoundingClientRect();
    element.animate(
      [
        {
          transformOrigin: "top left",
          transform: `translate(${from.x - to.x}px, ${from.y - to.y}px) scale(${from.width / to.width}, ${from.height / to.height})`,
        },
        { transformOrigin: "top left", transform: "none" },
      ],
      { duration: 520, easing: "cubic-bezier(0.32, 0.72, 0, 1)" }
    );
  }, [zoomed]);

  const zoom = () => {
    if (leaving.current) return;
    zoomFrom.current = card.current!.getBoundingClientRect();
    setZoomed((value) => !value);
  };

  const close = async () => {
    if (leaving.current) return;
    leaving.current = true;
    if (!prefersStill()) {
      const timing = { duration: 320, easing: "cubic-bezier(0.4, 0, 0.2, 1)", fill: "forwards" as const };
      backdrop.current!.animate([{ opacity: 1 }, { opacity: 0 }], timing);
      await card.current!.animate(
        [
          { opacity: 1, scale: 1, filter: "blur(0px)" },
          { opacity: 0, scale: 0.86, filter: "blur(6px)" },
        ],
        timing
      ).finished;
    }
    show(false);
  };

  // The window pours back into the button that opened it.
  const minimize = async () => {
    if (leaving.current) return;
    leaving.current = true;
    const target = trigger.current!;
    if (!prefersStill()) {
      const element = card.current!;
      backdrop.current!.animate([{ opacity: 1 }, { opacity: 0.15 }], { duration: 420, fill: "forwards" });
      tint.current!.animate([{ opacity: 0 }, { opacity: 0.92 }], { duration: 420, easing: "ease-out", fill: "forwards" });
      await element.animate(genie(element.getBoundingClientRect(), target.getBoundingClientRect()), {
        duration: 950,
        fill: "forwards",
      }).finished;
      element.style.visibility = "hidden";
      backdrop.current!.animate([{ opacity: 0.15 }, { opacity: 0 }], { duration: 300, fill: "forwards" });
      await pulse(target);
    }
    show(false);
  };

  return (
    <Dialog.Root
      open={open}
      onOpenChange={(next) => {
        if (next) {
          leaving.current = false;
          setZoomed(false);
          show(true);
        } else if (zoomed) zoom();
        else close();
      }}
    >
      <Dialog.Trigger
        ref={trigger}
        className="group relative flex cursor-pointer items-center justify-center gap-2 rounded-full border border-white/35 px-7 py-3.5 text-base leading-5 text-white transition-colors hover:border-white hover:bg-white/10"
      >
        See how it works
        <ArrowRight size={16} strokeWidth={1.5} className="transition-transform group-hover:translate-x-0.5" />
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Backdrop
          ref={backdrop}
          className="fixed inset-0 z-[200] bg-[#0e1124]/85 transition-opacity duration-300 data-starting-style:opacity-0"
        />
        <Dialog.Popup
          ref={card}
          initialFocus={card}
          className={`landing fixed inset-0 z-[201] m-auto h-fit font-sans text-on-surface outline-none transition-[scale,opacity] duration-300 data-starting-style:scale-95 data-starting-style:opacity-0 ${zoomed ? FULL_SIZE : SIZE}`}
        >
          <Dialog.Title className="sr-only">How RepoHawk works</Dialog.Title>
          <MacWindow
            title="repohawk / microblog"
            footer="Shown on microblog, a public Flask project."
            className={zoomed ? "auth-card auth-zoomed overflow-hidden" : ""}
            actions={{
              close: { label: "Close the demo", onClick: close },
              minimize: { label: "Minimize the demo", onClick: minimize },
              zoom: { label: zoomed ? "Exit full screen" : "Full screen", onClick: zoom },
            }}
          >
            <ShowcaseVideo name="diagram" alt={DIAGRAM_ALT} width={1200} height={680} className="hidden md:block" />
            <ShowcaseVideo name="diagram-compact" alt={DIAGRAM_ALT} width={560} height={520} className="md:hidden" />
          </MacWindow>
          <div
            ref={tint}
            aria-hidden="true"
            className={`landing-cta pointer-events-none absolute inset-0 z-10 opacity-0 ${zoomed ? "rounded-[28px]" : "rounded-2xl"}`}
          />
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
