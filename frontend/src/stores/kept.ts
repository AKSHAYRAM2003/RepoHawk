import { create } from "zustand";
import type { Diagram } from "@/hooks/useDiagram";
import type { PackRun } from "@/stores/backpack";
import type { SpotsView } from "@/app/repo/[id]/blind-spots/page";

interface Kept {
  packs: Record<string, PackRun>;
  blindSpots: Record<string, SpotsView>;
  diagrams: Record<string, Diagram>;
}

const EMPTY: Kept = { packs: {}, blindSpots: {}, diagrams: {} };

/**
 * What each repository's pages were showing, by repository id. A page is thrown away when you open another
 * menu, so anything it must still have when you come back lives here.
 */
export const useKept = create<Kept>(() => EMPTY);

/** Signing out: the next person in this tab must not see any of it. */
export const forgetKept = () => useKept.setState(EMPTY, true);
