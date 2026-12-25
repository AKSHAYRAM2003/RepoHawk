import { Check, Loader2, Square, X } from "lucide-react";

export interface WorkStep {
  text: string;
  state: "done" | "now" | "todo" | "failed" | "stopped";
  detail?: string | null;
}

const MARK: Record<WorkStep["state"], string> = {
  done: "bg-[#0b8f6f] text-white",
  now: "text-[#0b8f6f] dark:text-[#4fd3b0]",
  todo: "border-[1.5px] border-outline-variant",
  failed: "bg-[#d43d51] text-white",
  stopped: "bg-on-surface-variant text-surface",
};
const SPOKEN = { done: "Done: ", now: "Working on: ", todo: "Next: ", failed: "Failed at: ", stopped: "You stopped it at: " };

/** What an agent is doing: finished steps get a filled check, the current one spins. */
export default function StepList({ steps }: { steps: WorkStep[] }) {
  return (
    <ol>
      {steps.map((step, i) => (
        <li key={step.text} className="relative flex gap-3 pb-4 last:pb-0">
          {i < steps.length - 1 && (
            <span
              aria-hidden="true"
              className={`absolute top-6 bottom-0.5 left-[9px] w-0.5 rounded-full transition-colors duration-500 ${step.state === "done" ? "bg-[#0b8f6f]/45" : "bg-outline-variant"}`}
            />
          )}
          <span aria-hidden="true" className={`mt-px flex size-5 shrink-0 items-center justify-center rounded-full transition-colors duration-300 ${MARK[step.state]}`}>
            {step.state === "done" && <Check size={12} strokeWidth={3} className="animate-in zoom-in-50 duration-200" />}
            {step.state === "failed" && <X size={12} strokeWidth={3} />}
            {step.state === "stopped" && <Square size={8} fill="currentColor" />}
            {step.state === "now" && <Loader2 size={18} strokeWidth={2.25} className="animate-spin" />}
          </span>
          <span className="min-w-0 text-[13px] leading-5">
            <span className="sr-only">{SPOKEN[step.state]}</span>
            <span className={step.state === "todo" ? "text-on-surface-variant" : "font-medium text-on-surface"}>{step.text}</span>
            {step.detail && <span className="block text-xs break-words text-on-surface-variant">{step.detail}</span>}
          </span>
        </li>
      ))}
    </ol>
  );
}
