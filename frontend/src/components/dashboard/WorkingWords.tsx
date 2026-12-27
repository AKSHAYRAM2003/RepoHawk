"use client";

import { useEffect, useState } from "react";

/** What RepoHawk says while it works, for each analysis step: a hawk's word, then what is really going on. */
const WORDS: [string, string][][] = [
  [
    ["Swooping", "collecting the code from GitHub"],
    ["Foraging", "bringing back every folder"],
    ["Fetching", "taking only the latest version"],
    ["Landing", "making room for the files"],
  ],
  [
    ["Hawkeyeing", "looking for functions and classes"],
    ["Scouting", "following the imports"],
    ["Skimming", "stepping over generated files"],
    ["Peering", "noting where each part begins"],
    ["Prowling", "finding out who calls whom"],
  ],
  [
    ["Nesting", "grouping code by meaning"],
    ["Feathering", "turning code into something searchable"],
    ["Gathering", "splitting files into small pieces"],
    ["Roosting", "storing the pieces for your questions"],
    ["Hatching", "getting the search ready"],
  ],
  [
    ["Circling", "looking at the whole from above"],
    ["Charting", "placing related files together"],
    ["Wayfinding", "connecting the parts"],
    ["Christening", "giving each part a clear name"],
    ["Soaring", "bringing out the big picture"],
  ],
  [
    ["Preening", "tidying the map"],
    ["Squinting", "checking the links against the code"],
    ["Plucking", "removing anything unproven"],
    ["Perching", "taking one last look"],
  ],
];

const CHANGE_MS = 2600;

/** A shining line that keeps changing while a step runs. Decoration, so screen readers skip it. */
export default function WorkingWords({ step }: { step: number }) {
  const [turn, setTurn] = useState(0);
  useEffect(() => {
    const timer = setInterval(() => setTurn((n) => n + 1), CHANGE_MS);
    return () => clearInterval(timer);
  }, []);

  const words = WORDS[Math.min(step, WORDS.length - 1)];
  const [word, doing] = words[turn % words.length];
  return (
    <span aria-hidden key={`${step}-${turn}`} className="working-words">
      <span className="shine font-medium">{word}…</span> <span>{doing}</span>
    </span>
  );
}
