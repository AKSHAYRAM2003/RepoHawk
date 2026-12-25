import type { ReactNode } from "react";

type Name = "close" | "minimize" | "zoom";

const GLYPHS: Record<Name, ReactNode> = {
  close: <path d="M3.6 3.6l4.8 4.8M8.4 3.6L3.6 8.4" />,
  minimize: <path d="M2.8 6h6.4" />,
  zoom: <path d="M3.4 3.4h3.9L3.4 7.3zM8.6 8.6H4.7l3.9-3.9z" fill="currentColor" stroke="none" />,
};

export type TrafficActions = Partial<Record<Name, { label: string; onClick: () => void }>>;

/** macOS window buttons. A dot with an action is a button; without one it is decoration. */
export default function TrafficLights({ actions }: { actions?: TrafficActions }) {
  return (
    <div className="traffic-lights" aria-hidden={actions ? undefined : true}>
      {(Object.keys(GLYPHS) as Name[]).map((name) => {
        const action = actions?.[name];
        const glyph = (
          <svg viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" aria-hidden="true">
            {GLYPHS[name]}
          </svg>
        );
        return action ? (
          <button
            key={name}
            type="button"
            onClick={action.onClick}
            aria-label={action.label}
            title={action.label}
            className={`traffic-light traffic-${name}`}
          >
            {glyph}
          </button>
        ) : (
          <span key={name} className={`traffic-light traffic-${name}`}>
            {glyph}
          </span>
        );
      })}
    </div>
  );
}
