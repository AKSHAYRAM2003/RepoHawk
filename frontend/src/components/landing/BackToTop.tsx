"use client";

import { useEffect, useState } from "react";
import { ArrowUp } from "lucide-react";

export default function BackToTop() {
  const [shown, setShown] = useState(false);

  useEffect(() => {
    const onScroll = () => setShown(window.scrollY > 700);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <button
      type="button"
      onClick={() => window.scrollTo({ top: 0 })}
      aria-label="Back to top"
      inert={!shown}
      className={`landing-cta fixed right-5 bottom-5 z-40 flex size-12 items-center justify-center rounded-full text-white shadow-lg shadow-black/25 transition-[opacity,translate] duration-300 hover:-translate-y-0.5 ${shown ? "opacity-100" : "translate-y-3 opacity-0"}`}
    >
      <ArrowUp size={20} strokeWidth={1.75} />
    </button>
  );
}
