/** The macOS-style window moves, shared by the sign-in window and the demo pop-up. */

export const prefersStill = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

const smooth = (t: number) => {
  const x = Math.min(1, Math.max(0, t));
  return x * x * (3 - 2 * x);
};

/**
 * The Dock's genie, frame by frame: the tip stretches up until it touches the
 * target, then the rest of the window is drawn up into it.
 */
export function genie(from: DOMRect, to: DOMRect): Keyframe[] {
  const neck = (to.width / from.width) * 45;
  // The neck has to stay inside the window, so the window slides over for a target near its edge.
  const aim = ((to.x + to.width / 2 - from.x) / from.width) * 100;
  const centre = Math.min(Math.max(aim, neck / 2 + 6), 94 - neck / 2);
  const shift = ((aim - centre) / 100) * from.width;
  // Just inside the target's lower edge, so the two visibly meet.
  const meet = to.bottom - 6 - from.y;
  const rows = 12;

  return Array.from({ length: 49 }, (_, frame) => {
    const t = frame / 48;
    const reach = smooth(t / 0.45);
    const drain = smooth((t - 0.45) / 0.55);
    const top = meet * reach;
    const bottom = from.height + (meet + 4 - from.height) * drain;
    const left: string[] = [];
    const right: string[] = [];

    for (let row = 0; row <= rows; row++) {
      const v = row / rows;
      const weight = smooth(1 - v);
      const pinch = smooth(t / 0.4) * weight + drain * (1 - weight);
      const y = v * 100;
      left.push(`${-4 + (centre - neck / 2 + 4) * pinch}% ${y}%`);
      right.unshift(`${104 + (centre + neck / 2 - 104) * pinch}% ${y}%`);
    }

    return {
      transformOrigin: "top center",
      transform: `translate(${shift * reach}px, ${top}px) scale(1, ${(bottom - top) / from.height})`,
      clipPath: `polygon(${[...left, ...right].join(", ")})`,
    };
  });
}

/** A short glow on the button the window has just poured into. */
export function pulse(target: HTMLElement) {
  return target.animate(
    [
      { scale: 1, boxShadow: "0 0 0 0 rgb(58 87 187 / 0.7)" },
      { scale: 1.12, boxShadow: "0 0 0 7px rgb(0 161 149 / 0.45)", offset: 0.4 },
      { scale: 1, boxShadow: "0 0 0 14px rgb(0 161 149 / 0)" },
    ],
    { duration: 420, easing: "ease-out" }
  ).finished;
}
