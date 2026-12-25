import type { ReactNode } from "react";
import TrafficLights, { type TrafficActions } from "@/components/TrafficLights";

/** A Mac-style window around a product demo, so it has a firm edge on any background. */
export default function MacWindow({
  title,
  footer,
  children,
  actions,
  className = "",
}: {
  title: string;
  footer: ReactNode;
  children: ReactNode;
  /** Makes the three window buttons work. */
  actions?: TrafficActions;
  className?: string;
}) {
  return (
    <div className={`landing-window relative rounded-2xl ${className}`}>
      <div aria-hidden={actions ? undefined : true} className="landing-window-bar flex h-11 items-center gap-2 px-4">
        <TrafficLights actions={actions} />
        <span className="mx-auto truncate rounded-full bg-surface px-6 py-1 text-xs text-on-surface-variant sm:px-16">
          {title}
        </span>
        <span className="w-12" />
      </div>

      {/* The demo's pause button hangs just below it, inside the footer bar. */}
      <div className="[&_.rounded-2xl]:rounded-none [&_button]:right-3">{children}</div>

      <div className="landing-window-bar flex h-13 items-center justify-center px-14 text-center text-xs text-outline sm:text-sm">
        {footer}
      </div>
    </div>
  );
}
