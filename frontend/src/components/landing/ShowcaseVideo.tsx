"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import { Pause, Play } from "lucide-react";
import { useTheme } from "@/components/ThemeProvider";

interface ShowcaseVideoProps {
  /** File name in /public/videos, without the theme suffix. */
  name: string;
  /** What the video shows, for people who cannot see it. */
  alt: string;
  width: number;
  height: number;
  /** Set to false to hold the video back even when it is on screen. */
  active?: boolean;
  /** Seconds to skip on the first play, for a video that opens on an empty screen. */
  startAt?: number;
  className?: string;
}

/** A silent looping product video. The still is always there; the video only loads and plays on screen. */
export default function ShowcaseVideo({
  name,
  alt,
  width,
  height,
  active = true,
  startAt = 0,
  className = "",
}: ShowcaseVideoProps) {
  const { resolvedTheme } = useTheme();
  const frame = useRef<HTMLDivElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const [visible, setVisible] = useState(false);
  const [stopped, setStopped] = useState(false);
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    if (!frame.current) return;
    let first = true;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (first && window.matchMedia("(prefers-reduced-motion: reduce)").matches) setStopped(true);
        first = false;
        setVisible(entry.isIntersecting);
      },
      { threshold: 0.1 }
    );
    observer.observe(frame.current);
    return () => observer.disconnect();
  }, []);

  const shouldPlay = visible && active && !stopped;

  useEffect(() => {
    const element = video.current;
    if (!element) return;
    if (shouldPlay) {
      element.play().catch((error: DOMException) => {
        // The browser blocks autoplay. Any other rejection is just a fast scroll interrupting the load.
        if (error.name === "NotAllowedError") setStopped(true);
      });
    } else {
      element.pause();
    }
  }, [shouldPlay, resolvedTheme]);

  return (
    <div className={`relative ${className}`}>
      <div
        ref={frame}
        className="relative overflow-hidden rounded-2xl bg-surface-container-low"
        style={{ aspectRatio: `${width} / ${height}` }}
      >
        {(["light", "dark"] as const).map((theme) => (
          <Image
            key={theme}
            src={`/videos/${name}-${theme}.webp`}
            alt={alt}
            fill
            sizes={`(min-width: 1024px) ${width}px, 100vw`}
            className={`object-cover ${theme === "light" ? "[.dark_&]:hidden" : "hidden [.dark_&]:block"}`}
          />
        ))}
        <video
          ref={video}
          key={resolvedTheme}
          src={visible ? `/videos/${name}-${resolvedTheme}.mp4` : undefined}
          muted
          loop
          playsInline
          preload="none"
          aria-hidden="true"
          tabIndex={-1}
          onLoadedMetadata={(event) => {
            event.currentTarget.currentTime = startAt;
          }}
          onPlaying={() => setPlaying(true)}
          onEmptied={() => setPlaying(false)}
          className={`absolute inset-0 size-full object-cover transition-opacity duration-300 ${playing ? "opacity-100" : "opacity-0"}`}
        />
      </div>
      {active && (
        <button
          type="button"
          onClick={() => setStopped((current) => !current)}
          aria-label={stopped ? "Play the demo" : "Pause the demo"}
          className="absolute top-full right-0 mt-2 flex size-9 items-center justify-center rounded-full text-outline transition-colors hover:text-on-surface"
        >
          {stopped ? <Play size={16} fill="currentColor" strokeWidth={0} /> : <Pause size={16} fill="currentColor" strokeWidth={0} />}
        </button>
      )}
    </div>
  );
}
