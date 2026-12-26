"use client";

import { useEffect, useRef, useState } from "react";
import { Maximize, Minimize, Pause, Play, Volume2, VolumeX } from "lucide-react";

const DESCRIPTION =
  "RepoHawk launch film: paste a GitHub link, see the project as one map, ask questions about the code, plan a change with Scout and take the code to another AI chat with Backpack.";

// Smoked glass with a white icon: it reads on the film's white frames and its navy ones.
const control =
  "flex size-10 cursor-pointer items-center justify-center rounded-full border border-white/30 bg-[#0e1124]/45 text-white shadow-[inset_0_1px_0_rgb(255_255_255/0.22),0_4px_14px_rgb(8_12_31/0.22)] backdrop-blur-md backdrop-saturate-150 transition-colors hover:bg-[#0e1124]/65 focus-visible:outline-white! max-sm:size-8";

/** Loops while it is on screen, with sound. Browsers that block sound until a click get it on the first one. */
export default function LaunchVideo({ active = true }: { active?: boolean }) {
  const frame = useRef<HTMLDivElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const [full, setFull] = useState(false);
  const [visible, setVisible] = useState(false);
  const [seen, setSeen] = useState(false);
  const [stopped, setStopped] = useState(false);
  const [muted, setMuted] = useState(false);
  const soundOnClick = useRef<AbortController>(null);

  useEffect(() => {
    let first = true;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (first && window.matchMedia("(prefers-reduced-motion: reduce)").matches) setStopped(true);
        first = false;
        setVisible(entry.isIntersecting);
        if (entry.isIntersecting) setSeen(true);
      },
      { threshold: 0.35 }
    );
    observer.observe(video.current!);
    return () => observer.disconnect();
  }, []);

  // Esc leaves full screen without going through the button, so follow the browser.
  useEffect(() => {
    const onChange = () => setFull(document.fullscreenElement === frame.current);
    document.addEventListener("fullscreenchange", onChange);
    return () => document.removeEventListener("fullscreenchange", onChange);
  }, []);

  // Some browsers refuse full screen or never answer, and iPhones do not have it for a frame.
  // Then the video fills the window instead, in the top layer so nothing on the page can cover it.
  const openFull = async () => {
    const element = frame.current!;
    const asked = element.requestFullscreen?.().catch(() => {});
    if (asked) await Promise.race([asked, new Promise((resolve) => setTimeout(resolve, 1200))]);
    if (document.fullscreenElement) return;
    element.popover = "manual";
    element.showPopover();
    setFull(true);
  };

  const closeFull = () => {
    if (document.fullscreenElement) return void document.exitFullscreen();
    frame.current!.removeAttribute("popover");
    setFull(false);
  };

  useEffect(() => {
    if (!full) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") closeFull();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [full]);

  const playing = visible && active && !stopped;

  useEffect(() => {
    const element = video.current!;
    if (!playing) return element.pause();
    element.play().catch((error: DOMException) => {
      if (error.name !== "NotAllowedError") return;
      if (element.muted) return setStopped(true);
      element.muted = true;
      setMuted(true);
      element.play().catch(() => setStopped(true));
      soundOnClick.current?.abort();
      soundOnClick.current = new AbortController();
      const unmute = () => {
        soundOnClick.current = null;
        setMuted(false);
      };
      window.addEventListener("click", unmute, { once: true, signal: soundOnClick.current.signal });
    });
  }, [playing]);

  useEffect(() => () => soundOnClick.current?.abort(), []);

  return (
    // The outer box keeps the video's place on the page while the frame is lifted out of it.
    <div className="aspect-video">
    <div
      ref={frame}
      className={`landing-window ${
        full ? "group fixed inset-0 m-0 size-full max-h-none max-w-none overflow-hidden border-0! bg-black! p-0 shadow-none!" : "group relative h-full rounded-2xl"
      }`}
    >
      <video
        ref={video}
        src={seen ? "/videos/launch.mp4" : undefined}
        poster="/videos/launch-poster.webp"
        width={1920}
        height={1080}
        muted={muted}
        loop
        playsInline
        preload="none"
        aria-label={DESCRIPTION}
        // The first click turns a blocked video's sound on, so it must not pause it too.
        onClick={() => !soundOnClick.current && setStopped(!stopped)}
        className={`block size-full cursor-pointer ${full ? "bg-black object-contain" : "rounded-[15px] bg-[#02061c] object-cover"}`}
      />
      {/* Shown on hover, and kept up while paused so touch screens can start it again. */}
      <button
        type="button"
        onClick={() => setStopped(!stopped)}
        aria-label={stopped ? "Play the video" : "Pause the video"}
        className={`${control} absolute top-1/2 left-1/2 size-20! -translate-1/2 transition-[opacity,background-color] max-sm:size-14! ${
          stopped ? "" : "opacity-0 group-hover:opacity-100 focus-visible:opacity-100"
        }`}
      >
        {stopped ? (
          <Play fill="currentColor" strokeWidth={0} className="size-8 max-sm:size-6" />
        ) : (
          <Pause fill="currentColor" strokeWidth={0} className="size-8 max-sm:size-6" />
        )}
      </button>
      <div className="absolute top-3 right-3 flex gap-2 max-sm:top-2 max-sm:right-2 max-sm:gap-1.5">
        <button type="button" onClick={() => setMuted(!muted)} aria-label={muted ? "Turn sound on" : "Turn sound off"} className={control}>
          {muted ? <VolumeX size={17} /> : <Volume2 size={17} />}
        </button>
      </div>
      <button
        type="button"
        onClick={full ? closeFull : openFull}
        aria-label={full ? "Exit full screen" : "Full screen"}
        className={`${control} absolute right-3 bottom-3 max-sm:right-2 max-sm:bottom-2`}
      >
        {full ? <Minimize size={17} /> : <Maximize size={17} />}
      </button>
    </div>
    </div>
  );
}
