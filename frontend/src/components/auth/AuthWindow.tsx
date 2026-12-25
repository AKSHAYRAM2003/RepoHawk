"use client";

import { ReactNode, useEffect, useLayoutEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import TrafficLights from "@/components/TrafficLights";
import { genie, prefersStill, pulse } from "@/components/windowMotion";

/** The window around the sign-in forms. Its three buttons behave like the ones on a Mac. */
export default function AuthWindow({ children }: { children: ReactNode }) {
  const router = useRouter();
  const card = useRef<HTMLDivElement>(null);
  const content = useRef<HTMLDivElement>(null);
  const tint = useRef<HTMLDivElement>(null);
  const zoomFrom = useRef<DOMRect | null>(null);
  const leaving = useRef(false);
  const [zoomed, setZoomed] = useState(false);
  const [height, setHeight] = useState<number>();

  // The three forms differ in height, so the window grows and shrinks to each one.
  useEffect(() => {
    const element = content.current!;
    const observer = new ResizeObserver(() => setHeight(element.offsetHeight));
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  // A window that was closed must come back whole if this page is shown again.
  useLayoutEffect(() => {
    const element = card.current!;
    return () => {
      leaving.current = false;
      element.style.visibility = "";
      element.getAnimations({ subtree: true }).forEach((animation) => animation.cancel());
    };
  }, []);

  useLayoutEffect(() => {
    const from = zoomFrom.current;
    const element = card.current!;
    zoomFrom.current = null;
    if (!from || prefersStill()) return;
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

  useEffect(() => {
    if (!zoomed) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") zoom();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [zoomed]);

  const close = async () => {
    if (leaving.current) return;
    leaving.current = true;
    if (!prefersStill()) {
      await card.current!.animate(
        [
          { opacity: 1, scale: 1, filter: "blur(0px)" },
          { opacity: 0, scale: 0.86, filter: "blur(6px)" },
        ],
        { duration: 380, easing: "cubic-bezier(0.4, 0, 0.2, 1)", fill: "forwards" }
      ).finished;
    }
    router.push("/");
  };

  // Like the Dock's genie: the window narrows towards "Back to home" and pours into it.
  const minimize = async () => {
    if (leaving.current) return;
    leaving.current = true;
    const target = document.querySelector<HTMLElement>("[data-minimize-target]");
    if (target && !prefersStill()) {
      // The button has to be on screen for the window to reach it.
      if (window.scrollY > 0) {
        window.scrollTo({ top: 0, behavior: "smooth" });
        for (let waited = 0; window.scrollY > 0 && waited < 800; waited += 50) {
          await new Promise((resolve) => setTimeout(resolve, 50));
        }
      }
      const element = card.current!;
      tint.current!.animate([{ opacity: 0 }, { opacity: 0.92 }], { duration: 420, easing: "ease-out", fill: "forwards" });
      await element.animate(genie(element.getBoundingClientRect(), target.getBoundingClientRect()), {
        duration: 950,
        fill: "forwards",
      }).finished;
      element.style.visibility = "hidden";
      await pulse(target);
    }
    router.push("/");
  };

  return (
    <div
      ref={card}
      className={`auth-card landing-window z-50 rounded-2xl text-on-surface ${
        zoomed ? "auth-zoomed fixed inset-3 flex flex-col overflow-hidden sm:inset-4" : "relative w-full max-w-md"
      }`}
    >
      <div className="landing-window-bar flex h-11 shrink-0 items-center px-4">
        <TrafficLights
          actions={{
            close: { label: "Close and go to the home page", onClick: close },
            minimize: { label: "Minimize and go to the home page", onClick: minimize },
            zoom: { label: zoomed ? "Exit full screen" : "Full screen", onClick: zoom },
          }}
        />
      </div>
      <div
        style={{ height: zoomed ? undefined : height }}
        className={
          zoomed
            ? "flex flex-1 flex-col overflow-y-auto"
            : "overflow-hidden transition-[height] duration-500 ease-[cubic-bezier(0.32,0.72,0,1)] motion-reduce:transition-none"
        }
      >
        <div ref={content} className={`p-7 sm:p-10 ${zoomed ? "m-auto w-full max-w-md" : ""}`}>
          {children}
        </div>
      </div>
      {/* Fades in while minimizing, so the window stays visible against the white top bar. */}
      <div
        ref={tint}
        aria-hidden="true"
        className="landing-cta pointer-events-none absolute inset-0 z-10 rounded-[inherit] opacity-0"
      />
    </div>
  );
}
