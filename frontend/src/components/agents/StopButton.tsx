"use client";

import { useState } from "react";
import { Loader2, Square } from "lucide-react";

/** Ends what an agent is doing. `onStop` resolves once the agent has been told. */
export default function StopButton({ onStop }: { onStop: () => Promise<unknown> }) {
  const [stopping, setStopping] = useState(false);

  const stop = async () => {
    setStopping(true);
    try {
      await onStop();
    } finally {
      setStopping(false);
    }
  };

  return (
    <button
      type="button"
      onClick={stop}
      disabled={stopping}
      className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-outline-variant bg-surface-lowest px-4 py-2.5 text-sm font-semibold text-on-surface transition-colors hover:border-[#d43d51] hover:text-[#d43d51] disabled:cursor-default disabled:opacity-60 dark:hover:border-[#ff8a99] dark:hover:text-[#ff8a99]"
    >
      {stopping ? <Loader2 size={14} className="animate-spin" /> : <Square size={12} fill="currentColor" />}
      {stopping ? "Stopping" : "Stop"}
    </button>
  );
}
